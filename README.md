# 五张牌 V2.4.0 · 房间实时语音
本包从未安装实时语音的 V2.3 至 V2.3.5 升级，服务 five-poker，应用 /home/wwwroot/poker，Nginx 站点 /etc/nginx/sites-available/poker.derk.top。升级期间服务短暂停止，建议等全部房间结束。用 root 执行以下命令。

```bash
cd /root
tar xzf poker-v240.tar.gz
cd poker-v240
bash upgrade.sh
```

脚本运行测试，备份数据库、代码和本站 Nginx 配置至 /root/five-v24-backup.*，在原 /api 位置前新增 /talk WebSocket 转发，检查 nginx -t 后平滑重载，再启游戏并通过本机 HTTPS 和 WSS 握手检查。失败会尝试恢复原程序与 Nginx 配置。保留原站点图标、账号、证书和 SMTP。完整升级包无需额外端口、npm 或外部语音服务。Git 克隆后需先运行 npm ci。若启用了 CDN，请允许 /talk 的 WebSocket 升级并禁用缓存。自定义 Nginx 布局或已安装 ws 时先核对脚本。升级后全员刷新页面。

## 操作
在等待房间或牌桌顶部点「加入房间语音」。默认只听，点「开麦」并允许麦克风后同桌已加入语音的人可以听到你。关麦释放麦克风。点击对方名字可单独静音，再次点击取消。静音全桌只影响自己听到的聊天，不会关闭自己的麦克风，不影响报牌。退出语音结束收发。切到后台会关麦。网络异常自动尝试重连三次，只恢复收听，需手动开麦。推荐使用新版 Chrome 或 Safari 和耳机，微信内置浏览器可能限制麦克风。

退出竞争、打完手牌失去牌面权限时，服务器暂停双向语音，结算后恢复收听，重新讲话需要再次开麦。服务仅转发，不录音、不写入数据库。语音经 WSS 加密到服务器，服务器可接触音频，非端到端加密。加入者可自行录音，牌局中请勿透露隐藏信息。

16 kHz 单声道 PCM，开麦每人上行约 32 KB/s，四人全开麦时服务器音频出站约 384 KB/s（约 1.38 GB/小时，未含协议开销）。适合小规模好友房。服务器负载、网络延迟和真实手机回声效果请上线后验证。

## 本地验证

使用 Node.js 24，执行 `npm ci` 后运行 `node test.js && node verify.js && node verify-settings.js && node verify-talk.js`。用 `PORT=31924 DB=:memory: node server.js` 启动临时房间服务，在另一个终端运行 `python smoke-talk.py`，需要 Python Playwright 和 /usr/bin/chromium。此测试使用模拟麦克风和模拟异常关闭事件。

本版沿用 V2.3.5 的三档积分、明暗牌同分、智能选牌、自动收尾及男女声报牌。语音聊天与报牌分别控制。
