# SMARTCONTROL · 高效机房群控项目敏捷平台（演示版源码）

入口层界面原型，覆盖需求阶段和技术阶段：

- **6 个节点**：商机获取 → 需求梳理 → 技术参数确认 → 软硬件需求确认 → OEM 询价 → 成本定价
- **两处人工确认**：补充商机信息（控制器品牌、点位冗余、安装界面），确认软硬件需求（变频器品牌与柜位、远程运维）
- **群控柜选型计算**：按《群控柜选型逻辑》和「非标选型软件用相关资料」实现，见 `model/calc.ts`
- **项目管理页**与**确认提醒**
- **产品本体**（`#/ontology`，旧地址 `#/kg` 自动跳转）：按对象、属性、链接、动作组织智控产品数据（HICS 产品与清单模板、选型规则、报价区间等），界面仿图数据库：节点可拖动，双击展开或收起下层节点，点击看属性、链接和出处；「匹配柜体尺寸」动作可按 HICS 规则试算
- **本体结构编辑器**（`#/ontology/schema`，可带 `?type=`、`?link=`、`?action=` 直接打开某项）：查看、检索、编辑本体结构（对象类型、属性、链接类型、动作类型、约束、索引），对照现有数据自动检查冲突、约束违反和业务逻辑问题，列出改动并按版本发布（点「发布到 GitHub」直接提交到 aidc-agile 仓库，由仓库的 GitHub Actions 严格应用并以发布说明为提交说明提交；也可以下载发布包）。另有：保存点（「保存」Ctrl+S，「保存与回退」回退到任一保存点，回退、导入、放弃、断开前自动保存）；本体仓库连接管理（多个连接、按连接存令牌、逐项测试、读分支、切换、清除令牌）；「文件」菜单导出、导入画布（zip：完整结构、改动、保存点、检查结果、要素表格和报告），生成 PDF、Word、网页、Markdown 报告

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
- **图谱布局**：d3-force
- **压缩包**：fflate（画布导出导入、Word 文件打包、PDF 内容压缩）

用 HashRouter 后，地址形如 `index.html#/projects`。所以打包出的单个 HTML 不需要服务器也能切换页面，部署到服务器上同样可用。

## 目录

| 路径 | 内容 |
|---|---|
| `main.tsx` | 入口与路由：`/` 首页、`/projects` 项目管理、`/p/:id` 项目工作台、`/ontology` 产品本体（`/kg` 转到这里）、`/ontology/schema` 本体结构编辑器 |
| `app.css` | 设计令牌（颜色、字体、圆角、阴影）与动效 |
| `model/data.ts` | 演示数据：节点、人员、项目、机房设备参数（`PLANTS`）、产品目录与示例价格、柜体尺寸与容纳规则、标柜点位上限、询价供应商、成本参数 |
| `model/calc.ts` | 选型计算：点表 → 分柜点位（含冗余）→ 控制器最低价组合 → 变频器与断路器 → 分柜与柜宽 → 标柜 / 非标 → 询价比价 → 成本与保利价。所有页面的点数、清单和金额都从这里来 |
| `model/gates.ts` | 两处人工确认的选项；每个选项对成本、柜位的影响按项目现算 |
| `model/store.tsx` | 对话引擎（操作队列逐条推进）、人工确认、提醒弹窗 |
| `model/rows.ts` | 项目管理页用的项目摘要 |
| `model/time.ts` | 演示时钟与 T+N 截止时间计算 |
| `model/ontology-data.json` | 产品本体数据，由 aidc-agile 仓库的 `data/scripts/export_demo_ontology.py` 导出，不要手改 |
| `model/schema-data.json` | 本体结构的公开投影、版本记录、数据里未声明的字段，同样由 `export_demo_ontology.py` 导出，不要手改 |
| `model/schema.ts` | 结构规则：规范化与哈希（自带 SHA-256）、公开投影、差异（变更操作）、严格应用、版本号、结构检查、变更说明。与 aidc-agile 的 `data/scripts/schema_lib.py` 是同一套规则，改动要两边一起改 |
| `model/schemaCheck.ts` | 自动检查：结构建议、约束与现有数据、属性类型和单位、链接基数、改动的影响、业务规则（报价区间、匹配规则遮蔽等），以及一键修正 |
| `model/schemaEdit.ts`、`model/schemaData.ts`、`model/github.ts` | 编辑操作（含删除时的连带处理、撤销单条改动）；编辑器的数据来源；GitHub 接口（读结构和数据、提交发布包、查提交） |
| `model/release.ts` | 发布的 git 提交说明（与 aidc-agile 的 `schema_release.py` 逐字一致） |
| `model/workspace.ts` | 浏览器里存的东西：仓库连接（多个，令牌按连接分开存，旧版的单个连接自动迁移）、保存点 |
| `model/canvasZip.ts` | 画布导出、导入：zip 的内容（manifest、完整结构、改动、保存点、检查结果、要素表格、报告、说明），导入时的核对与套用 |
| `model/report.ts`、`model/pdf.ts`、`model/docx.ts` | 结构报告：文档模型与 Markdown、网页输出；PDF（自排版，标准中文字体 STSong-Light，书签、页眉页脚）；Word（手写 OOXML，按 ECMA-376 结构校验通过） |
| `model/files.ts` | 下载、选文件、打 zip 和解 zip（fflate）、CSV、北京时间 |
| `model/ontology.ts` | 本体索引：四种节点（对象类型、产品分组、动作类型、对象）、下层节点（双击展开/收起）、配色、常用视图、搜索、「匹配柜体尺寸」试算 |
| `screens/` | 五个页面：首页、项目管理、项目工作台、产品本体（`OntologyPage.tsx`）、本体结构编辑器（`SchemaPage.tsx`，组件在 `components/schema/`：`Connections.tsx` 仓库连接管理，`Workspace.tsx` 保存与回退、导入画布、生成报告，`Release.tsx` 发布和版本记录） |
| `components/` | 对话消息与确认卡片、各节点产出视图、项目详情面板、柜体排布图、本体画布（`OntologyCanvas.tsx`：d3-force 力导向布局，SVG 绘制，拖动、平移、缩放、双指缩放，双击展开或收起） |

## 选型规则（`model/calc.ts`）

| 步骤 | 规则 |
|---|---|
| 点表 | 冷机每台 5 DI + 1 DO；电动阀每个 2 DI + 2 DO，有阀门箱再加 1 DI；水泵、冷却塔风机每台 3 DI + 1 DO，独立变频风扇再加 2 DI；补水泵 2 DI，软化水箱高低液位 2 DI，加药 1 DI，水处理 2 DI；水管温度、压力、流量计各 1 AI；压差旁通阀 1 AI + 1 AO；室外温湿度 2 AI |
| 冗余 | 冗余 r%：四类点按柜各乘 (1 + r) 进一；不冗余：每柜 DI、DO 各加 4 个预留点 |
| 控制器 | 海尔：主柜配 PAC633，每柜 1 台 PCS-200 从站 + 扩展模块；西门子：主柜 1214C + CM 1241 + 1200 扩展（≤ 8 块），从柜 200SMART + 扩展（≤ 6 块）。UI、DIO、UIO 可拆分使用，枚举取最低价 |
| 变频器 | 功率 ≥ 电机功率且差最小 |
| 断路器 | 分路 ≥ P × 2 × 1.3 A，主路 ≥ ΣP × 2 × 1.3 A；柜内只有 1 台变频器时不设主路 |
| 分柜 | 按「柜体尺寸和功率对应」枚举各柜宽能装的台数，柜内装满（最后剩下的除外），同一冷却塔的风机不拆柜，取总价最低 |
| 标柜 | 柜内含冗余点位都不超过标柜上限才用标柜；冷却塔柜有独立变频风扇时不能用标柜；非标柜体加工走询价 |
| 询价 | 交期 ≤ 4 周的报价里选最低价 |
| 定价 | 保利价 = 含 5% 管理费的成本 ÷ (1 − 25%) |

原始资料里没有价格。价格、标柜点位上限、供应商均为演示示例，客户和项目均为虚构。

## 常见修改

- **机房设备**：改 `model/data.ts` 的 `PLANTS`，点表、选型、柜体和金额会自动重算。
- **产品目录与价格**：`HAIER`、`SIEMENS`、`VFD`、`breaker`、`FAB`、`PRICE`。
- **标柜点位上限**：`STD`。
- **演示里的「现在」**：改 `model/store.tsx` 中 `init()` 的 `now`，默认是 2026-12-14 10:00。
- **保利毛利率、管理费率**：改 `model/data.ts` 的 `COST`。
- **产品本体数据**：在 aidc-agile 仓库重跑 `data/scripts/` 的构建脚本，再运行 `python data/scripts/export_demo_ontology.py <本目录>/model`，导出 `model/ontology-data.json` 和 `model/schema-data.json`。只导出结构里标为公开的部分（不含隐藏工作表「算法清单」、单个产品的价格、柜体辅料和人工费用等）；报价区间照常导出。结构发布新版本后要重新导出，图谱页才显示新结构。
- **本体的常用视图**：改 `model/ontology.ts` 的 `presetViews()`。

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

选型计算在 `model/calc.ts`，是纯函数：输入机房设备参数和选项，输出点表、清单、柜体和金额。接入后台时可以原样搬到服务端，或换成调用 HICS 选型平台的接口。
