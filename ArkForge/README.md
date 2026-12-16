# ARKFORGE · 装配式算力方舱项目敏捷平台（演示版）

装配式算力方舱项目的敏捷开发平台，入口层界面演示。用户主要通过对话推进项目，覆盖需求阶段和技术阶段的 6 个节点：

商机获取 → 需求梳理 → 技术参数确认 → 软硬件需求确认 → OEM 询价 → 成本定价

其中有两处人工确认，另有确认提醒和项目管理页。Mac 和 Windows 通用。

## 在线演示与下载

- **在线演示**：https://townbull.github.io/aidc-agile-demo/ArkForge/ （电脑和手机的浏览器都能打开，不用安装）
- **下载安装包**：https://townbull.github.io/aidc-agile-demo/ArkForge/ARKFORGE-demo.zip （Mac 和 Windows 通用，下载后完整解压）
- **全部演示**：https://townbull.github.io/aidc-agile-demo/

也可以在仓库首页点绿色的 **Code** 按钮 → **Download ZIP**，下载后完整解压，再打开里面的 `ArkForge` 文件夹。

在线演示和下载包由 `.github/workflows/pages.yml` 自动发布：本文件夹的改动推送到 main 后，一两分钟内自动更新。

## 只看演示：双击就能打开

双击 `ARKFORGE演示版.html`，用浏览器打开（Edge、Chrome、Safari 都可以），不用安装任何东西。

演示路线，约 1 分钟：

1. 首页点「试试：澜峰资本 · 乌兰察布二期」，再点「创建商机」
2. 确认卡片出现后，点「提交，开始需求梳理」
3. 第二张确认卡片出现后，点「确认，开始询价」

之后 AI 自动询价、定价，算出保利价并移交市场报价。页面里的数据都是示例，刷新页面会回到初始状态。

## 安装并启动开发版

开发版和演示版内容一样。区别是改了 `source` 里的源码后，页面会自动刷新。

第一次运行会自动下载 Node.js 22 并安装依赖，需要联网，约 2 分钟。这些都放在本文件夹里，不装进系统。完成后浏览器会自动打开 http://localhost:5173 。

| 系统 | 双击 | 第一次被系统拦下时 |
|---|---|---|
| Windows | `Windows-安装并启动开发版.bat` | 提示「Windows 已保护你的电脑」时，点「更多信息」→「仍要运行」 |
| Mac | `Mac-安装并启动开发版.command` | 打开「系统设置」→「隐私与安全性」，点「仍要打开」 |

开发同事可以双击 `Windows-打开命令行.bat` 或 `Mac-打开命令行.command`，打开一个已配好 Node.js 的命令行，位置在 `source` 文件夹，可以直接运行 `npm run dev` 和 `npm run build`。

详细步骤和常见问题见 [使用说明.txt](使用说明.txt)，源码结构见 [source/README.md](source/README.md)。

## 目录

| 路径 | 内容 |
|---|---|
| `ARKFORGE演示版.html` | 打包好的单文件演示版，双击即开 |
| `Windows-*.bat`、`Mac-*.command` | 一键安装并启动开发版，或打开命令行 |
| `tools/` | 上面四个文件调用的安装脚本：下载 Node.js 22.24.0 便携版，并按官方 SHA-256 校验 |
| `source/` | 源码：React 19 · TypeScript · Vite 8 · Tailwind CSS 4 |
| `使用说明.txt` | 给使用者的完整说明 |

支持 Windows（x64、ARM64）和 macOS（Apple 芯片、Intel）。
