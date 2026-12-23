# V36 资源使用
assets/ 所有234项：168 PNG、65 WAV、1 MP3。完整路径、SHA、尺寸和类别见 asset_manifest.json；74项重点UI见 ui_texture_manifest.json；66段音频见 audio_manifest.json 和 dynamic_audio_manifest.json。
- 原角色、道具、NPC、地形、CSS嵌入像素图标，五个村庄完整透明地标层、9张88×34按钮、44张64×64管件、rock.png 均保留。角色、道具、场景不可自行重绘或使用占位素材。
- scenes/：两张村庄、20张关卡全图及20张 backgrounds 独立背景（V36 原函数实际离屏绘制；不是浏览器截图）。背景仅用于静态层，动态田格、管件、流水、复苏、光效、标签单独按原源码绘制。
- ui/v36/：15张结算、引导箭头、火花、帮助图标/面板等CSS派生静态参考。它们并非浏览器逐像素截图，原CSS及运行状态为准。按钮、形状与文字的缩放/纹理不能替代响应式逻辑。
- audio/original/：原版BGM和三档欢呼鼓掌。audio/cues/：38段原公式离线近似事件音，含win三档独立旋律；audio/dynamic/：24段原公式离线参考（流水、环境、分支/连续）。同时提供不变的原始Web Audio实现。随机滤波、播放时序、master混音要复现，不盲目叠段或重复衰减。商用授权另行核验。
- source/：原CSS与索引、原绘图/音频/逻辑可读摘录，禁作独立运行脚本；唯一可玩参考是未经改动的V36_Demo.html。
