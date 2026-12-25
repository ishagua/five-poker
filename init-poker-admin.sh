#!/bin/bash
set +x
set -euo pipefail
node=/home/wwwroot/poker/node
db=/var/lib/five-poker/rooms.sqlite
envfile=/etc/five-poker.env
grant="$(cd "$(dirname "$0")" && pwd)/admin.sh"
[[ $EUID == 0 && -x $node && -f $db && -f $envfile && -f $grant ]] || { echo '请以 root 运行，并检查 V2.2 的安装路径、配置文件及 admin.sh';exit 1; }
if grep -Eq '^ADMIN_UID=[1-9]' "$envfile"; then echo '已配置管理员，停止';exit 1;fi
read -rp '本地登录名（2–10 位小写字母、数字、下划线）：' name
[[ $name =~ ^[a-z0-9_]{2,10}$ ]] || { echo '登录名格式错误';exit 1; }
read -rsp '输入独立强密码（12–128 位）：' pass; echo
read -rsp '再次输入密码：' again;echo
[[ $pass == "$again" ]] || { echo '密码不一致';exit 1; }
unset again
id=$(printf '%s' "$pass" | "$node" -e '
const crypto=require("node:crypto"),fs=require("node:fs")
const [file,name]=process.argv.slice(1)
const password=fs.readFileSync(0,"utf8")
if(password.length<12||password.length>128)throw Error("密码长度不符合要求")
const salt=crypto.randomBytes(32).toString("hex")
const pw=crypto.scryptSync(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
const db=new (require("node:sqlite").DatabaseSync)(file)
db.exec("PRAGMA busy_timeout=5000;BEGIN IMMEDIATE")
try{
 if(db.prepare("SELECT 1 FROM accounts LIMIT 1").get()||db.prepare("SELECT 1 FROM people LIMIT 1").get())throw Error("已有账号或玩家资料，未修改")
 const id=db.prepare("INSERT INTO accounts(username,salt,pw) VALUES(?,?,?)").run(name,salt,pw).lastInsertRowid
 db.prepare("INSERT INTO people(id,nick) VALUES(?,?)").run(id,name)
 db.exec("COMMIT")
 console.log(id)
}catch(e){db.exec("ROLLBACK");throw e}finally{db.close()}
' "$db" "$name")
unset pass
echo "账号已创建，玩家 ID 为 $id。若授权中断，执行 bash $grant $id"
bash "$grant" "$id"
