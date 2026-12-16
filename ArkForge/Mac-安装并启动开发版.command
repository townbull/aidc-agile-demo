#!/bin/bash
# 双击运行：第一次会自动下载 Node.js 并安装依赖（需要联网，约 2 分钟），然后启动开发版。
DIR="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f "$DIR/tools/mac.sh" ]; then
  echo "请先把压缩包完整解压，再双击这个文件。"
  exit 1
fi
exec /bin/bash "$DIR/tools/mac.sh" dev
