#!/bin/bash
set -euo pipefail
file=${1:?请指定微信后台下载的校验文件路径}
name=$(basename "$file")
conf=/etc/nginx/sites-available/poker.derk.top
[[ $EUID == 0 && -f $file && -s $file && $name =~ ^[a-zA-Z0-9_-]{6,100}\.txt$ && -f $conf && ! -L $conf ]]
[[ $(grep -Ec 'location[[:space:]]+=[[:space:]]+/api[[:space:]]*\{' "$conf") == 1 ]]
nginx -t
backup=$(mktemp -d /root/five-domain.XXXXXXXX)
cp -a "$conf" "$backup/site"
echo "备份位于 $backup/site"
dir=/var/lib/five-wechat
install -d -m755 "$dir"
if [[ -e $dir/$name ]];then cmp "$file" "$dir/$name";else install -m644 "$file" "$dir/$name";fi
rollback(){ trap - ERR; cp -a "$backup/site" "$conf"; nginx -t && systemctl reload nginx; exit 1; }
trap rollback ERR
if ! grep -Fq "location = /$name {" "$conf";then
 sed -E "/location[[:space:]]+=[[:space:]]+\\/api[[:space:]]*\\{/i\\ location = /$name { root $dir; default_type text/plain; }" "$backup/site" > "$conf"
fi
nginx -t
systemctl reload nginx
curl -fsS --retry 3 --resolve poker.derk.top:443:127.0.0.1 "https://poker.derk.top/$name" > "$backup/check"
cmp "$file" "$backup/check"
trap - ERR
echo '本机 HTTPS 校验通过，请返回微信后台验证。'
