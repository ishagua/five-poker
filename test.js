const {move,view,combo}=require('./game'),assert=require('assert')
let games=0
for(let n of [3,4])for(let tier of [0,1,2])for(let mode of [0,1]){
 let g={n,mode,tier,p:Array.from({length:n},(_,i)=>({name:'P'+i,score:0})),deck:[],stage:'wait',history:[],pack:0}
 for(let k=0;k<500;k++){
 move(g,0,{action:'deal'})
 if(!k)assert(g.dice)
 let steps=0
 while(g.stage==='play'){
 assert(++steps<150)
 const i=g.turn,v=view(g,i),h=g.p[i].hand
 for(let j=0;j<n;j++){
 const t=view(g,j)
 if(t.turn===undefined)assert(!t.events&&!t.table&&t.players.every(x=>!x.cards))
 if(!mode||g.duel.length!==1||g.duel.includes(j)||!g.p.every(x=>x.seen))assert(t.players.every((x,b)=>b===j||!x.cards))
 }
 if(v.ask&& (g.duel.length>1||Math.random()<.18)){
 move(g,i,{action:!g.duel.length||Math.random()<.45?'yes':'no'});continue
 }
 let opts=[]
 for(let mask=1;mask<1<<h.length;mask++){
 let c=h.filter((_,j)=>mask>>j&1)
 if(combo(c)<0||g.table.length&&(c.length!==g.table.length||combo(c)<=combo(g.table)))continue
 if(!g.duel.length&&!g.order.length&&h.includes(53)&&!c.includes(53)&&c.length===h.length-1)continue
 opts.push(c)
 }
 if(g.table.length&&(!opts.length||Math.random()<.2))move(g,i,{action:'pass'})
 else move(g,i,{action:'play',cards:opts[Math.floor(Math.random()*opts.length)]})
 }
 assert.equal(g.p.reduce((s,x)=>s+x.score,0),0)
 games++
 }
}
console.log(games,'rounds passed')
let g={stage:'play',turn:1,n:4,duel:[0],p:[[1,2],[53,40,7],[4,5],[3,8]].map((hand,i)=>({hand,seen:i===0})),passed:[],order:[],table:[0],owner:0,events:[],deck:[]}
function act(i,action,cards){move(g,i,{action,cards})}
act(1,'no');act(1,'play',[53]);act(2,'yes');act(2,'pass');act(3,'no');act(0,'pass')
assert(g.bonus&&g.turn===1)
act(1,'play',[40]);act(2,'pass');act(0,'pass')
assert(!g.bonus&&g.turn===2&&!g.table.length)
assert(!view(g,1).events)
g.duel=[];g.p[2].hand=[5,53]
assert.throws(()=>act(2,'play',[5]),/大王/)
console.log('bonus and joker passed')
function table(hands,duel=[],order=[]){
 return {stage:'play',n:hands.length,turn:0,table:[],owner:-1,passed:[],order,events:[],duel,mode:0,pack:1,round:1,history:[],p:hands.map((hand,i)=>({name:'P'+i,hand,score:0,seen:true}))}
}
g=table([[0,8],[1,2],[3,4]])
act(0,'play',[0]);act(1,'pass');assert.deepEqual(g.p[0].hand,[8]);act(2,'pass')
assert.deepEqual(g.order,[0]);assert.equal(g.turn,1);assert.deepEqual(g.table,[8])
g=table([[0,8],[4,5,9],[6,7]])
act(0,'play',[0]);act(1,'play',[4]);act(2,'pass');act(0,'pass')
assert.equal(g.turn,1);assert.deepEqual(g.p[0].hand,[8])
g=table([[0],[3],[5,6]])
act(0,'play',[0]);act(1,'pass');act(2,'pass')
assert.equal(g.turn,1);assert.deepEqual(g.p[1].hand,[3])
g=table([[0,1,53],[2,4],[7,8]],[0])
act(0,'play',[0,1]);act(1,'pass');act(2,'pass')
assert.equal(g.stage,'result');assert.deepEqual(g.history[0].delta,[10,-5,-5])
g=table([[0,1,6],[2,4],[7,8]],[0,2])
act(0,'play',[0,1]);act(2,'pass')
assert.deepEqual(g.history[0].delta,[20,0,-20])
console.log('last-card rules passed')
for(const n of [3,4])for(const tier of [0,1,2])for(const mode of [0,1]){
 const ids=Array.from({length:n},(_,i)=>i)
 const base=(n===3?[5,9,15]:[6,12,18])[tier]
 const unit=base*(n-1)
 function finish(d,expected){
  g=table(ids.map(i=>[i]),d,d.length?[]:ids.slice(1,-1))
  Object.assign(g,{mode,tier})
  act(0,'play',[0])
  assert.deepEqual(g.history[0].delta,expected)
 }
 finish([],n===3?[[-2,5,-3],[-3,9,-6],[-5,15,-10]][tier]:[-2,6,-1,-3].map(x=>x*(tier+1)))
 finish([0],ids.map(i=>i?-base:unit))
 finish([1],ids.map(i=>i===1?-unit:base))
 for(let m=2;m<=n;m++)finish(ids.slice(0,m),ids.map(i=>i>=m?0:i?-2*unit:2*unit*(m-1)))
}
console.log('all score tiers passed')
for(const action of ['play','pass']){
 g=table([[0,1,2],[4,5],[8,9],[12,13]],[0])
 g.deck=[];g.mode=1
 g.p.slice(1).forEach(x=>x.seen=false)
 act(0,'play',[0])
 assert.throws(()=>act(1,'play',[4,5]))
 assert(view(g,1).ask)
 act(1,action,[4])
 assert(!view(g,1).ask&&view(g,2).ask&&!view(g,1).players[2].cards)
 const copy=structuredClone(g)
 act(2,'yes')
 act(2,'pass')
 assert.throws(()=>act(3,'pass'))
 act(3,'no')
 assert.deepEqual(g.duel,[0,2])
 g=copy
 act(2,'pass');act(3,'pass')
 assert(view(g,1).players[2].cards)
}
console.log('direct play and pass passed')
