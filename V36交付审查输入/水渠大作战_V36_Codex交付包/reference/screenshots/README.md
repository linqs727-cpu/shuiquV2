# 真实页面截图采集（待执行）

目前工作环境无可执行 Chromium，未生成任何真实运行页面截图。assets/scenes/ 内42张（含20张背景层）为原版场景参考导出，不是页面截图。请在具备浏览器的 Codex/开发环境补齐真实证据；也可手动执行同样步骤。

在本包根目录（不影响正式工程依赖）安装 Playwright，使用已安装的 Chromium 或其浏览器：
```bash
npm install --no-save playwright
npx playwright install chromium
node tests/capture-v36-reference.cjs
# 也可指定已安装的 Chromium: CHROMIUM_PATH=/path/to/chromium node tests/capture-v36-reference.cjs
```
需要允许下载安装相应开发依赖；无网络可使用本地已配置依赖。脚本已通过语法检查，未通过真实浏览器运行测试；若夹具和实际页面状态不匹配，先按原 HTML 修正采集脚本，保持原版文件不变。采集临时页面 context，不读玩家真实存档；夹具截图在 manifest 标记。采集计划约34个主要状态和4种补充 viewport，输出文件与 DOM 矩形/字体/样式记录。只有真正生成并观察过的证据才计入验收。按 docs/05 手动覆盖缺失、失败的状态。
