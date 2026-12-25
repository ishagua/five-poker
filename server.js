const {DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto'),{move,view,check}=require('./game')
const db=new DatabaseSync(process.env.DB||'rooms.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,data TEXT)')
const get=id=>JSON.parse(db.prepare('SELECT data FROM rooms WHERE id=?').get(id)?.data||'null')
const html=require('fs').readFileSync(__dirname+'/index.html')
require('http').createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(req.method==='GET'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 res.setHeader('Content-Type','application/json')
 try{
  check(req.method==='POST'&&req.headers['content-type']==='application/json')
  let raw=''
  for await(const chunk of req){raw+=chunk;check(raw.length<4096)}
  const b=JSON.parse(raw),a=b.action
  let {id,key,n,mode}=b,name=String(b.name||'').trim().slice(0,10)
  check(typeof key==='string'&&/^[a-f0-9]{48}$/.test(key))
  key=crypto.createHash('sha256').update(key).digest('hex')
  let g
  if(a==='create'){
   check([3,4].includes(n)&&[0,1,2].includes(mode))
   do{id=String(crypto.randomInt(100000,1000000))}while(get(id))
   g={p:[],deck:[],history:[],rev:0,stage:'wait',pack:0,n,mode}
  }else{check(typeof id==='string'&&(g=get(id)),'房间不存在')}
  let i=g.p.findIndex(x=>x.key===key)
  if(i<0){
   check(['create','join'].includes(a)&&g.stage==='wait'&&g.p.length<g.n,'无法加入，请检查座位或原浏览器')
   check(name&&!g.p.some(x=>x.name===name),'请使用未重复的昵称')
   i=g.p.push({key,name,score:0})-1
  }else if(!['join','sync'].includes(a)){
   check(b.rev===g.rev,'牌局已更新');move(g,i,b)
  }
  if(a!=='sync'){
   g.rev++;db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)').run(id,JSON.stringify(g))
  }
  res.end(JSON.stringify(a==='sync'&&b.rev===g.rev?{}:{id,...view(g,i)}))
 }catch(e){res.end(JSON.stringify({error:e.message}))}
}).listen(process.env.PORT||31542,'127.0.0.1')
