const crypto=require('node:crypto'),derive=require('node:util').promisify(crypto.scrypt)
const random=()=>crypto.randomBytes(32).toString('hex')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const {check}=require('./game')
module.exports=(db,social,settings)=>{
 db.exec(`CREATE TABLE IF NOT EXISTS accounts(uid INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,pw BLOB);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS seats(uid INTEGER,room TEXT,PRIMARY KEY(uid,room));`)
 let running=0
 const hits=new Map()
 return async(req,res,b,get)=>{
  const a=b.action,token=hash((req.headers.cookie||'').match(/(?:^|; *)__Host-five=([a-f0-9]{64})\b/)?.[1]||'')
  let u=db.prepare('SELECT uid,username FROM accounts JOIN sessions USING(uid) WHERE token=? AND expires>?').get(token,Date.now())
  const cookie=t=>res.setHeader('Set-Cookie','__Host-five='+t+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(t?2592000:0))
  if(a==='logout'){db.prepare('DELETE FROM sessions WHERE token=?').run(token);cookie('');return {reply:{}}}
  if(['login','register','code'].includes(a)){
   const name=String(b.username||'').trim().toLowerCase(),pass=b.password
   const mail=/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(name)&&name.length<=128
   if(a!=='login')check(settings.site().registration,'注册已关闭')
   if(a!=='login')check(mail,'请输入有效的邮箱地址')
   if(a==='code'){await social.email(name,req.headers['x-real-ip']||req.socket.remoteAddress);return {reply:{}}}
   check(mail||/^[a-z0-9_\u4e00-\u9fff]{2,10}$/.test(name),'账号为 2–10 位汉字、字母、数字或下划线')
   check(typeof pass==='string'&&pass.length>=8&&pass.length<=128,'密码长度 8–128 位')
   const ip=req.headers['x-real-ip']||req.socket.remoteAddress
   for(const [k,v] of hits)if(v.until<Date.now())hits.delete(k)
   const h=hits.get(ip)||{count:0,until:Date.now()+60000}
   hits.set(ip,h);check(++h.count<=15&&running<3,'请求频繁，请稍后再试')
   let row=db.prepare('SELECT * FROM accounts WHERE username=?').get(name)
   const salt=a==='register'?random():row?.salt||random()
   running++
   let pw
   try{pw=await derive(pass,salt,64,{N:32768,r:8,p:3,maxmem:67108864})}finally{running--}
   if(a==='register'){
    check(settings.site().registration,'注册已关闭')
    social.verify(name,b)
    check(db.prepare('INSERT OR IGNORE INTO accounts(username,salt,pw) VALUES(?,?,?)').run(name,salt,pw).changes,'账号已被使用')
    row=db.prepare('SELECT uid FROM accounts WHERE username=?').get(name)
    db.prepare('INSERT INTO people(id,nick) VALUES(?,?)').run(row.uid,b.nick)
   }else check(row&&db.prepare("SELECT salt FROM accounts WHERE uid=?").get(row.uid)?.salt===row.salt&&crypto.timingSafeEqual(pw,row.pw),'账号或密码错误')
   check(!social.person(row.uid)?.blocked,'账号已停用')
   const t=random()
   db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),token)
   db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(t),row.uid,Date.now()+2592000000)
   cookie(t);return {reply:{username:name}}
  }
  const setting=await settings.api(u,b,token,get)
  if(setting)return {reply:setting}
  const result=social.api(u,b,get)
  if(result)return {reply:result}
  if(a==='profile'){
   if(!u)return {reply:{}}
   const rooms=db.prepare('SELECT room FROM seats WHERE uid=? ORDER BY rowid DESC').all(u.uid).map(({room})=>{
    const g=get(room),i=g.p.findIndex(x=>x.key==='uid:'+u.uid)
    return {room,score:g.p[i].score,rounds:g.history.length,wins:g.history.filter(t=>t.delta[i]>0).length,ended:g.stage==='end'}
   })
   return {reply:{username:u.username,nick:u.nick,uid:u.uid,rooms}}
  }
  check((b.user||'')===(u?.username||''),'登录状态变更，请刷新页面')
  return {u}
 }
}
