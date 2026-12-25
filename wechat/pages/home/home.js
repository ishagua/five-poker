const {share,roomOK}=require('../../route')
Page({
 data:{room:'',valid:false},
 onLoad(q){
  if(roomOK(q.room))this.setData({room:q.room,valid:true})
 },
 input(e){
  const room=e.detail.value
  this.setData({room,valid:roomOK(room)})
 },
 lobby(){wx.navigateTo({url:'/pages/game/game'})},
 join(){
  if(this.data.valid)wx.navigateTo({url:'/pages/game/game?room='+this.data.room})
 },
 onShareAppMessage(){return share(this.data.room)}
})
