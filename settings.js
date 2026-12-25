const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {backup,DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto')
const {check}=require('./game')
const derive=require('node:util').promisify(crypto.scrypt)
const digest=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
const address=s=>typeof s==='string'&&s.length<=180&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)
const actions=['config','saveSite','saveMail','testMail','backup','resetPassword','changePassword','roomInfo']
module.exports=db=>{
 const q=s=>db.prepare(s),mailFile=path.resolve(path.dirname(process.env.DB||'rooms.sqlite'),'smtp-private.json')
 const defaults={title:'五张牌',notice:'',logo:'',guest:true,registration:true}
 const site=()=>JSON.parse(q("SELECT v FROM settings WHERE k='publicSite'").get()?.v||'null')||defaults
 function mail(){
  if(fs.existsSync(mailFile))return JSON.parse(fs.readFileSync(mailFile,'utf8'))
  const e=process.env
  return {host:e.SMTP_HOST||'',port:Number(e.SMTP_PORT||465),user:e.SMTP_USER||'',pass:e.SMTP_PASS||'',from:e.SMTP_FROM||''}
 }
 async function deliver(to,subject,text){
  const {host,port,user,pass,from}=mail()
  check(host&&user&&pass&&from,'请联系管理员配置邮件服务')
  const smtp=require('nodemailer').createTransport({host,port,secure:port===465,requireTLS:true,auth:{user,pass},disableFileAccess:true,disableUrlAccess:true,connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000})
  try{await smtp.sendMail({from,to,subject,text})}catch{throw Error('发送失败，请检查发信地址、端口、授权码及 TLS 配置')}
 }
 const attempts=new Map()
 let running=0,exporting=false
 async function api(u,b,token,get){
  const a=b.action
  if(a==='site')return site()
  if(!actions.includes(a))return
  const id=u?.uid
  check(id>0&&!q('SELECT blocked FROM people WHERE id=?').get(id)?.blocked,'请先登录')
  if(a!=='changePassword')check(id===Number(process.env.ADMIN_UID),'仅管理员可操作')
  const audit=(op,target='系统')=>q('INSERT INTO audit VALUES(?,?,?,?)').run(id,op,target,Date.now())
  if(a==='config'){
   const {host,port,user,from,pass}=mail()
   return {site:site(),smtp:{host,port,user,from,saved:!!pass}}
  }
  if(a==='roomInfo'){
   const g=get(b.room);check(g,'房间不存在')
   return {players:g.p.map(x=>({name:x.name,score:x.score})),mode:g.mode?1:0,tier:g.tier??0,n:g.n,pack:g.pack,round:g.round,stage:g.stage}
  }
  if(a==='saveSite'){
   const {title,notice,guest,registration,logo}=b
   check(typeof title==='string'&&title.trim()&&title.length<=24&&typeof notice==='string'&&notice.length<=300,'名称限 24 字，公告限 300 字')
   check(typeof guest==='boolean'&&typeof registration==='boolean')
   check(logo===''||typeof logo==='string'&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]{20,5300}$/.test(logo),'请使用较小的图片')
   const value={title:title.trim(),notice:notice.trim(),guest,registration,logo}
   q("INSERT OR REPLACE INTO settings VALUES('publicSite',?)").run(JSON.stringify(value))
   audit('修改站点设置');return value
  }
  const now=Date.now()
  const hits=(attempts.get(id)||[]).filter(t=>now-t<60000)
  check(hits.length<8&&running<2,'操作频繁，请稍后再试')
  attempts.set(id,[...hits,now])
  check(typeof b.current==='string'&&b.current.length<=128,'请输入当前密码')
  const row=q('SELECT salt,pw FROM accounts WHERE uid=?').get(id)
  const stillValid=()=>check(q('SELECT 1 FROM sessions WHERE uid=? AND token=? AND expires>?').get(id,token,Date.now()),'请重新登录')
  running++
  try{
   check(crypto.timingSafeEqual(await digest(b.current,row.salt),row.pw),'当前密码不正确')
   stillValid()
   if(a==='saveMail'){
    const {host,port,user,from}=b,old=mail()
    check(typeof host==='string'&&host.length<=253&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(host)&&[465,587].includes(port),'请填写 SMTP 域名并选择 465 或 587')
    check(address(from)&&typeof user==='string'&&user.length>0&&user.length<=180,'请检查发信地址和登录名')
    const pass=b.pass||(host===old.host&&port===old.port&&user===old.user?old.pass:'')
    check(typeof pass==='string'&&pass.length&&pass.length<=512,'首次配置或更换服务器、端口、账号时必须输入授权码')
    const temp=mailFile+'.'+crypto.randomUUID()
    fs.writeFileSync(temp,JSON.stringify({host,port,user,from,pass}),{mode:0o600,flag:'wx'})
    fs.renameSync(temp,mailFile);audit('修改邮件设置');return {}
   }
   if(a==='testMail'){
    check(address(b.to),'收件地址无效')
    await deliver(b.to,site().title+' · 测试邮件','这是一封由管理员发起的发信配置测试邮件。')
    audit('测试发信');return {}
   }
   if(a==='backup'){
    check(!exporting,'正在备份');exporting=true
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'poker-')),file=path.join(dir,'rooms.sqlite')
    try{
     await backup(db,file)
     const copy=new DatabaseSync(file)
     try{
      copy.exec('PRAGMA secure_delete=ON; DELETE FROM sessions;')
      check(copy.prepare('PRAGMA integrity_check').get().integrity_check==='ok','备份校验失败')
     }finally{copy.close()}
     stillValid();audit('下载备份')
     return {file,dir}
    }catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e}
    finally{exporting=false}
   }
   const target=a==='changePassword'?id:b.target
   check(Number.isSafeInteger(target)&&q('SELECT uid FROM accounts WHERE uid=?').get(target),'玩家不存在')
   check(typeof b.next==='string'&&b.next.length>=12&&b.next.length<=128,'新密码需 12–128 位')
   const salt=crypto.randomBytes(32).toString('hex'),pw=await digest(b.next,salt)
   stillValid()
   db.exec('BEGIN IMMEDIATE')
   try{
    q('UPDATE accounts SET salt=?,pw=? WHERE uid=?').run(salt,pw,target)
    q('DELETE FROM sessions WHERE uid=?').run(target)
    audit(a==='changePassword'?'修改本人密码':'重置密码',String(target))
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
   return {}
  }finally{running--}
 }
 return {site,api,deliver}
}
