# V3 关卡工作室还原与验收

视觉与操作基准为用户附件 `水渠大作战_关卡编辑器Demo_V3.html`，原文件 SHA-256 为 `d239db4ee4c5adebc6fb45b86523a3e28aad0866faa87fd101a7069df57c4199`。接入层沿用工作室原型结构及原尺寸，59 张 PNG 与原型 CSS 已逐字节比对。原型的样例关卡、独立结算和草稿存储实现均只作对照。编辑器继续读取项目的 1–20 关、原样载入 21–50，并使用原有 `canal-level-editor-v3-workspace-1` 浏览器草稿键。

## 原型与交付对照

| 项目 | 改造前 | 当前实现 |
| --- | --- | --- |
| 导航与信息栏 | 单层顶部栏，关卡标题和保存操作分散 | 恢复 65px 顶栏及单独关卡信息栏，导入、导出、保存、历史、试玩在原型对应位置。 |
| 关卡库 | 缩略图较小，地形工具摆在中间 | 使用原型缩略图、倒序关卡库和左侧画笔、三类橡皮、外部水源、预铺与分区入口。保留筛选和载入 21–50。 |
| 地图与素材 | 正式小游戏场景 Canvas 作为编辑背景 | 使用原型土纹、虚线空格、地图框和原始像素素材。原型三项统计、画板尺寸、操作说明、外沿候选水池与坐标位置恢复。 |
| 图层编辑 | 可拖绘、矩形、填充，旋转与区域复制缺位 | 画笔、橡皮、撤回重做、旋转镜像、选区域复制粘贴、贴边对齐、缩放坐标、预铺朝向和外置水池移动删除。带奖池的旋转镜像先确认移除，因为基础协议只允许右侧奖池。 |
| 材料队列 | 地图上方插入工具与换行列表 | 原型的横向队列、当前高亮和后 3 件预览。拖排、插入、替换、删除与清空。由地图生成时沿用正式规则，取得实际可通关证明后写入固定队列。已有预铺方向与规划冲突时指出格子，原队列保留。 |
| 关卡属性 | 属性和剧情同栏连续展示 | 恢复四页签及属性表单顺序，保留角色、种子、难度、场景、时间、关键词、自动保存和版本恢复。恢复历史创建新修订。 |
| 生成与剧情 | 有模板与批量生成，角色对话为纵向列表 | 保留单关快速生成、种子、模板、批量和失败反馈。恢复原型事件卡、发言人素材、自动生成、编辑、排序和预览。试玩使用实际事件推进，对话暂停、继续和模拟标记独立于玩家存档。 |
| 分区 | 设置在上一版收起 | 恢复矩形和自由划分、擦除、颜色、名称、目标、覆盖率和重叠提示。等价 80% 矩形可投影。其他目标在编辑器内验证和试玩，禁止导出兼容发布候选。 |
| 验证和发布 | 有真实验证与单关发布候选，无可视解法回放 | 验证页、地图定位、逐步解法回放、正式会话试玩结算、人工审核、单关与批量 JSON、重号处理、单关或批量候选 ZIP。候选继续核对修订、规则和内容指纹。 |

## 修改文件

| 范围 | 文件 |
| --- | --- |
| 原型源素材 | `tools/level-editor/prototype.css`、`tools/level-editor/prototype-assets/`。原型完整 CSS 及 59 张原始 PNG。 |
| 页面和交互 | `tools/level-editor/index.html`、`editor.css`、`editor.js`、`visuals.js`、`map-design.js`。适配原型 DOM、地图、队列、角色及真实解法回放。 |
| 扩展 | `tools/level-editor/zones.js`、`advanced.js`。原型分区、剧情卡、事件表现及生成对话。 |
| 本机服务 | `tools/level-editor/server.cjs`、`bundle.cjs`。提供原始样式和素材、本机候选双重验证。 |
| 证据及文档 | `tests/editor-prototype-compare.cjs`、`tests/level-editor-browser.cjs`、`tests/level-editor.cjs`、`tests/level-editor-advanced.cjs`、`docs/levels/D-production-guide.md`。 |

## 视觉对照

使用相同的第 21 关「折岸菜畦」及原样 21–50 文件，注入各自独立的浏览器测试工作区。前后截图采用 Edge。

| 尺寸和状态 | 原型 | 改造前 | 当前 |
| --- | --- | --- | --- |
| 1440 × 1100，属性页 | [Demo](editor-v3-evidence/demo.png) | [改造前](editor-v3-evidence/before.png) | [还原后](editor-v3-evidence/after.png) |
| 1440 × 1100，外部水源候选 | [Demo](editor-v3-evidence/demo-water.png) | — | [还原后](editor-v3-evidence/after-water.png) |
| 1024 × 1100，属性页 | [Demo](editor-v3-evidence/demo-1024.png) | — | [还原后](editor-v3-evidence/after-1024.png) |

1440 视口示例的有效列宽为 248 / 759 / 350px，1024 视口为 211 / 450 / 310px，采用原型最终生效的断点。台面外部的保留差异包括现有筛选、显式载入 21–50、队列文本编辑和审核兼容状态。实际位置数据见 [1440 测量](editor-v3-evidence/after.json) 和 [1024 测量](editor-v3-evidence/after-1024.json)。

## 功能与数据验收

- `node tests/editor-prototype-compare.cjs docs/levels/editor-v3-evidence after` 以及追加 `1024` 的版本。对照相同关卡、窗宽和图层选择，比较顶部栏、地图及格子、队列、右页签的盒模型坐标。
- `node tests/level-editor-browser.cjs` 验证地图工具、源候选、实际关卡试玩与结算、队列拖排和生成、回放、分区兼容阻断、剧情暂停、冲突提示、刷新恢复和批量生成。
- `$env:CANAL_EDITOR_ROUNDTRIP='1'; node tests/level-editor-browser.cjs` 对第 21–50 关逐关验证导入、改名、保存、进入真实试玩及批量下载。另以第 51 关浏览器导出结果与上次文件逐字节比对。
- `node tests/level-editor.cjs`、`node tests/level-editor-advanced.cjs` 验证真实引擎操作证明、非法输入、基础和 V3 往返、单关及批量候选 ZIP、区域等价、模板确定性及事件触发。
- `node tests/level-config.cjs`、`node tests/stage-one-rules.cjs`、`node tests/stage-one-clock.cjs`、`node tests/stage-two-rules.cjs`、`node tests/levels-21-50.cjs`、`node tests/level-51.cjs` 验证旧关指纹、既有 146 项检查、21–50 正常与辅助 60 条路线及第 51 关测试隔离。玩家目录与本轮实施前一致。

**边界**：未找到操作证明时显示 `unknown`；任意区域目标及事件剧情保持内部预览和完整草稿。微信真机及逐关人工发布审核未执行。
