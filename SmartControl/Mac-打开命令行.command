#!/bin/bash
# 双击运行：打开一个配好 Node.js 的命令行，位置在 source。
DIR="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f "$DIR/tools/mac.sh" ]; then
  echo "请先把压缩包完整解压，再双击这个文件。"
  exit 1
fi
exec /bin/bash "$DIR/tools/mac.sh" shell
