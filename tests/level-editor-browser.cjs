const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { makeServer } = require('../tools/level-editor/server.cjs');

async function until(test, description) {
  for (let i = 0; i < 80; i++) {
    const result = await test();
    if (result) return result;
    await delay(100);
  }
  throw new Error('Timeout: ' + description);
}

function client(socket) {
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
  });
  function send(method, params = {}) {
    const request = ++id;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pending.delete(request);
        reject(new Error('Browser command timed out: ' + method));
      }, 15000);
      pending.set(request, {
        resolve(value) { clearTimeout(timeout); resolve(value); },
        reject(error) { clearTimeout(timeout); reject(error); },
      });
      socket.send(JSON.stringify({ id: request, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description);
    return response.result.value;
  }
  return { send, evaluate, errors };
}

async function browserSession(use) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'canal-editor-edge-'));
  const exe = process.env.CANAL_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const browser = spawn(exe, ['--headless=new', '--no-first-run', '--disable-gpu',
    '--disable-extensions', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let log = '';
  browser.stderr.on('data', data => { log += data; });
  let socket;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    const port = await until(() => {
      if (browser.exitCode !== null) throw new Error('Browser exited: ' + log);
      return fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
    }, 'Edge DevTools port');
    const tabs = await fetch('http://127.0.0.1:' + port + '/json/list').then(response => response.json());
    socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    const { send, evaluate, errors } = client(socket);
    await send('Runtime.enable');
    await send('Page.enable');
    return await use({ send, evaluate, errors });
  } finally {
    socket?.close();
    browser.kill();
  }
}

async function main() {
  const server = makeServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await browserSession(async ({ send, evaluate, errors }) => {
      const local = 'http://127.0.0.1:' + server.address().port;
      const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
      const has = (selector, text) => evaluate('document.querySelector(' + JSON.stringify(selector) +
        ')?.textContent.includes(' + JSON.stringify(text) + ')');
      const count = selector => evaluate('document.querySelectorAll(' + JSON.stringify(selector) + ').length');
      const action = text => evaluate('Array.from(document.querySelectorAll("#dialog .actions button")).find(button=>button.textContent===' +
        JSON.stringify(text) + ').click()');
      const current = id => evaluate('JSON.parse(localStorage.getItem("canal-level-editor-v3-workspace-1")).drafts.find(pair=>pair[0]===' +
        id + ')?.[1]');
      const cell = (r, c) => evaluate('document.querySelector(' + JSON.stringify('#board [data-cell="' + r + ',' + c + '"]') +
        ').dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
      const selectLevel = id => click('#library [data-id="' + id + '"]');
      const navigate = () => send('Page.navigate', { url: local });
      const update = (selector, value) => evaluate('(()=>{const input=document.querySelector(' + JSON.stringify(selector) +
        '); input.value=' + JSON.stringify(value) + '; input.dispatchEvent(new Event("change"));})()');
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
      await navigate();
      await until(() => has('#selection-title', '初到田埂'), 'legacy data visible');
      assert.equal(await count('#library .level'), 20);
      assert.equal(await evaluate('document.querySelector("[name=name]").disabled'), true);
      await click('#seed-batch');
      await until(async () => await count('#library .level') === 50, '30 imported levels');
      assert.equal((await current(21)).base.levelRevision, 1);
      assert.equal(await count('#board > .mapframe .cell'), 36);
      assert.equal(await count('#pipe-palette .pipechoice'), 11);
      assert.equal(await count('#role-picker .rolechoice img'), 4);
      assert.equal(await count('#queue .qslot.current'), 1);
      assert.equal(await count('#queue .qslot.preview'), 3);
      if (process.env.CANAL_EDITOR_ROUNDTRIP) {
        const candidates = require('../tools/level-development/levels_21_50.json');
        const output = fs.mkdtempSync(path.join(os.tmpdir(), 'canal-v3-roundtrip-'));
        await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
        await click('#validate');
        await until(() => has('#verification', '3 星'), 'candidate proof');
        await click('#review');
        await update('#dialog input', '自动测试夹具');
        await update('#dialog textarea', '仅验证本地导出流程，不作真实人工审核。');
        await action('确认人工试玩通过');
        await until(async () => (await current(21)).base.status === 'reviewed', 'test review registered');
        await click('#candidate');
        await action('导出所选候选');
        const zip = path.join(output, 'level_21_r1_candidate.zip');
        await until(() => fs.existsSync(zip), 'actual local candidate ZIP download');
        const { candidateEntries } = require('../tools/level-editor/zip.cjs');
        assert.deepEqual(candidateEntries(fs.readFileSync(zip)), [{ ...candidates[0], status: 'reviewed' }]);
        for (const base of candidates) {
          await selectLevel(base.id);
          await update('[name=name]', base.name + ' · 复测');
          await click('#save');
          assert.deepEqual((await current(base.id)).base, { ...base, name: base.name + ' · 复测', levelRevision: 2 });
          await click('#play');
          await until(() => has('#trial-title', base.name + ' · 复测'), 'level ' + base.id + ' starts');
          assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("#trial-queue .qslot"),x=>Number(x.dataset.mask))'),
            base.materialQueue.slice(0, 4));
          await click('#trial-close');
        }
        await click('#backup');
        await action('导出有效配置');
        const file = path.join(output, 'canal-drafts.json');
        await until(() => fs.existsSync(file), '30 exported levels');
        const actual = JSON.parse(fs.readFileSync(file, 'utf8'));
        assert.deepEqual(actual, candidates.map(base => ({ ...base, name: base.name + ' · 复测', levelRevision: 2 })));
        console.log('PASS Edge: levels 21–50 imported, edited, saved, started in real trial, and batch exported.');
        return;
      }

      await click('#validate');
      await until(() => has('#verification', '3 星'), 'true engine verification');
      await click('#replayBtn');
      await until(async () => await count('#board .step') > 0, 'visible solution replay');
      await click('#clearPreview');
      assert.equal(await count('#board .step'), 0);
      await click('#propTab');
      await click('#role-picker button[aria-label^="阿十"]');
      await click('#play');
      await until(() => has('#trial-title', '折岸菜畦'), 'trial open');
      assert.equal(await count('#trial-character[aria-label="阿十"] img'), 1);
      await click('#trial-board [data-cell="1,2"]');
      assert.equal(await count('#trial-board [data-cell="1,2"][data-mask="12"]'), 1);
      await click('#trial-undo');
      assert.equal(await count('#trial-board [data-cell="1,2"][data-mask]'), 0);
      const proof = require('../tools/level-development/level_proofs.json')[0];
      for (const step of proof.actions) {
        if (step.op === 'place') await click('#trial-board [data-cell="' + step.row + ',' + step.col + '"]');
        else await click('#trial-flow');
      }
      await until(() => has('#trial-result', '3 星'), 'manual-action settlement');
      await click('#trial-close');

      if (process.env.CANAL_LEVEL_51_EXPORT) {
        const output = fs.mkdtempSync(path.join(os.tmpdir(), 'canal-51-export-'));
        await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
        await click('#generate');
        await evaluate('document.querySelectorAll("#dialog form input")[3].value="1";document.querySelector("#dialog select").value="stair";');
        await action('生成');
        await until(() => has('#dialog p', '1 / 1'), 'seeded draft');
        await evaluate('Array.from(document.querySelectorAll("#dialog button")).find(b=>b.textContent==="将成功项导入草稿库").click()');
        await until(() => has('#selection-title', '51'), 'created 51');
        await update('[name=name]', '青渠新田');
        await click('#validate');
        await until(() => has('#verification', '3 星'), 'revised proof');
        await click('#export');
        await action('导出基础 JSON');
        const exported = path.join(output, 'level_51.json');
        await until(() => fs.existsSync(exported), 'actual download');
        const destination = path.resolve(process.env.CANAL_LEVEL_51_EXPORT);
        if (fs.existsSync(destination)) assert.deepEqual(fs.readFileSync(exported), fs.readFileSync(destination));
        else fs.copyFileSync(exported, destination, fs.constants.COPYFILE_EXCL);
        console.log('PASS Edge: edited and downloaded the same level 51 draft.');
        return;
      }

      await click('#special [data-brush=extra]');
      assert.equal(await evaluate('document.querySelector("#board [data-entry=\\"N:0,0\\"]").getBoundingClientRect().bottom < document.querySelector("#board [data-cell=\\"0,0\\"]").getBoundingClientRect().top'), true);
      await click('#board [data-entry="N:0,0"]');
      assert.equal((await current(21)).base.sources.length, 2);
      await click('#board [data-entry="N:0,0"]');
      await action('删除');
      await until(async () => !(await current(21)).base.sources, 'outside water removed');
      await click('#queue [data-index="0"]');
      await click('#pipe-palette [data-mask="15"]');
      assert.equal((await current(21)).base.materialQueue[0], 15);
      await click('#queue [data-index="0"]');
      await click('#queue-replace');
      await click('#pipe-palette [data-mask="7"]');
      assert.equal((await current(21)).base.materialQueue[0], 7);
      await evaluate('(()=>{const dataTransfer=new DataTransfer();document.querySelector("#queue [data-index=\\"0\\"]").dispatchEvent(new DragEvent("dragstart",{dataTransfer}));document.querySelector("#queue [data-index=\\"2\\"]").dispatchEvent(new DragEvent("drop",{dataTransfer}));})()');
      assert.equal((await current(21)).base.materialQueue[2], 7);
      await click('#queue [data-index="2"] .del');
      assert.equal((await current(21)).base.materialQueue[0], 12);
      await click('#rotateBtn');
      assert.equal((await current(21)).base.source.side, 'N');
      await click('#mirrorBtn');
      await click('#undo');
      assert.equal((await current(21)).base.source.side, 'N');
      await click('#undo');
      assert.equal((await current(21)).base.source.side, 'W');
      await click('#coordBtn');
      assert.equal(await count('#board .pos'), 36);
      await click('#plus');
      assert.equal(await has('#zoomVal', '110%'), true);

      await click('#new');
      await action('创建');
      await until(() => has('#selection-title', '51'), 'blank new level');
      await click('#modeRect');
      await cell(2, 2);
      await cell(4, 5);
      assert.equal(await count('#board .farm'), 12);
      await click('#alignBtn');
      assert.equal((await current(51)).base.shape[0], 'ffff..');
      await click('#regionCopy');
      await cell(0, 0);
      await cell(1, 1);
      await click('#regionPaste');
      await cell(3, 4);
      assert.equal((await current(51)).base.shape[3], '....ff');
      await click('#modeFill');
      await cell(2, 5);
      for (let remaining = await count('#board .void'); remaining; remaining = await count('#board .void')) {
        const [r, c] = await evaluate('document.querySelector("#board .void").dataset.cell.split(",").map(Number)');
        await cell(r, c);
        assert.ok(await count('#board .void') < remaining);
      }
      assert.equal(await count('#board .farm'), 36);
      await click('#erasers [data-brush=landErase]');
      await click('#modePen');
      await cell(5, 5);
      assert.equal(await count('#board .void'), 1);
      await click('#undo');
      assert.equal(await count('#board .farm'), 36);
      await click('#special [data-brush=source]');
      await click('#board [data-entry="W:0,0"]');
      await click('#generateQueue');
      await until(() => has('#verification', '3 星'), 'generated queue real proof');
      await click('#propTab');
      const queueBeforeReload = (await current(51)).base.materialQueue;
      await send('Page.reload');
      await until(() => has('#selection-title', '51'), 'autosave restored');
      assert.deepEqual((await current(51)).base.materialQueue, queueBeforeReload);

      await selectLevel(27);
      await click('#validate');
      await until(() => has('#verification', '3 星'), 'existing zones and proof preserved');
      await selectLevel(21);
      await click('#zoneTab');
      await click('#zonesPanel .panel-intro button');
      await cell(0, 0);
      await cell(1, 1);
      await click('#zonesPanel .zone-toggle input');
      assert.equal((await current(21)).base.zones[0].rect.join(','), '0,0,1,1');
      await click('#zonesPanel .zone-actions button:nth-child(2)');
      await update('#dialog input[type=number]', '85');
      await action('保存');
      await until(async () => (await current(21)).extension.requiresExtendedZoneScoring, 'independent zone target');
      await click('#export');
      await action('导出基础 JSON');
      await until(() => has('#notice', '不等价'), 'blocked incompatible export');
      await click('#storyTab');
      await update('#advanced-controls .story-toolbar select', 'tutorial');
      await click('#advanced-controls .story-toolbar .primary');
      await until(() => has('#advanced-controls', '进入'), 'story generated');
      await click('#play');
      await until(() => has('#trial-message', '教学暂停'), 'tutorial pauses real trial');
      await click('#trial-board [data-cell="1,2"]');
      assert.equal(await count('#trial-board [data-cell="1,2"][data-mask]'), 0);
      await click('#trial-message button');
      await click('#trial-board [data-cell="1,2"]');
      assert.equal(await count('#trial-board [data-cell="1,2"][data-mask="12"]'), 1);
      assert.ok(await count('#trial-log li') >= 1);
      await click('#trial-close');

      await click('#seed-batch');
      await until(() => has('#dialog h2', '关号 21 已存在'), 'conflict prompt');
      await action('取消整批导入');
      await until(() => has('#notice', '已取消'), 'atomic cancellation');
      assert.equal(await count('#library .level'), 51);
      await click('#generate');
      await action('生成');
      await until(() => has('#dialog p', '10 / 10'), 'batch generation');
      assert.equal(await count('#dialog li'), 10);
      await evaluate('Array.from(document.querySelectorAll("#dialog button")).find(b=>b.textContent==="将成功项导入草稿库").click()');
      await until(() => has('#selection-title', '52'), 'batch draft imported');
      await click('#validate');
      await until(() => has('#verification', '3 星'), 'batch proof rechecked');
      assert.equal(await evaluate('localStorage.getItem("canal-battle-v36-stage-one")'), null);
      assert.deepEqual(errors, []);
      if (process.argv[2]) {
        const result = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(process.argv[2], Buffer.from(result.data, 'base64'));
      }
      console.log('PASS Edge: V3 map tools, queue drag/edit, true proof/replay/trial, zones/story, draft conflict/persistence and generation');
    });
  } finally {
    server.close();
  }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { browserSession, until };
