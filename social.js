const {check}=require('./game')
const crypto=require('crypto')
const nickOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_\u4e00-\u9fff]{2,10}$/.test(s)
const phrases=['大家好！','好牌！','稍等一下','轮到你啦','再来一局','👍','😂','👏','😎','🤝']
module.exports=db=>{
 const q=s=>db.prepare(s)
 db.exec(`
 CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY,nick TEXT UNIQUE COLLATE NOCASE,icon TEXT DEFAULT '♠',seen INTEGER DEFAULT 0,blocked INTEGER DEFAULT 0);
 INSERT OR IGNORE INTO people(id,nick) SELECT uid,username FROM accounts WHERE username NOT LIKE '%@%';
 CREATE TABLE IF NOT EXISTS friends(src INTEGER,dst INTEGER,ok INTEGER DEFAULT 0,PRIMARY KEY(src,dst));
 CREATE TABLE IF NOT EXISTS invites(src INTEGER,dst INTEGER,room TEXT,until INTEGER,PRIMARY KEY(src,dst));
 CREATE TABLE IF NOT EXISTS ledger(id INTEGER,room TEXT,seq INTEGER,ts INTEGER,points INTEGER,role TEXT,PRIMARY KEY(id,room,seq));
 CREATE TABLE IF NOT EXISTS audit(admin INTEGER,op TEXT,target TEXT,ts INTEGER);
 CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);
 `)
 const admin=id=>id===Number(process.env.ADMIN_UID)&&id>0
 function record(room,g,t=g.history[0],seq=g.history.length){
  g.p.forEach((x,i)=>{
   if(!x.key.startsWith('uid:'))return
   const role=t.participants?.includes(i)?(t.participants[0]===i?'solo':'counter'):'other'
   q('INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?,?)').run(+x.key.slice(4),room,seq,t.time||0,t.delta[i],role)
  })
 }
 if(!q("SELECT 1 FROM settings WHERE k='migrated'").get()){
  db.exec('BEGIN')
  for(const row of q('SELECT * FROM rooms').all()){
   const g=JSON.parse(row.data)
   g.history.forEach((t,i)=>record(row.id,g,t,g.history.length-i))
  }
  db.exec("INSERT INTO settings VALUES('migrated','1');COMMIT")
 }
 const codes=new Map(),limits=new Map()
 function limit(k,n,ms){
  const now=Date.now()
  for(const [key,v] of limits)if(v.until<=now)limits.delete(key)
  const v=limits.get(k)||{until:now+ms,num:0}
  limits.set(k,v);check(++v.num<=n,'操作频繁，请稍后再试')
 }
 async function email(name,ip){
  const env=process.env
  check(env.SMTP_HOST&&env.SMTP_FROM&&env.SMTP_USER&&env.SMTP_PASS,'请联系房主配置邮件服务')
  limit('mail'+ip,5,600000);limit(name,1,60000)
  for(const [k,v] of codes)if(v.until<Date.now())codes.delete(k)
  const code=String(crypto.randomInt(100000,1000000))
  const port=Number(env.SMTP_PORT||465)
  const transport=require('nodemailer').createTransport({host:env.SMTP_HOST,port,secure:port===465,requireTLS:true,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},connectionTimeout:10000,socketTimeout:15000})
  try{await transport.sendMail({from:env.SMTP_FROM,to:name,subject:'五张牌 · 注册验证',text:'验证码 '+code+'，10 分钟内有效。请勿转发。若非本人操作请忽略。'})}
  catch{throw Error('邮件发送失败，请检查发信配置')}
  codes.set(name,{code,until:Date.now()+600000,tries:0})
 }
 function verify(name,b){
  const v=codes.get(name)
  check(nickOK(b.nick),'昵称为 2–10 位汉字、字母、数字或下划线')
  check(!q('SELECT id FROM people WHERE nick=?').get(b.nick),'昵称已使用')
  check(v&&v.until>Date.now()&&++v.tries<=5&&v.code===b.code,'验证码错误或已过期')
  codes.delete(name)
 }
 function stats(id){
  return q(`SELECT count(*) total,coalesce(sum(points),0) score,count(*) FILTER(WHERE points>0) wins,
  count(*) FILTER(WHERE role='solo') solo,count(*) FILTER(WHERE role='solo' AND points>0) soloWin,
  count(*) FILTER(WHERE role='counter') counter,count(*) FILTER(WHERE role='counter' AND points>0) counterWin FROM ledger WHERE id=? AND points<>0`).get(id)
 }
 const person=id=>q('SELECT * FROM people WHERE id=?').get(id)
 const chat=(id,i)=>{limit('chat'+id,1,1300);check(Number.isInteger(i)&&phrases[i]);return phrases[i]}
 function api(u,b,get){
  const a=b.action,id=u?.uid,now=Date.now(),j=Number(b.target)
  if(a==='rank'){
   const day=Math.floor((now+28800000)/86400000)
   const from=b.period==='day'?day:b.period==='week'?day-(day+3)%7:0
   return {rows:q('SELECT nick,icon,sum(points) score,count(*) rounds FROM ledger JOIN people USING(id) WHERE ts>=? AND blocked=0 AND points<>0 GROUP BY id ORDER BY score DESC,rounds DESC,id LIMIT 50').all(from*86400000-28800000)}
  }
  if(!id)return
  const me=person(id)
  check(me&&!me.blocked,'账号已停用')
  u.nick=me.nick;u.icon=me.icon
  if(now-me.seen>10000)q('UPDATE people SET seen=? WHERE id=?').run(now,id)
  if(a==='details')return {...me,admin:admin(id),stats:stats(id)}
  if(a==='edit'){
   check(nickOK(b.nick),'昵称为 2–10 位汉字、字母、数字或下划线')
   check(typeof b.icon==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{20,6000}$/.test(b.icon)||['♠','♥','♦','♣','🐼','🐱','🐯','🦊'].includes(b.icon),'头像过大或格式错误')
   check(q('UPDATE OR IGNORE people SET nick=?,icon=? WHERE id=?').run(b.nick,b.icon,id).changes,'昵称已被使用')
   return {}
  }
  if(a==='social'){
   const list=q('SELECT id,nick,icon,seen,src,ok FROM friends JOIN people ON id=CASE WHEN src=? THEN dst ELSE src END WHERE (src=? OR dst=?) AND blocked=0 ORDER BY seen DESC').all(id,id,id)
   const invites=q('SELECT src,nick,room FROM invites JOIN people ON src=id WHERE dst=? AND until>? AND blocked=0').all(id,now).filter(x=>{let g=get(x.room);return g?.stage==='wait'&&g.p.length<g.n})
   return {list:list.map(x=>({...x,online:now-x.seen<45000,seen:undefined})),invites}
  }
  if(['add','accept','remove','invite','dismiss'].includes(a)){
   limit('friend'+id,30,60000)
   const target=a==='add'?q('SELECT * FROM people WHERE id=? OR nick=? ORDER BY id=? DESC LIMIT 1').get(String(b.query),String(b.query),String(b.query)):Number.isSafeInteger(j)&&person(j)
   check(target&&target.id!==id&&!target.blocked,'未找到该玩家')
   const k=target.id
   const pair=' WHERE (src=? AND dst=?) OR (dst=? AND src=?)'
   const link=q('SELECT * FROM friends'+pair).get(id,k,id,k)
   if(a==='add'){
    check(!link,'已有好友关系或申请')
    q('INSERT INTO friends(src,dst) VALUES(?,?)').run(id,k)
   }else if(a==='accept'){
    check(link?.dst===id);q('UPDATE friends SET ok=1 WHERE dst=? AND src=?').run(id,k)
   }else if(a==='remove'){
    for(const table of ['friends','invites'])q('DELETE FROM '+table+pair).run(id,k,id,k)
   }else if(a==='dismiss')q('DELETE FROM invites WHERE src=? AND dst=?').run(k,id)
   else{
    const g=get(b.room)
    check(link?.ok&&g?.stage==='wait'&&g.p.length<g.n&&g.p.some(x=>x.key==='uid:'+id)&&!g.p.some(x=>x.key==='uid:'+k),'请在未满的房间邀请好友')
    q('INSERT OR REPLACE INTO invites VALUES(?,?,?,?)').run(id,k,b.room,now+300000)
   }
   return {}
  }
  if(['admin','block','closeRoom'].includes(a)){
   check(admin(id),'仅管理员可操作')
   if(a==='admin'){
    const term='%'+String(b.query||'').slice(0,50)+'%'
    return {count:q('SELECT count(*) n FROM people').get().n,online:q('SELECT count(*) n FROM people WHERE seen>? AND blocked=0').get(now-45000).n,
    users:q('SELECT id,nick,blocked FROM people WHERE nick LIKE ? OR CAST(id AS TEXT) LIKE ? ORDER BY id DESC LIMIT 50').all(term,term),
    rooms:q("SELECT id,json_extract(data,'$.stage') stage,json_array_length(data,'$.p') seats FROM rooms WHERE stage!='end' AND id LIKE ? ORDER BY rowid DESC LIMIT 50").all(term),
    log:q('SELECT * FROM audit ORDER BY rowid DESC LIMIT 10').all()}
   }
   if(a==='block'){
    check(Number.isSafeInteger(j)&&person(j)&&j!==id&&typeof b.block==='boolean')
    q('UPDATE people SET blocked=? WHERE id=?').run(+b.block,j)
    if(b.block)q('DELETE FROM sessions WHERE uid=?').run(j)
   }else{
    const g=get(b.room);check(g&&g.stage!=='end')
    g.stage='end';g.rev++;q('UPDATE rooms SET data=? WHERE id=?').run(JSON.stringify(g),b.room)
   }
   q('INSERT INTO audit VALUES(?,?,?,?)').run(id,a==='block'?(b.block?'停用':'恢复'):'解散',String(b.room||j),now)
   return {}
  }
 }
 return {api,chat,email,verify,record,person}
}
