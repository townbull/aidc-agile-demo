# ARKFORGE · 装配式算力方舱项目敏捷平台（演示版源码）

入口层界面原型，覆盖需求阶段和技术阶段：

- **6 个节点**：商机获取 → 需求梳理 → 技术参数确认 → 软硬件需求确认 → OEM 询价 → 成本定价
- **两处人工确认**：补充商机信息、确认软硬件需求
- **项目管理页**与**确认提醒**

## 运行

需要 Node.js `^20.19` 或 `>=22.12`，推荐 22 LTS。

```bash
npm install          # 国内网络慢可先执行：npm config set registry https://registry.npmmirror.com
npm run dev          # 开发服务器 http://localhost:5173，改代码后页面自动刷新
npm run build        # 生成 dist/index.html：脚本和样式全部内联的单个文件，可直接双击打开
npm run preview      # 本地预览打包结果
```

## 技术栈

- **框架与构建**：React 19 · TypeScript · Vite 8
- **样式**：Tailwind CSS 4
- **路由**：react-router 8，用 HashRouter
- **图标**：lucide-react

用 HashRouter 后，地址形如 `index.html#/projects`。所以打包出的单个 HTML 不需要服务器也能切换页面，部署到服务器上同样可用。

## 目录

| 路径 | 内容 |
|---|---|
| `main.tsx` | 入口与路由：`/` 首页、`/projects` 项目管理、`/p/:id` 项目工作台 |
| `app.css` | 设计令牌（颜色、字体、圆角、阴影）与动效 |
| `model/data.ts` | 全部演示数据：节点定义、人员、项目、缺漏项、拍板项、设备 / 点表 / 功能需求、选型、柜体、询价报价、成本参数 |
| `model/calc.ts` | 金额计算：已有清单、询价清单、成本构成、保利价，所有页面的金额都从这里来 |
| `model/store.tsx` | 对话引擎（操作队列逐条推进）、人工确认、提醒弹窗 |
| `model/rows.ts` | 项目管理页用的项目摘要 |
| `model/time.ts` | 演示时钟与 T+N 截止时间计算 |
| `screens/` | 三个页面：首页、项目管理、项目工作台 |
| `components/` | 对话消息与确认卡片、各节点产出视图、项目详情面板、等轴测方舱图 |

## 常见修改

- **演示数据**：改 `model/data.ts`，金额会自动重算。
- **演示里的「现在」**：改 `model/store.tsx` 中 `init()` 的 `now`，默认是 2026-12-14 10:00。
- **保利毛利率、管理费率**：改 `model/data.ts` 的 `COST`。

## 接入真实后台

`model/store.tsx` 顶部的注释写明了界面与后台的对接点，接入后界面组件不用改。

**后台事件驱动界面的操作队列**：

| 后台事件 | 队列操作 |
|---|---|
| 节点开始、步骤进展 | `node` / `work` |
| 产出更新、节点完成 | `out` / `done` |
| 需要人工确认 | `gate` |
| 等待供应商回复 | `jump` / `rfq` |

**界面回传给后台**：人工确认的结果，即 `submit` / `reject`。
