const {host,roomOK,fromWeb}=require('../../route')
Page({
 data:{src:'',failed:false},
 onLoad(q){this.setData({src:host+(roomOK(q.room)?'?room='+q.room:'')})},
 fail(){this.setData({failed:true})},
 retry(){this.setData({failed:false})},
 home(){wx.reLaunch({url:'/pages/home/home'})},
 onShareAppMessage(e){return fromWeb(e.webViewUrl)}
})
