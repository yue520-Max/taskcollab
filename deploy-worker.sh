#!/bin/bash
# 一键部署后端 Worker 到 Cloudflare（在项目根目录运行）
set -e
cd "$(dirname "$0")"

echo "===== 1/4 创建 KV 命名空间（持久化数据） ====="
KV_OUT=$(wrangler kv namespace create taskcollab-db 2>&1)
echo "$KV_OUT"
KV_ID=$(echo "$KV_OUT" | grep -oE 'id = "[a-f0-9]+"' | head -1 | sed 's/id = "//;s/"//')
if [ -z "$KV_ID" ]; then
  echo "没能自动读到 KV ID，请把上面输出里的 id = \"...\" 手动填到 wrangler.toml"
  exit 1
fi
echo "KV_ID=$KV_ID"

echo "===== 2/4 把 KV ID 写入 wrangler.toml ====="
sed -i "s/REPLACE_WITH_KV_NAMESPACE_ID/$KV_ID/" wrangler.toml
grep -A2 kv_namespaces wrangler.toml

echo "===== 3/4 部署 Worker ====="
wrangler deploy

echo "===== 4/4 完成 ====="
echo "上面会打印一个 https://taskcollab-api.<你的子域>.workers.dev 地址，那就是线上后端 API 地址。"
