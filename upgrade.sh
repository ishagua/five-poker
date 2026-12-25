#!/bin/bash
set -Eeuo pipefail
cd "$(dirname "$0")"
app=/home/wwwroot/poker
db=/var/lib/five-poker/rooms.sqlite
[[ $EUID == 0 && -f $db && -x $app/node && -f $app/social.js && -f /etc/five-poker.env && -f $app/node_modules/nodemailer/package.json ]] || { echo '需要 root 和已安装的 V2.4.0';exit 1; }
systemctl is-active --quiet five-poker
[[ -f $app/settings.js && -f $app/talk.js && -f $app/node_modules/ws/package.json ]] || { echo '仅从已安装语音的 V2.4.0 升级';exit 1; }
files=(server.js game.js index.html)
for f in "${files[@]}"; do test -s "$f";done
"$app/node" test.js
"$app/node" verify-clock.js
"$app/node" verify-talk.js
"$app/node" verify.js
"$app/node" verify-settings.js
backup=$(mktemp -d /root/five-v241-backup.XXXXXXXX)
echo "备份目录 $backup"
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
 systemctl start five-poker
 echo "升级失败，已尝试恢复旧程序。请检查日志。数据库备份目录 $backup"
 exit 1
}
systemctl stop five-poker
trap rollback ERR
cp -a "$db"* "$backup/"
install -m644 "${files[@]}" "$app/"
systemctl start five-poker
curl --noproxy '*' --retry 5 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:31542/ -o "$backup/new.html"
cmp index.html "$backup/new.html"
curl --noproxy '*' -fsS --resolve poker.derk.top:443:127.0.0.1 https://poker.derk.top/api -H 'Content-Type: application/json' -d '{"action":"site"}' | "$app/node" -e "if(typeof JSON.parse(require('fs').readFileSync(0,'utf8')).registration!=='boolean')process.exit(1)"
"$app/node" probe.js
trap - ERR
echo 'V2.4.1 安装完成，请刷新浏览器。'
