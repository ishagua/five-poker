const fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto'),{DatabaseSync}=require('node:sqlite')
const root=fs.mkdtempSync(require('path').join(require('os').tmpdir(),'five23-'))
process.env.PORT='0';process.env.DB=root+'/rooms.sqlite';process.env.ADMIN_UID='1'
let sent=[]
require('nodemailer').createTransport=config=>({sendMail:async m=>sent.push(m)})
const server=require('./server')
const db=new DatabaseSync(process.env.DB)
const current='test-only-1234',next='my-other-password',pw=crypto.scryptSync(current,'salt',64,{N:32768,r:8,p:3,maxmem:67108864})
for(const i of [1,2]){
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(i,'name'+i,'salt',pw)
 db.prepare('INSERT INTO people(id,nick) VALUES(?,?)').run(i,'name'+i)
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(crypto.createHash('sha256').update((''+i).repeat(64)).digest('hex'),i,Date.now()+60000)
}
async function call(i,action,data={}){
 const r=await fetch('http://127.0.0.1:'+server.address().port+'/api',{method:'POST',headers:{'content-type':'application/json',cookie:'__Host-five='+String(i).repeat(64)},body:JSON.stringify({action,current,...data})})
 return r.headers.get('content-type').includes('sqlite')?Buffer.from(await r.arrayBuffer()):r.json()
}
server.on('listening',async()=>{
 try{
 for(const a of ['config','saveMail','backup','resetPassword','roomInfo','saveSite','testMail'])for(let i of [0,2])assert.match((await call(i,a)).error,/登录|管理员/)
 const guest={key:'a'.repeat(48),n:3,mode:1,tier:2,name:'g'}
 const {id}=await call(0,'create',guest)
 assert.equal((await call(1,'roomInfo',{room:id})).tier,2)
 assert.equal((await call(1,'roomInfo',{room:id})).players[0].name,'g')
 const x={title:'好友牌室',notice:'开局见',guest:false,registration:false,logo:''}
 assert.deepEqual(await call(1,'saveSite',x),x)
 assert.deepEqual(await call(0,'site'),x)
 assert.match((await call(0,'create',guest)).error,/游客/)
 assert.equal((await call(0,'sync',{...guest,id})).id,id)
 assert.match((await call(0,'code')).error,/注册/)
 assert.match((await call(0,'register')).error,/注册/)
 const config={host:'smtp.example.org',from:'test@example.org',user:'test',port:465,pass:'privatestring'}
 assert.deepEqual(await call(1,'saveMail',config),{})
 assert.deepEqual(await call(1,'testMail',{to:'test@example.org'}),{})
 assert.equal(sent.length,1)
 assert(!JSON.stringify(await call(1,'config')).includes(config.pass))
 assert.ok((await call(1,'saveMail',{...config,pass:'',host:'new.example.org'})).error)
 assert.ok((await call(1,'backup',{current:'wrong'})).error)
 const file=await call(1,'backup')
 assert(!file.includes(config.pass));fs.writeFileSync(root+'/backup.db',file)
 const copy=new DatabaseSync(root+'/backup.db')
 assert.equal(copy.prepare('pragma integrity_check').get().integrity_check,'ok')
 assert(!copy.prepare('SELECT * FROM sessions').get())
 assert.equal(copy.prepare('SELECT id FROM rooms').get().id,id);copy.close()
 assert.deepEqual(await call(1,'resetPassword',{target:2,next}),{})
 assert.deepEqual(await call(2,'profile'),{})
 assert.equal((await call(0,'login',{username:'name2',password:next})).username,'name2')
 assert.deepEqual(await call(1,'changePassword',{next}),{})
 console.log('site, guest, registration, permissions, mock mail, backup, password tests passed')
 }finally{server.close();db.close();fs.rmSync(root,{recursive:true,force:true})}
})
