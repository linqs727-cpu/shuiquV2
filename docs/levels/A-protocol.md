# P0 A · 关卡协议与基线

当前工作目录的 `game/`、`src/` 和 `tests/` 为基线。目录本身没有 Git 元数据。内嵌备份的 Git HEAD 是 `c563be0`，状态干净，仅用于比对。当前目录已有自己的微信项目配置、本机配置和界面备份文件，缺少备份里的 `tests/scroll-revive-browser.cjs`。这些差异保留。

[指纹清单](baseline.json) 保存实施前 99 个工程文件的 SHA-256、20 关逐关数据指纹及同一组 20 关在 16 种角色、首通/复耕、正常/辅助组合下的开局指纹。关卡全集指纹为 `dd37f8f7ea228859bcf3c4c9f37a3ca16e323d605b66730197c6381bd18a3b4d`，以 Node 的 `JSON.stringify` 序列化后按 UTF-8 计算。第一阶段仍从 `game/shared/levels.js` 直接读取旧关。

| base v1 | 当前运行模型及处理 |
| --- | --- |
| `id`、`levelRevision` | 正整数关号，21 起。注册表按关号读取，可指定完全匹配的修订。同一批次禁止重复关号，包括不同修订。旧关存档仍按原有关号和索引读取。 |
| `schemaVersion`、`generatorVersion`、`seed`、`status` | 保留协议元数据。状态为 draft、reviewed、published、archived。seed 和生成字段不重新洗牌。 |
| `name`、`theme`、`tip`、`difficulty` | 沿用现有文字和难度字段，档位 1–5。 |
| `n`、`shape`、`rows`、`cols` | `n` 为 3–8 方形坐标画布，零起始、先行后列。`f` 为有效田格，`.` 转 void。rows/cols 保留展示口径，例如第 27 关空行不计入显示的 5 行。地形、坐标及灌溉范围由 shape/blocks 决定。旧关含地形缩写的 shape 继续由旧路径读取。 |
| `blocks` | 零起始三元组 [行, 列, 类型]。rock 石、dry 干裂、tree 树、house 房、high 土坎、spring 泉。岩石、泉眼、干裂和普通田计入灌溉分母。树房土坎和 void 排除，dry 可铺，spring 独立供水且不可铺。 |
| `source`、`sources`、`sourceRow` | N/E/S/W 和零起始入口格，采用当前画布外沿绘制。sources 出现时包含主入口并保持顺序，sourceRow 若有须等于主入口行。 |
| `bonusRow` | 右边界零起始行，要求可铺田格及东侧出口空闲；接通奖池现行加 80 分。 |
| `initialPipes`、`pre`、`materialQueue` | 预铺坐标、mask、source=pre，pre 须等于数组长度。固定顺序读取队列，不参与旧关 DFS/BFS 和随机备用牌算法。适配/注册读取时深拷贝。 |
| mask | N=1、E=2、S=4、W=8。直 10/5、弯 3/6/12/9、T 7/14/13/11、十 15。不存在单口 mask。 |
| `walkOrder`、`breadth`、`horizontalRiver` | 前两项是历史生成提示，保留元数据。horizontalRiver 原样交给现有场景参数。 |
| `biome` | garden、courtyard、gorge、forest、drought、creek、terrace、lake、harvest 对应现有场景。 |
| `challenge`、`challengeType`、`zones` | none、allRocks、zones、branch、noDiscard、noCross、dryAll、bonus、noSkill。矩形分区四边坐标均包含，80% 每区为三星词条。noCross 查看十字道具使用，普通十字手牌合法。 |
| `allowedRoles`、`recommendedRoles` | shi→0、ten→1、real→2、market→3。现行第 21 关起已有全部四名角色。30 份协议一致。v1 可以表达角色子集，玩家兼容适配拒绝该子集以避免新增关卡角色限制。推荐角色保留为策划数据。 |
| `timeLimitSeconds` | 新关使用逐关配置的时间。旧关使用原计算公式。 |
| `discardLimit`、`passRate`、`threeStarRate`、`threeStarTimeRatio` | v1 字段校验为 0–2、0.6、0.9、0.7，结算仍走正式引擎。当前源码与运行文件实际每局 2 次免费弃件；本工作区没有已实现的 10 次配置。通关 ≥60%，二星 ≥80%，三星还需 ≥90%、剩余条件为用时 ≤70%、挑战达成且未复活。 |

完整 V3 草稿的自由分区、独立目标、事件对话和教学暂停属于内部工具。当前正式引擎支持矩形 80% 评分和既有手写教程。兼容检查必须验证矩形投影等价，事件及内部标注需明确确认基础导出。

## 验收门 A

| 检查 | 结果与证据 |
| --- | --- |
| 协议和附件 | 通过。使用附件中的批量 JSON 执行 `node tests/level-config.cjs <levels_21_50.json>`，30 条全部校验并适配后逐字段相等。 |
| 错误拒绝、修改隔离和指纹 | 通过。同一命令覆盖单关、批量、坏 JSON、字段、mask、越界、不同修订重复关号、来源隔离以及 320 个旧关开局。 |
| 既有逻辑回归 | 通过。`node tests/stage-one-rules.cjs`、`node tests/stage-one-clock.cjs`、`node tests/stage-two-rules.cjs`，后者覆盖 146 项及 20 关正常操作。 |
| 浏览器/微信/人工 | 未测。本机缺少旧浏览器脚本所需的 Playwright。 |
| 文件范围 | 新增共享协议 `game/shared/level-config.js`、验证脚本 `tests/level-config.cjs` 和本目录基线与报告。本阶段没有改动任何既有游戏文件。 |

门 A 自动项通过，可继续门 B。还未接入新增关，也尚无新关发布授权。
