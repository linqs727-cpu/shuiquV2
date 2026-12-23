const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { browserSession, until } = require('./level-editor-browser.cjs');
const { makeServer } = require('../tools/level-editor/server.cjs');
const levels = require('../tools/level-development/levels_21_50.json');

async function main() {
  const root = path.resolve(__dirname, '..');
  const prototype = path.join(root, '水渠大作战_V36_关卡编辑器V3与21-50关_Codex整合交付包', '20_编辑器V3资料',
    '水渠大作战_关卡编辑器Demo_V3.html');
  const demo = fs.readFileSync(prototype, 'utf8').replace('<script>', '<script>' +
    'localStorage.setItem("canal-editor-v3-drafts",' + JSON.stringify(JSON.stringify(levels)) + ');</script><script>');
  const editor = makeServer().listeners('request')[0];
  const server = http.createServer((req, res) => {
    if (req.url !== '/demo') return editor(req, res);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(demo);
  });
  const directory = path.resolve(process.argv[2] || path.join(root, 'docs/levels/editor-v3-evidence'));
  const prefix = process.argv[3] || 'after';
  const width = Number(process.argv[4] || 1440);
  fs.mkdirSync(directory, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await browserSession(async ({ send, evaluate, errors }) => {
      const url = 'http://127.0.0.1:' + server.address().port;
      const workspace = { selected: 21, drafts: levels.map(base => [base.id, { base, extension: null }]) };
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.pathname === '/') {
        localStorage.setItem('canal-level-editor-v3-workspace-1',${JSON.stringify(JSON.stringify(workspace))});
      }` });
      const compared = [];
      for (const [variant, page] of [['demo', '/demo'], [prefix, '/']]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 1100, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: url + page });
        const title = variant === 'demo' ? '#title' : '#selection-title';
        await until(() => evaluate(`document.querySelector(${JSON.stringify(title)})?.textContent.includes('折岸菜畦') &&
          document.querySelectorAll('.mapgrid .cell,#board .cell').length === 36`), variant + ' level rendered');
        if (prefix !== 'before') {
          if (variant === 'demo') {
            await until(() => evaluate('getComputedStyle(document.getElementById("toast")).display === "none"'), 'prototype validation feedback settles');
          } else {
            await evaluate('document.getElementById("validate").click()');
            await until(() => evaluate('document.getElementById("verification").textContent.includes("3 星")'), 'same level verified');
            await evaluate('document.getElementById("propTab").click()');
          }
        }
        const metrics = await evaluate(`(() => {
          const selectors = {
            header:'.top, header', workspace:'.workspace, main', map:'.mapframe',
            cells:'.mapgrid .cell,#board .cell', queue:'.queuegrid,#queue', properties:'#properties'
          };
          const boxes = {};
          for(const [name, selector] of Object.entries(selectors)) {
            const el=document.querySelector(selector) || (name==='map' && document.getElementById('board'));
            if(el){const box=el.getBoundingClientRect();boxes[name]=[box.x,box.y,box.width,box.height];}
          }
          return { level:document.querySelector(${JSON.stringify(title)}).textContent, viewport:[innerWidth,innerHeight],
            columns:getComputedStyle(document.querySelector(selectors.workspace)).gridTemplateColumns,
            cells:document.querySelectorAll(selectors.cells).length, boxes };
        })()`);
        assert.match(metrics.level, /折岸菜畦/);
        assert.equal(metrics.cells, 36);
        compared.push(metrics);
        const filename = variant + (width === 1440 ? '' : '-' + width);
        fs.writeFileSync(path.join(directory, filename + '.json'), JSON.stringify(metrics, null, 2) + '\n');
        const frame = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(directory, filename + '.png'), Buffer.from(frame.data, 'base64'));
        if (prefix !== 'before' && width === 1440) {
          await evaluate('document.querySelector("#special [data-brush=source]").click()');
          await until(() => evaluate('document.querySelectorAll(".source.candidate").length > 0'), 'source positions highlighted');
          const water = await send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(directory, variant + '-water.png'), Buffer.from(water.data, 'base64'));
        }
      }
      if (prefix !== 'before') {
        assert.equal(compared[0].columns, compared[1].columns);
        for (const key of ['header', 'map', 'cells', 'queue', 'properties']) assert.deepEqual(compared[0].boxes[key], compared[1].boxes[key]);
      }
      assert.deepEqual(errors, []);
    });
  } finally {
    server.close();
  }
  console.log('PASS prototype/editor comparison with level 21 at ' + width + ' × 1100:', directory);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
