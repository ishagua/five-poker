const {DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto'),{move,view,check,automatic}=require('./game')
const db=new DatabaseSync(process.env.DB||'rooms.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,data TEXT)')
const get=id=>JSON.parse(db.prepare('SELECT data FROM rooms WHERE id=?').get(id)?.data||'null')
db.exec('CREATE TABLE IF NOT EXISTS accounts(uid INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,pw BLOB)')
const settings=require('./settings')(db),social=require('./social')(db,settings),account=require('./accounts')(db,social,settings)
const chats=new Map()
db.exec("CREATE TABLE IF NOT EXISTS speakers(player TEXT PRIMARY KEY, voice TEXT NOT NULL)")
const speaker=player=>db.prepare('SELECT voice FROM speakers WHERE player=?').get(player)?.voice||'female'
function recordCall(g,i,k,audience){
 g.calls=[...(g.calls||[]),{rev:g.rev+1,k,audience,voice:speaker(g.p[i].key)}].slice(-8)
}
const sounds=Object.fromEntries(['turn','music','voice','male'].map(k=>[k,require('fs').readFileSync(__dirname+'/'+k+'.mp3')]))
const html=require('fs').readFileSync(__dirname+'/index.html')
module.exports=require('http').createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY')
 if(req.method==='GET'&&['/api?turn','/api?music','/api?voice','/api?male'].includes(req.url)){
  res.setHeader('Content-Type','audio/mpeg');res.setHeader('Cache-Control','private,max-age=86400')
  return res.end(sounds[req.url.slice(5)])
 }
 if(req.method==='GET'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 res.setHeader('Content-Type','application/json')
 try{
  check(req.method==='POST'&&req.headers['content-type']==='application/json')
  req.setEncoding('utf8');let raw=''
  for await(const chunk of req){raw+=chunk;check(raw.length<8000)}
  const b=JSON.parse(raw),a=b.action
  const {reply,u}=await account(req,res,b,get)
  if(a==='backup'&&reply?.file){
   const fs=require('fs'),stream=fs.createReadStream(reply.file)
   res.setHeader('Content-Type','application/vnd.sqlite3')
   res.setHeader('Content-Disposition','attachment; filename="five-'+Date.now()+'.sqlite"')
   require('stream').pipeline(stream,res,()=>fs.rm(reply.dir,{recursive:true,force:true},()=>{}))
   return
  }
  if(a==='profile'&&reply?.uid)reply.speaker=speaker('uid:'+reply.uid)
  if(['closeRoom','block','logout','resetPassword','changePassword'].includes(a))talk.updateAll?.()
  if(reply)return res.end(JSON.stringify(reply))
  let {id,key,n,mode,tier=0,limit=0}=b,name=String(b.name||'').trim().slice(0,10)
  if(a==='setSpeaker'&&u){
   check(['male','female'].includes(b.voice))
   db.prepare('INSERT OR REPLACE INTO speakers VALUES(?,?)').run('uid:'+u.uid,b.voice)
   return res.end('{}')
  }
  check(typeof key==='string'&&/^[a-f0-9]{48}$/.test(key))
  key=crypto.createHash('sha256').update(key).digest('hex')
  if(u){key='uid:'+u.uid;name=u.nick}
  let g
  if(a==='create'){
   check([3,4].includes(n)&&[0,1].includes(mode)&&[0,1,2].includes(tier)&&[0,10,15,20,30,60].includes(limit))
   do{id=String(crypto.randomInt(100000,1000000))}while(get(id))
   g={p:[],deck:[],history:[],rev:0,stage:'wait',pack:0,n,mode,tier,limit}
  }else{check(typeof id==='string'&&(g=get(id)),'房间不存在')}
  const previous=g.history.length
  let i=g.p.findIndex(x=>x.key===key)
  if(a==='voiceTicket')return res.end(JSON.stringify(talk.ticket(id,i,g,u,req)))
  if(a==='chat'||a==='messages'){
   check(i>=0&&g.stage!=='end')
   let line=chats.get(id)
   if(a==='chat'){
    check(g.stage!=='play'||view(g,i).turn!=null,'等待结算期间不能聊天')
    line={who:i,text:social.chat(id+':'+i,b.index),ts:Date.now()}
    chats.set(id,line)
   }
   return res.end(JSON.stringify(g.stage==='play'&&view(g,i).turn==null?{}:{line}))
  }
  if(a==='setSpeaker'){
   check(i>=0&&['male','female'].includes(b.voice))
   db.prepare('INSERT OR REPLACE INTO speakers VALUES(?,?)').run(key,b.voice)
   return res.end('{}')
  }
  if(i<0){
   check(u||settings.site().guest,'游客入口已关闭，请登录')
   check(['create','join'].includes(a)&&g.stage==='wait'&&g.p.length<g.n,'无法加入，请检查座位或原浏览器')
   check(name&&!g.p.some(x=>x.name===name),'请使用未重复的昵称')
   if(!u&&b.voice==='male')db.prepare('INSERT OR REPLACE INTO speakers VALUES(?,?)').run(key,b.voice)
   i=g.p.push({key,name,score:0})-1
  }else if(!['join','sync'].includes(a)){
   check(b.rev===g.rev,'牌局已更新')
   if(a!=='end'&&g.stage==='play'&&g.deadline&&Date.now()>=g.deadline){
    expire(id,g)
    return res.end(JSON.stringify({error:'本轮已超时，系统已代打'}))
   }
   perform(g,i,b)
  }
  if(a!=='sync')save(id,g,previous,u)
  const icons=g.p.map(x=>x.key.startsWith('uid:')?social.person(+x.key.slice(4))?.icon:null)
  res.end(JSON.stringify(a==='sync'&&b.rev===g.rev?{}:{id,icons,calls:(g.calls||[]).filter(x=>x.audience[i]).map(({k,rev,voice})=>({k,rev,voice})),...view(g,i)}))
 }catch(e){res.end(JSON.stringify({error:e.message}))}
}).listen(process.env.PORT||31542,'127.0.0.1')
const talk=require('./talk')(module.exports,db,get)

function perform(g,i,b){
 const a=b.action,oldTurn=g.turn
   const audience=g.p.map((_,j)=>view(g,j).turn!=null)
   const extra=move(g,i,b)
   if(a==='deal')g.calls=[]
   if(['yes','pass','play'].includes(a)){
    const c=b.cards
    const k=a==='yes'?(g.duel.length===1?56:57):a==='pass'?55:c[0]>=52?(c.length===2?54:c[0]):13*(c.length-1)+Math.floor(c[0]/4)
    recordCall(g,i,k,audience)
   }
   if(extra?.auto){
    const v=extra.cards[0]
    recordCall(g,extra.owner,v>=52?v:v>>2,extra.audience)
   }
 if(g.stage!=='play'||!g.limit)delete g.deadline
 else if(a==='deal'||oldTurn!==g.turn||a==='play'||a==='pass')
  g.deadline=Date.now()+g.limit*1000
}
function save(id,g,previous,u){
   db.exec('BEGIN')
   try{
   if(g.history.length>previous){
    g.history[0].time=Date.now();g.history[0].participants=g.duel
    social.record(id,g)
   }
   if(u)db.prepare('INSERT OR IGNORE INTO seats VALUES(?,?)').run(u.uid,id)
   g.rev++;db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)').run(id,JSON.stringify(g))
   db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
 schedule(id,g)
 talk.update(id,g)
}
const timers=new Map()
function expire(id,g){
 const previous=g.history.length,i=g.turn
 const b=automatic(g)
 perform(g,i,b)
 g.events.unshift(g.p[i].name+' 超时'+({play:'代出',pass:'不要',no:'不反挑'})[b.action])
 save(id,g,previous)
}
function schedule(id,g){
 clearTimeout(timers.get(id))
 timers.delete(id)
 if(g?.stage!=='play'||!g.deadline)return
 const timer=setTimeout(()=>{
  timers.delete(id)
  try{
   const current=get(id)
   if(current?.stage!=='play'||!current.deadline)return
   if(current.deadline>Date.now())return schedule(id,current)
   expire(id,current)
  }catch(err){console.error('自动出牌失败',id,err.message)}
 },Math.max(0,g.deadline-Date.now()))
 timers.set(id,timer.unref())
}
for(const row of db.prepare("SELECT id,data FROM rooms WHERE json_extract(data,'$.stage')='play' AND json_extract(data,'$.deadline')>0").iterate())schedule(row.id,JSON.parse(row.data))
module.exports.on('close',()=>{for(const t of timers.values())clearTimeout(t);timers.clear()})
