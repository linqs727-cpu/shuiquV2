# P0 B · 21–50 联调与回归

基线沿用[门 A 指纹](baseline.json)。`game/shared/levels.js` 和玩家已有存档字段保持原样。

| 文件 | 目的 |
| --- | --- |
| `game/shared/level-config.js`、`game/shared/level-pack.js` | 注册已校验、连续追加的 base v1 关卡。当前正式注册表为空，等候审核。 |
| `src/shared/rules.ts`、`game/shared/rules.js` | 新关开局从注册配置读取固定队列、预铺和时间。地形、失败保护、动作和放水仍使用原函数。旧关沿用原生成分支。 |
| `game/ui/screens.js`、`game/ui/overlays.js` | 沿用现有绘制和文案，仅参数化总关数、总星数、进度比例和末关判定。 |
| `tools/level-development/levels_21_50.json` | 附件的原始批量文件，唯一加载来源。30 关都是 draft、revision 1。 |
| `tools/level-development/level_proofs.json` | 附件的内部证明，只有测试读取。 |
| `tools/level-development/build-preview.cjs` | 从固定 JSON 构建隔离的微信小游戏联调目录，复用现有入口和资源。输出不带证明、编辑器、模拟服务和本机配置。 |
| `tests/levels-21-50.cjs`、`docs/levels/B-replay.json` | 逐步实际操作、结果、存档兼容与阶段证据。 |

从项目根目录运行 `node tools/level-development/build-preview.cjs`，命令输出新建的联调目录。在微信开发者工具导入该目录即可进行本地验收。该目录含待审数据，仅用于联调。正式工程 `game/` 仍读取原来 20 关。

## 验收门 B

| 检查 | 结果与证据 |
| --- | --- |
| 批量配置 | 通过。对 ZIP 内 30 对批量条目和单文件逐字段比较，完全一致。验证脚本还比对联调注册的原始配置。 |
| 真实引擎重放 | 通过。`node tests/levels-21-50.cjs docs/levels/B-replay.json`，通过真实 session 的铺设、计时、放水与结算入口。正常与辅助各 30 关全部三星，正常 26 关 100%，其余 4 关全部大于 96%。覆盖、奖池、挑战和参考证明一致。操作间隔使用附件估时，是真实引擎计时重放，人工速度另测。60 条路线均无弃件、技能、道具、广告、复活。 |
| 进度及末关 | 通过。同一脚本实跑 20→21、21→22、49→50，校验未解锁关禁止进入、50 后返回商店并无下一关、旧存档保留、重开队列及复耕无重复奖励。 |
| 既有系统 | 通过。`node tests/stage-one-rules.cjs`、`node tests/stage-one-clock.cjs`、`node tests/stage-two-rules.cjs`。旧规则套件 146 项含教程、角色、道具、商店、金币和背包、失败与救援、广告和排行接口；外部真实服务未测。 |
| 作用范围 | 通过。基线文件指纹对比只发现已列的四个原文件变更。注册表为空时沿用旧关引用。P0 基线、30 关配置、代码与联调输出的隔离检查均通过。 |
| 构建版本 | 本机 Node 26 不再提供原构建脚本请求的 `transform` 模式。同步更新 TypeScript 与运行 JS 的相关片段，测试以本机类型擦除后对比两者的新增 30 关开局状态。 |
| 人工与真机 | 未测。异形、多向外源、泉眼、干裂、奖池、分区、触控和计时需分别在微信真机复核。旧浏览器测试所需的 Playwright 缺失。 |

门 B 的自动项通过，可开始独立编辑器。逐关人工试玩、审核和微信真机验收仍阻断 21–50 发布。

后续补测使用现有微信浏览器适配层在 Edge 运行真实 Canvas。第 21、22、27、34、38、43、47、50 关通过水源与奖池文字位置、触控铺设和材料栏可达性检查，覆盖 6×6 至 8×8 的异形图、泉眼、干裂田和分区。该测试使用两个模拟手机视口。[位置证据](B-canvas.json) [第 47 关截图](B-canvas-47.png)
