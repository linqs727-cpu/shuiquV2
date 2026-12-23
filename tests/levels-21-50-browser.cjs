const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { browserSession, until } = require('./level-editor-browser.cjs');
const { buildPreview } = require('../tools/level-development/build-preview.cjs');
const candidates = require('../tools/level-development/levels_21_50.json');
const proofs = require('../tools/level-development/level_proofs.json');

function realBrowserHarness(project) {
  // Use the existing app importer and wx shim with the 50-level preview root.
  const filename = path.join(__dirname, 'stage-one-browser.cjs');
  const script = fs.readFileSync(filename, 'utf8').replace(
    "const game = path.join(project, 'game');", 'const game = process.env.CANAL_HARNESS_GAME;',
  );
  const read = vm.runInThisContext('(function(require,module,__dirname,process){' + script + '\n})', { filename });
  const harness = { exports: {} };
  read(name => name === 'playwright' ? {} : require(name), harness, __dirname,
    { env: { CANAL_HARNESS_GAME: project } });
  return harness.exports;
}

async function main() {
  const preview = buildPreview();
  const { run, shim } = realBrowserHarness(preview);
  const gamePage = (id) => {
    const rewards = Array.from({ length: id - 1 }, (_, i) => i + 1);
    const fixture = { rewards, reduceMotion: true, introSeen: true, soundEnabled: false,
      effectsEnabled: false, villagersEnabled: false, ambienceEnabled: false, musicEnabled: false };
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>html,body{padding:0;margin:0;overflow:hidden}canvas{display:block;touch-action:none}</style><body>
      <script>
        window.canalErrors = [];
        window.addEventListener('error', event => canalErrors.push(event.message));
        const report = console.error.bind(console);
        console.error = (...args) => { canalErrors.push(args.map(String).join(' ')); report(...args); };
        (${shim})();
        localStorage.setItem('canal-battle-v36-stage-one',${JSON.stringify(JSON.stringify(fixture))});
        const paint = CanvasRenderingContext2D.prototype.fillText;
        window.canalLabels = [];
        CanvasRenderingContext2D.prototype.fillText = function(value,x,y,...args) {
          if (this.canvas === document.querySelector('canvas') && /^(水源|奖池|北田|南田|上田|下田|东泉|西岸|南圃|西谷|东谷|南谷)$/.test(value)) {
            const p=this.getTransform().transformPoint({x,y});
            if (canalLabels.length < 1500) canalLabels.push({value,x:p.x,y:p.y});
          }
          return paint.call(this,value,x,y,...args);
        };
      </script><script src="/game.bundle.js"></script>`;
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(gamePage(Number(url.searchParams.get('id'))));
    }
    if (url.pathname === '/game.bundle.js') {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      return res.end(run);
    }
    if (url.pathname.startsWith('/assets/')) {
      const file = path.resolve(preview, '.' + decodeURIComponent(url.pathname));
      const relative = path.relative(preview, file);
      if (relative.startsWith('assets' + path.sep) && fs.existsSync(file)) {
        if (path.extname(file) === '.png') res.setHeader('Content-Type', 'image/png');
        return fs.createReadStream(file).pipe(res);
      }
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const results = [];
  try {
    await browserSession(async ({ send, evaluate, errors }) => {
      const root = 'http://127.0.0.1:' + server.address().port;
      async function tapPoint(point) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      async function tap(action) {
        const hit = await until(() => evaluate(`(() => {
          const hit=window.v36?.ui.hits.find(item=>item.action===${JSON.stringify(action)});
          return hit && { x: hit.b.x+hit.b.w/2, y: hit.b.y+hit.b.h/2 };
        })()`), action).catch(async error => {
          throw new Error(error.message + ' ' + JSON.stringify(await evaluate(`({
            errors: window.canalErrors, overlay: window.v36?.state.overlay, hits: window.v36?.ui.hits.map(hit=>hit.action)
          })`)));
        });
        await tapPoint(hit);
      }
      for (const id of [21, 22, 27, 34, 38, 43, 47, 50]) {
        const w = id >= 43 ? 360 : 390;
        const h = id >= 43 ? 667 : 844;
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        await send('Page.navigate', { url: root + '/?id=' + id });
        await tap('continue');
        await tap('shop-continue');
        await tap('prep-start');
        await until(() => evaluate('window.v36?.state.round?.level.id === ' + id +
          ' && !window.v36.state.overlay && window.v36.ui.cells.length > 0'), 'active level ' + id);
        const expected = candidates.find(level => level.id === id);
        const snapshot = await evaluate(`(() => {
          const {state:{round},ui}=v36;
          return { cells:ui.cells.length, queue:round.queue.slice(0,4), total:round.total, remaining:round.remaining,
            labels:[...new Map(canalLabels.map(label=>[JSON.stringify(label),label])).values()] };
        })()`);
        assert.deepEqual(snapshot.queue, expected.materialQueue.slice(0, 4));
        assert.equal(snapshot.remaining, expected.timeLimitSeconds);
        assert.ok(snapshot.labels.some(label => label.value === '水源'));
        if (expected.bonusRow != null) assert.ok(snapshot.labels.some(label => label.value === '奖池'));
        for (const label of snapshot.labels) assert.ok(label.x > 0 && label.y > 0 && label.x < w && label.y < h);
        const first = proofs.find(proof => proof.id === id).actions[0];
        const cell = first.row + ',' + first.col;
        const point = await evaluate(`(() => {
          const { b } = v36.ui.cells.find(hit=>hit.id===${JSON.stringify(cell)});
          return {x:b.x+b.w/2,y:b.y+b.h/2};
        })()`);
        await tapPoint(point);
        await until(() => evaluate(`v36.state.round.pipes[${JSON.stringify(cell)}]?.mask === ${first.mask}`), 'place ' + id);
        results.push({ id, viewport: [w, h], touched: cell, mask: first.mask, ...snapshot });
        if (id === 47 && process.argv[3]) {
          const frame = await send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(process.argv[3], Buffer.from(frame.data, 'base64'));
        }
        const inView = () => evaluate(`['hand','flow'].every(action=>v36.ui.hits.some(hit=>
          hit.action===action && hit.b.y+hit.b.h/2>0 && hit.b.y+hit.b.h/2<innerHeight))`);
        if (!await inView()) {
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: w - 12, y: h - 22 }] });
          await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: w - 12, y: h - 260 }] });
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        await until(inView, 'hand and flow visible after scroll ' + id);
        await tap('hand');
        await until(() => evaluate('v36.state.speech.includes("当前")'), 'hand interaction ' + id);
        results.at(-1).handAndFlowAccessible = true;
      }
      assert.deepEqual(errors, []);
    });
  } finally {
    server.close();
  }
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(results, null, 2) + '\n');
  console.log('PASS Edge wx shim: actual Canvas layout, map labels and browser touch on eight 6×6–8×8 maps.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
