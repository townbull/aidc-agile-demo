# AIDC 敏捷体系演示系统

按产品线演示 AIDC 敏捷体系的入口界面：用户主要通过对话推进项目，AI 走完需求和技术阶段的 6 个节点，人只在两处确认。每个演示都可以在线打开，也可以下载到 Mac 或 Windows 上运行。

**演示首页**：https://townbull.github.io/aidc-agile-demo/

| 演示 | 产品线 | 在线演示 | 安装包（Mac / Windows 通用） |
|---|---|---|---|
| [ArkForge](ArkForge/) | 装配式算力方舱 · 项目敏捷平台 | [打开](https://townbull.github.io/aidc-agile-demo/ArkForge/) | [ARKFORGE-demo.zip](https://townbull.github.io/aidc-agile-demo/ArkForge/ARKFORGE-demo.zip) |
| [SmartControl](SmartControl/) | 高效机房群控 · 项目敏捷平台 | [打开](https://townbull.github.io/aidc-agile-demo/SmartControl/) | [SMARTCONTROL-demo.zip](https://townbull.github.io/aidc-agile-demo/SmartControl/SMARTCONTROL-demo.zip) |

页面里的数据都是示例，客户和项目都是虚构的，刷新页面会回到初始状态。每个演示的演示路线和业务依据，见它文件夹里的 `README.md`。

这些演示原来放在 [townbull/aidc-agile](https://github.com/townbull/aidc-agile) 的 `demo/` 文件夹，现在整体搬到了这里。旧的在线地址 `townbull.github.io/aidc-agile/…` 会自动跳到新地址。

## 三种用法

所有演示的用法都一样。

| 用法 | 适合 | 要装什么 |
|---|---|---|
| 在线打开 | 给客户、同事演示 | 不用装，有浏览器就行 |
| 双击演示版 | 没有网络，或者想把演示发给别人 | 不用装 |
| 启动开发版 | 改源码、调界面 | 第一次自动下载 Node.js，只放在演示文件夹里 |

### 一、在线打开

点上表里的「打开」。电脑和手机的浏览器都能用，国内网络不用代理也能打开。

### 二、双击演示版：不用安装

1. 下载安装包，**完整解压**：Windows 右键压缩包 →「全部解压缩」；Mac 双击压缩包。
2. 双击文件夹里的 `ARKFORGE演示版.html` 或 `SMARTCONTROL演示版.html`，用浏览器打开（Edge、Chrome、Safari 都可以）。

这一个 HTML 文件就是完整的演示，只把它发给别人，对方双击也能看。断网也能用，只是字体换成系统自带的。

也可以在本仓库首页点绿色的 **Code** 按钮 → **Download ZIP**，一次下载全部演示，解压后打开对应的文件夹，用法相同。国内打开 github.com 可能要开代理。

### 三、安装并启动开发版

开发版和演示版内容一样，区别是改了 `source` 里的源码后，页面会自动刷新。每个演示文件夹里都有同样的四个启动文件：

| 系统 | 安装并启动开发版 | 打开命令行（给开发同事） | 第一次被系统拦下时 |
|---|---|---|---|
| Windows | `Windows-安装并启动开发版.bat` | `Windows-打开命令行.bat` | 提示「Windows 已保护你的电脑」时，点「更多信息」→「仍要运行」 |
| Mac | `Mac-安装并启动开发版.command` | `Mac-打开命令行.command` | 打开「系统设置」→「隐私与安全性」，点「仍要打开」 |

1. 先完整解压安装包，再双击「安装并启动开发版」。
2. 第一次运行会下载 Node.js 22.24.0 便携版（按官方 SHA-256 校验）并安装依赖，需要联网，约 2 分钟。这些都放在演示文件夹里，不装进系统，也不改系统设置。之后再启动只要几秒，不用联网。
3. 完成后浏览器会自动打开 http://localhost:5173 。两个开发版同时运行时，后启动的那个会自动改用 5174 端口，浏览器同样会自动打开。
4. 用完关掉黑色窗口（Mac 上是「终端」窗口）。不需要了就删掉整个文件夹，系统里不会留下东西。

「打开命令行」会打开一个配好 Node.js 的命令行，位置在 `source` 文件夹，可以直接运行：

| 命令 | 作用 |
|---|---|
| `npm run dev` | 启动开发版 |
| `npm run build` | 重新打包，生成 `source/dist/index.html`，就是双击即开的演示版 |

自己装了 Node.js（`^20.19` 或 `>=22.12`）的话，也可以直接运行：

```bash
cd ArkForge/source      # 或 SmartControl/source
npm install             # 国内网络慢可以先执行：npm config set registry https://registry.npmmirror.com
npm run dev
```

支持 Windows（x64、ARM64）和 macOS（Apple 芯片、Intel）。

## 常见问题

- **双击启动文件后报错，或者找不到文件**：先完整解压整个压缩包。在压缩包里直接双击的话，启动文件找不到旁边的 `tools` 和 `source`。
- **下载或安装中途失败**：检查网络后，再双击一次重试。
- **Mac 提示没有权限**：打开「终端」，输入 `bash` 和一个空格，把 `.command` 文件拖进终端窗口，按回车。
- **Mac 开了 iCloud「桌面与文稿」同步**：建议把文件夹放在「下载」里，免得把约 200 MB 的运行环境同步到 iCloud。

更详细的步骤见每个演示文件夹里的 `使用说明.txt`。

## 仓库结构

| 路径 | 内容 |
|---|---|
| `ArkForge/`、`SmartControl/` | 每个演示一个文件夹，结构相同：单文件演示版 `*演示版.html`、四个启动文件、`tools/` 安装脚本、`source/` 源码、`README.md`、`使用说明.txt` |
| `.github/pages/` | 网站的演示首页 `index.html` 和 `404.html` |
| `.github/workflows/pages.yml` | 发布流程：把各演示的网页和安装包发布到 GitHub Pages |

源码的技术栈是 React 19 · TypeScript · Vite 8 · Tailwind CSS 4。`npm run build` 用 vite-plugin-singlefile 把脚本和样式都内联进一个 HTML。

## 更新与发布

改动推送到 `main` 后，`pages.yml` 自动更新网站，一两分钟生效。只改了根目录的这份 README.md 时不运行。

- 每个演示的 `*演示版.html` 发布为 `/<文件夹>/`，就是在线演示。
- 整个演示文件夹打包成 `/<文件夹>/<名称>-demo.zip`，就是安装包。包里不放 `.gitattributes` 和 `.gitignore`，Mac 脚本保留运行权限。
- 网站由 `gh-pages` 分支发布，每次整个覆盖，不要手动改这个分支。

更新一个演示：重新打包出 `*演示版.html`，连同 `source/` 一起替换到演示文件夹里，提交并推送。

新增一个演示：

1. 照 `ArkForge/` 的结构建一个文件夹，`.gitattributes` 也照抄：它让 Windows 脚本保留 CRLF 换行，Mac 脚本固定用 LF。
2. 在 `pages.yml` 的「准备网站文件」里加一行 `publish`。
3. 在 `.github/pages/index.html` 里加上它的卡片。
