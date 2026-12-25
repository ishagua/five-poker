const WS=require('ws')
const s=new WS('wss://poker.derk.top/talk',{
 origin:'https://poker.derk.top',lookup:(_,o,cb)=>o.all?cb(null,[{address:'127.0.0.1',family:4}]):cb(null,'127.0.0.1',4),handshakeTimeout:5000})
s.once('open',()=>{console.log('WSS 接口握手成功');s.terminate()})
s.once('error',e=>{console.error(e.message);process.exitCode=1})
