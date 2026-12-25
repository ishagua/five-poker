#!/bin/bash
set -Eeuo pipefail
cd "$(dirname "$0")"
app=/home/wwwroot/poker
db=/var/lib/five-poker/rooms.sqlite
[[ $EUID == 0 && -f $db && -x $app/node && -f $app/social.js && -f /etc/five-poker.env && -f $app/node_modules/nodemailer/package.json ]] || { echo '需要 root 和已安装的 V2.3';exit 1; }
systemctl is-active --quiet five-poker
conf=/etc/nginx/sites-available/poker.derk.top
nginx -t
[[ -f $app/settings.js && ! -e $app/node_modules/ws && ! -e $app/talk.js && -f $conf && ! -L $conf && -f talk.nginx ]] || { echo "请确认 V2.3 路径，勿重复安装";exit 1; }
[[ $(grep -Ec 'location[[:space:]]+=[[:space:]]+/api[[:space:]]*\{' "$conf") == 1 ]] && ! grep -q '/talk' "$conf" || { echo '请核对游戏站点的 /api 和 /talk 配置';exit 1; }
files=(server.js game.js settings.js index.html male.mp3 talk.js package.json package-lock.json)
test -s node_modules/ws/package.json || { echo "请使用完整升级包或先执行 npm ci";exit 1; }
for f in "${files[@]}"; do test -s "$f";done
"$app/node" test.js
"$app/node" verify.js
"$app/node" verify-talk.js
"$app/node" verify-settings.js
backup=$(mktemp -d /root/five-v24-backup.XXXXXXXX)
echo "备份目录 $backup"
cp -a "$conf" "$backup/nginx"
sed -E '/location[[:space:]]+=[[:space:]]+\/api[[:space:]]*\{/e cat talk.nginx' "$conf" > "$backup/next"
grep -q 'location = /talk' "$backup/next"
for f in "${files[@]}";do
 if [[ -f $app/$f ]];then cp -a "$app/$f" "$backup/";fi
done
rollback(){
 trap - ERR
 set +e
 systemctl stop five-poker
 for f in "${files[@]}";do
  if [[ -f $backup/$f ]];then cp -a "$backup/$f" "$app/";fi
 done
 cp -a "$backup/nginx" "$conf"
 nginx -t && systemctl reload nginx
 if [[ -e "$app/talk.js" ]]; then mv "$app/talk.js" "$backup/new-talk.js"; fi
 if [[ -d "$app/node_modules/ws" ]];then mv "$app/node_modules/ws" "$backup/new-ws";fi
 systemctl start five-poker
 echo "升级失败，已尝试恢复旧程序。请检查日志。数据库备份目录 $backup"
 exit 1
}
systemctl stop five-poker
trap rollback ERR
cp -a "$db"* "$backup/"
cp -R node_modules/ws "$app/node_modules/"
chmod -R a+rX "$app/node_modules/ws"
cat "$backup/next" > "$conf"
nginx -t
systemctl reload nginx
install -m644 "${files[@]}" "$app/"
systemctl start five-poker
curl --noproxy '*' --retry 5 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:31542/ -o "$backup/new.html"
cmp index.html "$backup/new.html"
curl --noproxy '*' -fsS --resolve poker.derk.top:443:127.0.0.1 https://poker.derk.top/api -H 'Content-Type: application/json' -d '{"action":"site"}' | "$app/node" -e "if(typeof JSON.parse(require('fs').readFileSync(0,'utf8')).registration!=='boolean')process.exit(1)"
"$app/node" probe.js
trap - ERR
echo 'V2.4.0 安装完成，请刷新浏览器。'
