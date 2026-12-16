#!/bin/bash
# SMARTCONTROL 演示系统 · Mac 安装与启动脚本
# 由「Mac-安装并启动开发版.command」「Mac-打开命令行.command」调用：
#   dev    第一次会下载 Node.js 并安装依赖，然后启动开发版
#   shell  打开一个配好 Node.js 的命令行，位置在 source
set -euo pipefail

MODE="${1:-dev}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NODE_VERSION="v22.24.0"
NODE_DIR="$ROOT/runtime/node"

say()  { printf '\n\033[36m== %s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m出错了：%s\033[0m\n' "$1"; exit 1; }

[ -f "$ROOT/source/package.json" ] || fail "没找到 source 文件夹。请先把压缩包完整解压，再双击运行。"

case "$(uname -m)" in
  arm64)  ARCH="arm64"; SHA256="3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b" ;;
  x86_64) ARCH="x64";   SHA256="c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741" ;;
  *) fail "不支持这台电脑的处理器：$(uname -m)" ;;
esac

if [ ! -x "$NODE_DIR/bin/node" ]; then
  say "第一次运行：下载 Node.js 22（约 50 MB，只放在本文件夹里，不装进系统）"
  FILE="node-$NODE_VERSION-darwin-$ARCH.tar.gz"
  TMP="$ROOT/runtime/.download"
  rm -rf "$TMP"
  mkdir -p "$TMP"
  ok=""
  for URL in "https://registry.npmmirror.com/-/binary/node/$NODE_VERSION/$FILE" "https://nodejs.org/dist/$NODE_VERSION/$FILE"; do
    if curl -fL --retry 2 --connect-timeout 15 -# -o "$TMP/$FILE" "$URL"; then ok=1; break; fi
    echo "从 $URL 下载失败，换一个地址重试……"
  done
  [ -n "$ok" ] || fail "Node.js 下载失败，请检查网络后再试一次。"
  [ "$(shasum -a 256 "$TMP/$FILE" | awk '{print $1}')" = "$SHA256" ] || fail "Node.js 安装包校验不通过，请再试一次。"
  tar -xzf "$TMP/$FILE" -C "$TMP"
  rm -rf "$NODE_DIR"
  mv "$TMP/node-$NODE_VERSION-darwin-$ARCH" "$NODE_DIR"
  rm -rf "$TMP"
  echo "Node.js $("$NODE_DIR/bin/node" -v) 已就绪"
fi

export PATH="$NODE_DIR/bin:$PATH"
cd "$ROOT/source"

if [ ! -f node_modules/vite/package.json ]; then
  say "安装依赖（约 1 分钟）"
  npm install --no-audit --no-fund || fail "依赖安装失败，请检查网络后再试一次。"
fi

if [ "$MODE" = "shell" ]; then
  say "已进入源码文件夹 source，Node.js $(node -v) 已就绪"
  echo "常用命令："
  echo "  npm run dev      启动开发版，浏览器自动打开"
  echo "  npm run build    重新打包，生成 source/dist/index.html"
  echo
  exec "${SHELL:-/bin/zsh}" -i
fi

say "启动开发版：几秒后浏览器会自动打开 http://localhost:5173"
echo "用完直接关掉这个终端窗口即可。"
echo
exec npm run dev
