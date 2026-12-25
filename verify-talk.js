const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),fs=require('fs'),os=require('os'),path=require('path')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'five-check-'))
process.env.DB=dir+'/test.db';process.env.ADMIN_UID='1';process.env.PORT='0'
const db=new DatabaseSync(process.env.DB)
db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,data TEXT);CREATE TABLE accounts(uid INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,pw BLOB);INSERT INTO accounts(uid,username) VALUES(1,'old1'),(2,'old2'),(3,'old3')")
const p=[1,2,3].map((v,i)=>({name:'old'+v,key:'uid:'+v,seen:true,score:0,hand:[[0],[1,5],[3,11]][i]}))
const g={p,stage:'play',rev:1,n:3,pack:1,round:2,turn:0,duel:[],mode:1,passed:[],events:[],order:[],deck:[],table:[],history:[{delta:[5,-2,-3]}]}
db.prepare("INSERT INTO rooms VALUES('123456',?)").run(JSON.stringify(g))
const server=require('./server')
const api=async (i,action,extra={})=>{
 const token=String(i).repeat(64)
 const r=await fetch('http://127.0.0.1:'+server.address().port+'/api',{method:'POST',headers:{'Content-Type':'application/json',cookie:'__Host-five='+token},body:JSON.stringify({id:'123456',action,user:'old'+i,key:'a'.repeat(48),...extra})})
 return r.json()
}
server.on('listening',async()=>{
 try{
 for(let i=1;i<=3;i++)db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(require('crypto').createHash('sha256').update(String(i).repeat(64)).digest('hex'),i,Date.now()+50000)
 const WS=require('ws'),once=require('events').once,wait=ms=>new Promise(r=>setTimeout(r,ms))
 const port=server.address().port
 const group=[]
 async function connect(i,room='123456',bad=false){
  const {ticket,seat}=await api(i,'voiceTicket',{id:room})
  assert(ticket)
  const socket=new WS('ws://127.0.0.1:'+port+'/talk',{origin:'http://localhost:'+port})
  await once(socket,'open')
  socket.frames=0
  socket.on('message',(m,binary)=>{if(binary)socket.frames++;else socket.state=JSON.parse(m)})
  socket.send(JSON.stringify({ticket,seat,room:bad?'777777':room}))
  if(bad){assert.equal((await once(socket,'close'))[0],4001);return}
  await once(socket,'message')
  socket.send('on')
  group.push(socket)
 }
 db.prepare("INSERT INTO rooms VALUES('777777',?)").run(JSON.stringify(g))
 await connect(2,'123456',true)
 await connect(1);await connect(2);await connect(3);await connect(2,'777777')
 const [a,b,c,d]=group
 await wait(60)
 a.send(Buffer.alloc(640));await wait(60)
 assert.equal(b.frames,1);assert.equal(c.frames,1);assert.equal(d.frames,0)
 await api(1,'play',{cards:[0],rev:1});await wait(50)
 assert(a.state.paused)
 a.send(Buffer.alloc(640));b.send(Buffer.alloc(640));await wait(60)
 assert.equal(a.frames,0);assert.equal(b.frames,1);assert.equal(c.frames,2)
 await api(1,'closeRoom',{room:'123456'});await wait(80)
 assert.equal(b.readyState,3);assert.equal(d.readyState,1)
 for(const x of group)x.terminate()
 console.log('tickets / room isolation / eliminated seat / admin close OK')
 }finally{server.close();db.close()}
})
