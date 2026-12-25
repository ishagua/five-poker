#!/bin/bash
set -Eeuo pipefail
cd "$(dirname "$0")"
domain=poker.derk.top
app=/home/wwwroot/poker
ssl=/etc/nginx/ssl/poker.derk.top
acme=/root/.acme.sh/acme.sh
src=/root/.acme.sh/poker.derk.top_ecc
conf=/etc/nginx/sites-available/$domain
link=/etc/nginx/sites-enabled/$domain
unit=/etc/systemd/system/five-poker.service
die(){ echo "$*" >&2; exit 1; }
[[ $EUID == 0 ]] || die '请用 root 运行'
for cmd in node nginx systemctl openssl curl ss; do command -v "$cmd" || die "缺少 $cmd"; done
systemctl is-active --quiet nginx
nginx -t
for f in "$conf" "$link" "$unit" /opt/five-poker; do
 [[ ! -e $f && ! -L $f ]] || die "已有 $f，停止以免覆盖"
done
[[ ! -L $app && ! -L $ssl ]] || die '目标目录为符号链接，请检查'
if [[ -e $app ]]; then
 [[ -d $app && -z $(ls -A "$app") ]] || die "$app 已有文件，未覆盖"
fi
[[ ! -e $ssl || -f $ssl/.five-managed ]] || die "已有 $ssl，请检查"
[[ -z $(ss -lntH 'sport = :31542') ]] || die '31542 已占用'
[[ -x $acme && -s $src/fullchain.cer && -s $src/$domain.key ]] || die '请检查 acme.sh 和 ECC 证书路径'
openssl x509 -in "$src/fullchain.cer" -checkend 0 -noout
openssl x509 -in "$src/fullchain.cer" -checkhost "$domain" -noout | grep 'does match'
cmp <(openssl x509 -in "$src/fullchain.cer" -pubkey -noout) <(openssl pkey -in "$src/$domain.key" -pubout)
node -e "require('node:sqlite');if(process.versions.node.split('.')[0] !== '24') process.exit(1)"
node test.js
tmp=$(mktemp -d)
trap 'rm -f "$tmp/nginx" "$tmp/page"; rmdir "$tmp"' EXIT
nginx -T > "$tmp/nginx"
grep -Fq '/etc/nginx/sites-enabled/*' "$tmp/nginx" || die '未发现 sites-enabled 引用'
if grep -Eq 'server_name[^;]*poker\.derk\.top' "$tmp/nginx"; then die '已配置同名站点';fi
install -d -m700 "$ssl"
touch "$ssl/.five-managed"
touch "$ssl/key.pem"
chmod 600 "$ssl/key.pem"
"$acme" --install-cert -d "$domain" --ecc --key-file "$ssl/key.pem" --fullchain-file "$ssl/fullchain.pem" --reloadcmd "$(command -v nginx) -t && $(command -v systemctl) reload nginx"
chmod 600 "$ssl/key.pem"
[[ -s $ssl/fullchain.pem && -s $ssl/key.pem ]] || die '证书安装失败'
mkdir -p "$app"
rollback(){
 trap - ERR
 set +e
 echo '部署失败，撤回本次新增的站点和服务，保留证书及数据库。'
 if [[ $(readlink "$link") == "$conf" ]]; then
  unlink "$link"
  nginx -t && systemctl reload nginx
 fi
 systemctl disable --now five-poker
 rm -f "$conf" "$unit" "$app"/{index.html,server.js,game.js,node}
 systemctl daemon-reload
 exit 1
}
trap rollback ERR
install -m755 "$(command -v node)" "$app/node"
install -m644 index.html game.js server.js "$app/"
cat > "$unit" <<'UNIT'
[Unit]
Description=Five Cards
After=network.target
[Service]
DynamicUser=yes
StateDirectory=five-poker
MemoryMax=384M
UMask=0077
Environment=DB=/var/lib/five-poker/rooms.sqlite
WorkingDirectory=/home/wwwroot/poker
ExecStart=/home/wwwroot/poker/node /home/wwwroot/poker/server.js
Restart=on-failure
RestartSec=3
NoNewPrivileges=yes
PrivateTmp=yes
ProtectHome=read-only
ProtectSystem=strict
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now five-poker
curl --noproxy '*' --retry 5 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:31542/ -o "$tmp/page"
cmp index.html "$tmp/page"
cat > "$conf" <<'NG'
server {
 listen 80;
 listen [::]:80;
 server_name poker.derk.top;
 root /home/wwwroot/poker;
 location ^~ /.well-known/acme-challenge/ { try_files $uri =404; }
 location / { return 301 https://poker.derk.top$request_uri; }
}
server {
 listen 443 ssl;
 listen [::]:443 ssl;
 server_name poker.derk.top;
 root /home/wwwroot/poker;
 ssl_certificate /etc/nginx/ssl/poker.derk.top/fullchain.pem;
 ssl_certificate_key /etc/nginx/ssl/poker.derk.top/key.pem;
 client_max_body_size 8k;
 location = / { proxy_pass http://127.0.0.1:31542; }
 location = /api { proxy_pass http://127.0.0.1:31542; }
 location / { return 404; }
}
NG
ln -s "$conf" "$link"
nginx -t
systemctl reload nginx
sleep 1
curl --noproxy '*' --resolve "$domain:443:127.0.0.1" -fsS "https://$domain/" -o "$tmp/page"
cmp index.html "$tmp/page"
trap - ERR
echo "本机 HTTPS 检查通过 https://$domain/"
