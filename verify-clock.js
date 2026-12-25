const assert=require('node:assert/strict'),{automatic,move}=require('./game')
const choose=(hand,table=[],duel=[])=>automatic({turn:0,p:[{hand}],order:[],table,duel})
assert.deepEqual(choose([4,53]).cards,[53])
assert.deepEqual(choose([4,5,8,9],[0,1]).cards,[4,5])
assert.deepEqual(choose([52,53],[48,49]).cards,[52,53])
assert.equal(choose([4,5],[8]).action,'pass')
assert.equal(choose([4,5],[0],[1,2]).action,'no')
for(const n of [3,4]){
 const g={n,stage:'wait',p:Array.from({length:n},(_,i)=>({name:String(i),score:0})),history:[],pack:0,deck:[]}
 for(let k=0;k<300;k++){
  move(g,0,{action:'deal'})
  let steps=0
  while(g.stage==='play'){
   assert(++steps<100)
   move(g,g.turn,automatic(g))
  }
  assert.equal(g.history[0].delta.reduce((a,b)=>a+b),0)
 }
}
const {DatabaseSync}=require('node:sqlite')
process.env.PORT='0'
process.env.DB=require('fs').mkdtempSync(require('path').join(require('os').tmpdir(),'clock-'))+'/test.sqlite'
const db=new DatabaseSync(process.env.DB)
db.exec('CREATE TABLE rooms(id TEXT PRIMARY KEY,data TEXT)')
const g={stage:'play',turn:0,p:[[0,4],[1,2],[3,5]].map((hand,i)=>({name:String(i),key:'guest'+i,hand,score:0})),n:3,deck:[],order:[],duel:[],events:[],table:[],passed:[],history:[],rev:3,limit:10,deadline:Date.now()-100}
db.prepare('INSERT INTO rooms VALUES(?,?)').run('123456',JSON.stringify(g))
const server=require('./server')
setTimeout(()=>{
 const next=JSON.parse(db.prepare('SELECT data FROM rooms').get().data)
 assert.equal(next.rev,4)
 assert.equal(next.turn,1)
 assert.deepEqual(next.table,[0])
 assert(next.deadline>Date.now())
 server.close();db.close()
 console.log('600 unattended rounds and expired clock after restart OK')
},300)
