const {WebSocketServer}=require('ws')
const {randomUUID,createHash}=require('crypto')
const {view,check}=require('./game')
module.exports=function talk(server,db,get){
 const hub=new WebSocketServer({noServer:true,maxPayload:660,perMessageDeflate:false})
 const tickets=new Map(),groups=new Map()
 const session=db.prepare('SELECT uid FROM sessions WHERE token=? AND expires>?')
 function ticket(id,i,g,u,req){
  check(i>=0&&g.stage!=='end','请先入座')
  const value=randomUUID()
  const sid=createHash('sha256').update((req.headers.cookie||'').match(/(?:^|; *)__Host-five=([a-f0-9]{64})\b/)?.[1]||'').digest('hex')
  tickets.set(id+':'+i,{value,i,id,key:g.p[i].key,uid:u?.uid,sid,expires:Date.now()+15000})
  return {ticket:value,seat:i}
 }
 function update(id,g=get(id)){
  const group=groups.get(id)
  if(!group)return
  for(const [i,s] of group){
   if(!g||g.stage==='end'||g.p[i]?.key!==s.auth.key||s.auth.uid&&session.get(s.auth.sid,Date.now())?.uid!==s.auth.uid){
    group.delete(i);s.close(4001,'expired');continue
   }
   s.paused=g.stage==='play'&&view(g,i).turn==null
   if(s.paused)s.mic=false
  }
  if(!group.size){groups.delete(id);return}
  for(const s of group.values()){
   const state=JSON.stringify({paused:s.paused,peers:[...group].map(([seat,x])=>({seat,mic:x.mic&&!s.paused,paused:x.paused}))})
   if(s.readyState===1&&state!==s.last){s.send(state);s.last=state}
  }
 }
 server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/talk'||!['https://'+req.headers.host,'http://localhost:'+server.address().port,'http://127.0.0.1:'+server.address().port].includes(req.headers.origin))return socket.destroy()
  hub.handleUpgrade(req,socket,head,s=>{
   s.on('error',()=>s.terminate())
   s.alive=true;s.on('pong',()=>s.alive=true)
   const timer=setTimeout(()=>s.close(4001),5000)
   let count=0,since=Date.now()
   s.on('close',()=>{
    clearTimeout(timer)
    if(!s.auth)return
    const {id,i}=s.auth,group=groups.get(id)
    if(group?.get(i)===s){group.delete(i);update(id)}
   })
   s.on('message',(data,binary)=>{
    try{
     if(Date.now()-since>=1000){since=Date.now();count=0}
     if(++count>85)return s.close(4001)
     if(!s.auth){
      const {room,seat,ticket}=JSON.parse(data.toString())
      const label=room+':'+seat,t=tickets.get(label)
      if(!t||t.value!==ticket||Date.now()>=t.expires)return s.close(4001)
      tickets.delete(label);clearTimeout(timer)
      s.auth=t;s.mic=false
      const group=groups.get(t.id)||new Map()
      groups.set(t.id,group)
      group.get(t.i)?.close(4002,'replaced');group.set(t.i,s)
      return update(t.id)
     }
     const {id,i}=s.auth,group=groups.get(id)
     if(group?.get(i)!==s||s.paused)return
     if(!binary){
      const mic=data.toString()==='on'
      if(mic!==s.mic){s.mic=mic;update(id)}
      return
     }
     if(!s.mic||data.length!==640)return
     const packet=Buffer.concat([Buffer.from([i]),data])
     for(const peer of group.values())if(peer!==s&&!peer.paused&&peer.readyState===1&&peer.bufferedAmount<6400)peer.send(packet)
    }catch{s.close(4001)}
   })
  })
 })
 const interval=setInterval(()=>{
  for(const [label,t] of tickets)if(Date.now()>t.expires)tickets.delete(label)
  for(const id of groups.keys())update(id)
  for(const s of hub.clients){if(!s.alive)s.terminate();else{s.alive=false;s.ping()}}
 },10000)
 interval.unref()
 server.on('close',()=>clearInterval(interval))
 return {ticket,update,updateAll(){for(const id of groups.keys())update(id)}}
}
