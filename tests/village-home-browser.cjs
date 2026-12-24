const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { run, shim, game, project } = require('./stage-one-browser.cjs');
const { LEVELS } = require('../game/shared/rules');

const before = process.argv.includes('--before');
const output = process.env.VILLAGE_TEST_OUTPUT || path.join(project, '阶段一验收', '村庄首页改版');
const locations = ['shop', 'levels', 'bag', 'rank'];

async function main() {
  fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH, headless:true});
  const errors = [], results = [];
  const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-CN'});
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    let frame, labels = [];
    CanvasRenderingContext2D.prototype.fillText = function(value,x,y,...rest) {
      if (this.canvas.parentElement === document.body) labels.push({value,x,y,width:this.measureText(value).width});
      return fillText.call(this,value,x,y,...rest);
    };
    Object.defineProperty(window,'v36',{
      get: () => frame,
      set(value) {
        frame = value;
        window.villageLabels = labels;
        labels = [];
      },
    });
  });
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>html,body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style>
    <body><script>(${shim.toString()})()</script><script src="/native.js"></script>`;
  await page.route('http://village.test/**', route => {
    const resource = decodeURIComponent(new URL(route.request().url()).pathname);
    if (resource === '/') return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if (resource === '/native.js') return route.fulfill({contentType:'application/javascript; charset=utf-8',body:run});
    if (resource.startsWith('/assets/') && !resource.includes('..')) return route.fulfill({path:path.join(game,resource.slice(1))});
    return route.fulfill({status:404});
  });
  const sees = overlay => page.waitForFunction(overlay => window.v36?.state.overlay === overlay, overlay);
  const getHits = () => page.evaluate(() => Object.fromEntries(v36.ui.hits.map(({action,b}) => [action,b])));
  async function checkHomeHeader(stars, width, safeTop, gold, settings) {
    const labels = await page.evaluate(() => window.villageLabels);
    const starLabel = labels.find(({value}) => value==='累计星数');
    assert.ok(starLabel && starLabel.y>=safeTop && starLabel.y<safeTop+50);
    const counts = labels.filter(({value}) => value===`${stars} / ${LEVELS.length*3}`);
    assert.equal(counts.length,1);
    assert.equal(counts[0].x,starLabel.x);
    assert.ok(counts[0].y>starLabel.y && counts[0].y<safeTop+50);
    assert.ok(labels.some(({value,x}) => value==='连通水渠，灌溉农田' && x===width/2));
    assert.ok(!labels.some(({value}) => /^★ \d+\/\d+$|^(水渠建造者|青禾村)$/.test(value)));
    const settingLabel = labels.find(({value}) => value==='设置');
    const walletLabel = labels.find(({value}) => value===String(gold));
    assert.ok(settingLabel && settingLabel.x>=settings.x+25 && settingLabel.x+settingLabel.width<=settings.x+settings.w-6);
    assert.equal(settingLabel.y,settings.y+settings.h/2);
    assert.ok(walletLabel && walletLabel.x<=settings.x-19, 'space between wallet and settings');
    assert.ok(walletLabel.x-walletLabel.width-26>=starLabel.x+starLabel.width+8, 'space between stars and wallet');
    return settingLabel;
  }
  async function tap(action) {
    const hit = (await getHits())[action];
    assert.ok(hit, action);
    await page.touchscreen.tap(hit.x+hit.w/2, hit.y+hit.h/2);
  }
  async function load(count, gold=count?220:0) {
    await page.evaluate(({count,gold}) => {
      const rewards = Array.from({length:count}, (_,i) => i+1);
      const bestByLevel = Object.fromEntries(rewards.map((id,i) => [id,{stars:i%4===0?3:2,score:700,standard:null}]));
      localStorage.setItem('canal-battle-v36-stage-one', JSON.stringify({
        rewards, bestByLevel, introSeen:count>0, gold, capacity:4, bag:count?['rotate','time',null,null]:[],
        gifted:['rotate','time','bomb'], reduceMotion:true,
      }));
    }, {count,gold});
    await page.reload();
    await sees('home');
  }
  try {
    await page.goto('http://village.test/');
    await sees('home');
    await load(12);
    const viewports = [[390,844,44,34],[320,568,0,0],[430,932,62,34],[520,900,32,22]];
    for (const [width,height,top,bottom] of viewports) {
      await page.evaluate(({top,bottom}) => {testInsets={top,bottom};}, {top,bottom});
      await page.setViewportSize({width,height});
      await page.evaluate(() => hostSignal('resize'));
      await page.waitForFunction(({width,bottom}) => v36.m.stage.w===width&&v36.m.safeBottom===bottom,{width,bottom});
      await page.screenshot({path:path.join(output,`${width}x${height}-${before?'before':'after'}.png`)});
      const hits = await getHits();
      results.push({width,height,top,bottom,hits});
      if (before) continue;
      const settingLabel = await checkHomeHeader(27,width,top,220,hits.settings);
      for (const label of [...locations,'settings','continue','preview','free-supply']) {
        const b = hits[label];
        assert.ok(b && b.w >= 40 && b.h >= 24, width+' '+label);
        assert.ok(b.x >= 0 && b.x+b.w <= width && b.y >= top && b.y+b.h <= height-bottom, width+' '+label);
      }
      const intersects = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
      for (const [i,a] of locations.entries()) {
        for (const b of [...locations.slice(i+1), 'free-supply','continue','preview']) {
          assert.equal(intersects(hits[a],hits[b]),false,`${width} ${a}/${b}`);
        }
      }
      assert.ok(hits.levels.y+hits.levels.h>=height*.67,width+' lower farm');
      assert.ok(hits.rank.y+hits.rank.h>=height*.67,width+' lower rank');
      if (width===390 || width===320) {
        for (const x of [hits.settings.x+16, settingLabel.x+settingLabel.width/2]) {
          await page.touchscreen.tap(x,settingLabel.y);
          await sees('settings');
          await tap('close');
          await sees('home');
        }
        for (const [action,overlay] of [['shop','shop'],['bag','bag'],['levels','levels'],['rank','rank'],['free-supply','free-supply']]) {
          await tap(action);
          await sees(overlay);
          await tap('close');
          await sees('home');
        }
      }
    }
    if (!before) {
      await load(5);
      const hits = await getHits();
      assert.ok(hits.shop&&hits.bag&&!hits.rank);
      await page.setViewportSize({width:320,height:568});
      await load(12,9876543);
      await checkHomeHeader(27,320,0,9876543,(await getHits()).settings);
      await load(0);
      const fresh = await getHits();
      assert.ok(fresh.levels&&!fresh.shop&&!fresh.bag&&!fresh.rank&&!fresh['free-supply']);
      await checkHomeHeader(0,320,0,0,fresh.settings);
      await page.screenshot({path:path.join(output,'fresh.png')});
      await tap('continue');
      await sees('intro');
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,before?'before.json':'after.json'),JSON.stringify(results,null,2));
    console.log(`${before?'Captured':'PASS'} ${results.length} responsive village states`);
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
