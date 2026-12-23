# 编辑器操作更新

- `tools/level-editor/visuals.js`、`bundle.cjs` 和 `server.cjs` 将正式场景绘制、头像绘制和渠件绘制接入编辑器。地图交互层依据正式场景几何对齐，水源及奖池在田格外沿选位。
- `editor.js`、`index.html` 和 `editor.css` 增加常驻 11 种渠件面板、队列位置编辑和试玩角色卡。`advanced.js` 提供一键单关生成和模板批量生成。分区挑战的编辑入口暂时收起，已有分区数据继续读取、验证与试玩。
- `tools/level-development/build-preview.cjs` 支持追加基础 JSON 到隔离联调目录。默认已有第 1–50 关联调数据，新增关号从 51 起连续追加。玩家目录在本次更新中与上一阶段一致。

## 验收

- Edge 通过共用地图和角色、田外入口、常驻渠件插入与删除、单关和批量生成、分区数据保留、刷新恢复及试玩检查。`$env:CANAL_CHECK_ADVANCED='1'; node tests/level-editor-browser.cjs docs/levels/editor-game-art.png` [截图](editor-game-art.png)
- 实际浏览器再次导出了相同的第 51 关基础 JSON。`node tests/level-51.cjs` 验证 50→51，以及 JSON 数组追加两个关卡、重复与缺号拒绝。命令行 `--append` 另用该实际下载文件运行并确认小游戏读取第 51 关。
- 原 146 项玩家用例、前 20 关开局指纹、21–50 正常与辅助共 60 条重放、编辑器基础与高级 Node 用例均通过。微信真机验收与人工发布审核仍待完成。

[JSON 接入步骤](D-production-guide.md)
