const {randomInt:r}=require('node:crypto')
const check=(ok,m='操作无效')=>{if(!ok)throw Error(m)}
const rank=c=>Math.floor(c/4)+(c===53?1:0)
function combo(a){
 if(a.length===2&&a.includes(52)&&a.includes(53))return 15
 return a.length&&a.every(x=>rank(x)===rank(a[0]))?rank(a[0]):-1
}
function deal(g){
 let {p,n}=g
 if(!g.deck.length){
  g.pack++;g.round=0
  g.deck=Array.from({length:54},(_,i)=>i)
  for(let i=53;i;i--){let j=r(i+1);[g.deck[i],g.deck[j]]=[g.deck[j],g.deck[i]]}
 }
 if(!g.round&&!g.history.length){
  do{g.dice=p.map(()=>r(1,7));g.first=g.dice.indexOf(Math.max(...g.dice))}
  while(g.dice.lastIndexOf(g.dice[g.first])!==g.first)
 }else g.dice=null
 Object.assign(g,{round:g.round+1,stage:'play',turn:g.first,duel:[],order:[],table:[],owner:-1,passed:[],bonus:false,events:[]})
 p.forEach(x=>Object.assign(x,{hand:[],seen:false}))
 for(let i=0;i<n*5&&g.deck.length;i++)p[(i+g.first)%n].hand.push(g.deck.pop())
 p.forEach(x=>x.hand.sort((a,b)=>a-b))
}
const ranks={3:[[5,-2,-3],[9,-3,-6],[15,-5,-10]],4:[[6,-1,-2,-3],[12,-2,-4,-6],[18,-3,-6,-9]]}
function settle(g,w){
 const {n,p,duel:d,order}=g
 const points=ranks[n][g.tier??0]
 const unit=points[0]*(n-1)*(d.length>1?2:1)
 let delta=p.map((x,i)=>!d.length?points[order.indexOf(i)]:
 d.length===1?(i===d[0]?unit:-unit/(n-1))*(w===d[0]?1:-1):
 !d.includes(i)?0:i===w?unit*(d.length-1):-unit)
 p.forEach((x,i)=>x.score+=delta[i])
 g.history.unshift({pack:g.pack,round:g.round,w,delta,type:['普通','单挑'][d.length]||'反挑'})
 g.first=w;g.stage='result'
}
const active=(g,i)=>!g.order.includes(i)&&(g.duel.length<2||g.duel.includes(i))
const waiting=(g,i)=>!g.p[i].seen&&!g.order.length
function advance(g,i){
 const {n,p,owner}=g
 for(let k=1;k<=n;k++){
  let j=(i+k)%n
  if(j!==owner&&!g.passed.includes(j)&&(active(g,j)||waiting(g,j)))return g.turn=j
 }
 g.table=[];g.passed=[];g.owner=-1
 if(!g.order.includes(owner)&&!g.spent){
  g.bonus=!active(g,owner)
  g.turn=owner
  // Only the unchallenged owner may finish automatically, never an inherited lead.
  if(!g.bonus&&p[owner].hand.length===1){
   const cards=p[owner].hand.slice()
   const audience=p.map((_,j)=>active(g,j))
   move(g,owner,{action:'play',cards})
   return {auto:true,owner,cards,audience}
  }
  return
 }
 for(let k=1;k<=n;k++)if(active(g,(owner+k)%n))return g.turn=(owner+k)%n
}
function legalFinish(g,c,rest){
 return g.duel.length||g.order.length||!(rest.length===1&&rest[0]===53||!rest.length&&c.length===1&&c[0]===53)
}
function automatic(g){
 const i=g.turn,h=g.p[i].hand
 if(waiting(g,i)&&g.duel.length>1)return {action:'no'}
 const size=g.table.length||1
 // At most five cards. Enumerate subsets to allow splitting groups and pairing jokers.
 let best
 for(let mask=1;mask<1<<h.length;mask++){
  const cards=h.filter((_,j)=>mask&(1<<j))
  if(cards.length!==size||combo(cards)<=combo(g.table))continue
  if(!legalFinish(g,cards,h.filter(v=>!cards.includes(v))))continue
  if(!best||combo(cards)<combo(best))best=cards
 }
 return best?{action:'play',cards:best}:{action:'pass'}
}
function move(g,i,{action:a,cards:c}){
 const {p,n,duel:d}=g,x=p[i]
 if(a==='end'){check(!i&&g.stage!=='end');g.stage='end';return}
 if(a==='deal'){check(!i&&['wait','result'].includes(g.stage)&&p.length===n);return deal(g)}
 check(g.stage==='play'&&i===g.turn,'请等待你的回合')
 if(a==='yes'||a==='no'){
  check(waiting(g,i));x.seen=true
  if(a==='yes'){d.push(i);g.events.unshift(x.name+(d.length===1?' 发起单挑':' 反挑'))}
  else if(d.length>1)return advance(g,i)
  return
 }
 check(!waiting(g,i)||d.length<2,'请先选择是否反挑')
 check(active(g,i)||g.bonus)
 if(a==='pass'){
  check(g.table.length,'自由出牌必须出牌')
  g.passed.push(i);g.events.unshift(x.name+' 不要')
 }else{
  check(a==='play'&&Array.isArray(c)&&new Set(c).size===c.length&&c.every(v=>x.hand.includes(v)))
  check(combo(c)>=0,'只可出同点牌或王对')
  check(!g.table.length||c.length===g.table.length&&combo(c)>combo(g.table),'请用相同张数的更大牌')
  let rest=x.hand.filter(v=>!c.includes(v))
  check(legalFinish(g,c,rest),'大王不压轴，请调整顺序')
  g.spent=g.bonus;x.hand=rest;g.table=c;g.owner=i;g.passed=[]
  g.events.unshift({name:x.name,c})
  if(!rest.length&&active(g,i)){
   if(d.length)return settle(g,i)
   g.order.push(i)
   if(g.order.length===n-1){g.order.push(p.findIndex((_,j)=>active(g,j)));return settle(g,g.order[0])}
  }
 }
 x.seen=true;g.bonus=false;return advance(g,i)
}
function view(g,i){
 const {n,mode,stage,history,pack,round,dice,order=[],duel=[],p,rev}=g
 let live=stage==='play',visible=live&&(active(g,i)||waiting(g,i)||g.turn===i&&g.bonus)
 let team=visible&&mode&&duel.length===1&&p.every(x=>x.seen)&&!duel.includes(i)
 return {i,n,limit:g.limit||0,remaining:visible&&g.deadline?Math.max(0,g.deadline-Date.now()):0,tier:g.tier??0,mode:mode?1:0,stage,history,pack,round,dice,order,duel,rev,left:g.deck.length,
 players:p.map(({name,score,hand},j)=>({name,score,count:visible?hand.length:null,
 cards:visible&&(j===i||team&&!duel.includes(j))?hand:null})),
 ...visible&&{turn:g.turn,ask:waiting(g,i),bonus:g.bonus,table:g.table,events:g.events.slice(0,4),owner:g.owner}}
}
module.exports={automatic,check,move,view,combo}
