const host='https://poker.derk.top/'
const roomOK=r=>typeof r==='string'&&/^[1-9][0-9]{5}$/.test(r)
function share(r){
 return roomOK(r)?{title:'五张牌 · 邀你加入房间 '+r,path:'/pages/home/home?room='+r}:
 {title:'五张牌 · 来玩一局',path:'/pages/home/home'}
}
function fromWeb(url){
 const prefix=host+'?room='
 return share(typeof url==='string'&&url.startsWith(prefix)?url.slice(prefix.length):'')
}
module.exports={host,roomOK,share,fromWeb}
