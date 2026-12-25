const assert=require('node:assert/strict')
const {fromWeb,host}=require('./wechat/route')
let url,page
global.wx={navigateTo:p=>url=p.url}
global.Page=p=>{page=p;p.setData=d=>Object.assign(p.data,d)}
require('./wechat/pages/home/home')
page.onLoad({room:'123456'})
page.join()
assert.equal(url,'/pages/game/game?room=123456')
const invite=page.onShareAppMessage()
page.input({detail:{value:'123'}})
assert(!page.data.valid)
page.lobby()
assert.equal(url,'/pages/game/game')
require('./wechat/pages/game/game')
page.onLoad({room:'123456'})
assert.equal(page.data.src,host+'?room=123456')
assert.deepEqual(page.onShareAppMessage({webViewUrl:page.data.src}),invite)
for(const s of ['123456&token=x','https://example.org','123456#','000000','',null]){
 page.onLoad({room:s})
 assert.equal(page.data.src,host)
 assert.equal(fromWeb(host+'?room='+s).path,'/pages/home/home')
}
assert.equal(fromWeb('https://example.org/?room=123456').path,'/pages/home/home')
page.fail();assert(page.data.failed);page.retry();assert(!page.data.failed)
console.log('Wechat route, share and retry tests OK')
