from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 ps=[]
 url='http://localhost:31924/'
 for i in range(4):
  p=b.new_page(viewport=dict(width=390,height=844))
  p.on('pageerror',lambda e:print('error',e))
  p.set_default_timeout(6000)
  p.goto(url)
  p.fill('#nick','玩家'+str(i))
  p.click('.primary')
  p.wait_for_selector('.big')
  url=p.url
  p.click('#talkBar button')
  p.wait_for_function('call?.connected')
  ps.append(p)
 a,c,d,e=ps
 for p in ps:
  p.wait_for_function('call.peers.length===4')
  p.click('button:text-is("开麦")')
  p.wait_for_function('call.stream!==null')
 for p in ps:
  p.wait_for_function('Object.keys(call.times).length===3')
 print('four way audio OK')
 c.click('text=静音全桌')
 v=c.evaluate('call.received')
 c.wait_for_timeout(400)
 assert v==c.evaluate('call.received')
 c.click('text=恢复收听')
 a.click('text=关麦')
 a.wait_for_function('!call.stream')
 a.click('text=掷骰开局')
 a.wait_for_selector('.hand')
 d.click('text=退出语音')
 a.wait_for_function('call.peers.length===3')
 print('controls OK')
 e.evaluate("call.ws.onclose({code:1006});call.ws.onclose=null;call.ws.close()")
 e.wait_for_function("call?.connected && !call.stream && call.tries===0")
 e.click('button:text-is("开麦")')
 e.wait_for_function('!!call.stream')
 print('reconnected listen-only and manual mic OK')
