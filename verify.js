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
 assert.equal((await api(1,'details')).stats.score,5)
 assert.equal((await api(2,'rank',{period:'day'})).rows.length,0)
 assert.ok((await api(2,'block',{target:1,block:true})).error)
 assert.ok((await api(2,'closeRoom',{room:'123456'})).error)
 assert.equal((await api(1,'admin')).count,3)
 await api(1,'play',{cards:[0],rev:1})
 await api(2,'play',{cards:[5],rev:2})
 const hidden=await api(1,'sync')
 assert.deepEqual(hidden.calls.map(x=>x.k),[0]);assert(!hidden.events)
 assert.deepEqual((await api(3,'sync')).calls.map(x=>x.k),[0,1])
 await api(3,'play',{cards:[11],rev:3})
 await api(2,'pass',{rev:4})
 await api(3,'play',{cards:[3],rev:5})
 assert.equal((await api(1,'details')).stats.score,10)
 assert.equal((await api(3,'rank',{period:'week'})).rows[0].score,5)
 await api(1,'block',{target:2,block:true})
 assert.deepEqual(await api(2,'profile'),{})
 console.log('migration, admin controls, voice privacy and rankings OK')
 } finally {server.close();db.close()}
})
