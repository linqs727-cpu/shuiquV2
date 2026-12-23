const { createWechat } = require('./platform/wechat');
const { buildGame } = require('./app');

const host = createWechat(wx);
buildGame(host).catch(error => host.report('游戏启动失败',error));
