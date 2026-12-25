# 五张牌 V2.2 · poker.derk.top
适配旧 acme.sh 版和 V2.1。请在无人对局时以 root 上传到 /root，执行以下命令。
  
```bash
cd /root
tar xzf poker-v22.tar.gz
cd poker-v22
bash upgrade.sh
nano /etc/five-poker.env
```

按邮件服务商提供的参数填写 SMTP_HOST、SMTP_PORT（465 隐式 TLS 或 587 STARTTLS）、SMTP_USER、SMTP_PASS（建议专用授权码）、SMTP_FROM（获准发信的地址）。保留 ADMIN_UID=0。配置文件仅 root 可读，不要把密码、验证码或此文件发给他人。保存后执行 `systemctl restart five-poker`。若未配置 SMTP，新注册不可用，游客和旧账号仍可用。使用反向代理/CDN 时应确保 Nginx 的 remote_addr 已正确配置为可信来源的客户端 IP，验证码请求按 IP 和邮箱限流。

刷新浏览器，使用邮箱注册或原账号登录，打开「我的」查看数字 ID。执行 `cd /root/poker-v22 && bash admin.sh 你的数字ID`，检查服务器显示的登录账号是否为自己，确认后输入 yes。仅此账号可管理用户和房间。「我的 → 管理后台」可查玩家、停用账号并注销会话、解散未结束房间、查看最近操作。停用账号不会自动结束其牌局。用 `bash admin.sh 0` 取消授权。不要将管理员权限授予未核实身份的账号。

房主创建房间后打开「好友」邀请已互相确认的好友。好友页重新打开即可刷新，邀请通知约每 12 秒检查一次，45 秒内有活动视为在线。头像在浏览器裁切为 80×80 JPEG。新昵称下次入座生效。快捷聊天仅显示近期消息，无聊天记录。手机需先触摸页面才能播放语音，可在声音设置中独立关闭。

榜单按北京时间自然日和周一开始的自然周统计，已注册账号的正分局记胜，负分局记负，零分不计。多人反挑按发起者记单挑、响应者记反挑。旧版缺少时间和身份，旧积分仅进入总榜和综合统计。游客不计入账号战绩，榜单不防好友互刷，仅供娱乐。

备份位于脚本输出的 /root/poker-backup.*，部署失败自动尝试回退代码和配置，数据库仅新增表，不自动覆盖。可用 systemctl status five-poker 和 journalctl -u five-poker -n 50 检查。脚本不会重新申请证书。暂不支持短信、忘记密码或旧账号绑定邮箱。
