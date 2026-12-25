#!/bin/bash
set -euo pipefail
[[ $EUID == 0 && -f /etc/five-poker.env && ${1:-} =~ ^[0-9]+$ ]] || { echo '请用 root 执行 bash admin.sh 玩家数字ID，0 取消授权';exit 1; }
if [[ $1 != 0 ]];then
 /home/wwwroot/poker/node - "$1" <<'JS'
const db=new (require('node:sqlite').DatabaseSync)('/var/lib/five-poker/rooms.sqlite',{readOnly:true})
const p=db.prepare('SELECT id,nick,username FROM people JOIN accounts ON people.id=accounts.uid WHERE id=? AND blocked=0').get(Number(process.argv[2]))
if(!p)throw Error('未找到可授权的账号')
console.log('目标账号',p)
JS
fi
read -rp '确认授权设置？输入 yes 继续 ' answer
[[ $answer == yes ]]
sed -i '/^ADMIN_UID=/d' /etc/five-poker.env
printf '\nADMIN_UID=%s\n' "$1" >>/etc/five-poker.env
systemctl restart five-poker
