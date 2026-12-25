#!/bin/bash
set -Eeuo pipefail
cd "$(dirname "$0")"
app=/home/wwwroot/poker
conf=/etc/nginx/sites-available/poker.derk.top
db=/var/lib/five-poker/rooms.sqlite
[[ $EUID == 0 && -f $db && -f $conf && -x $app/node && ! -e $app/accounts.js ]] || { echo '仅适用于原 acme 版首次升级，请核对路径及版本';exit 1; }
systemctl is-active --quiet five-poker
nginx -t
grep -Fq 'location = /api { proxy_pass http://127.0.0.1:31542; }' "$conf" || { echo 'API 配置有变，请先核对';exit 1; }
for f in accounts.js game.js server.js index.html turn.mp3 music.mp3;do test -s "$f";done
"$app/node" test.js
"$app/node" --check accounts.js
"$app/node" --check server.js
backup=$(mktemp -d /root/poker-backup.XXXXXXXX)
echo "备份目录 $backup"
cp -a "$app"/{server.js,index.html,game.js} "$backup/"
cp -a "$conf" "$backup/nginx"
rollback(){
 trap - ERR
 set +e
 cp -a "$backup"/{server.js,index.html,game.js} "$app/"
 cp -a "$backup/nginx" "$conf"
 if [[ -f "$backup/saved" ]]; then mv "$app/accounts.js" "$backup/failed-accounts.js"; fi
 nginx -t && systemctl reload nginx
 systemctl restart five-poker
 echo "升级失败，已尝试恢复旧代码和配置，请检查服务。备份 $backup"
 exit 1
}
systemctl stop five-poker
trap rollback ERR
cp -a "$db"* "$backup/"
install -m644 accounts.js game.js server.js index.html turn.mp3 music.mp3 "$app/"
touch "$backup/saved"
sed -i 's|location = /api { proxy_pass|location = /api { proxy_set_header X-Real-IP $remote_addr; proxy_pass|' "$conf"
nginx -t
systemctl reload nginx
systemctl start five-poker
sleep 2
curl --noproxy '*' -fsS --resolve poker.derk.top:443:127.0.0.1 https://poker.derk.top/ -o "$backup/new.html"
cmp "$backup/new.html" index.html
curl --noproxy '*' -fsS --resolve poker.derk.top:443:127.0.0.1 https://poker.derk.top/api -H 'Content-Type: application/json' -d '{"action":"profile"}' | grep -Fx '{}'
trap - ERR
echo '升级完成，请刷新游戏页面。'
