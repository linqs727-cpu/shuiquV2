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
  const context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true,locale:'zh-CN'});
  const page = await context.newPage();
  const device = await context.newCDPSession(page);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    let frame, labels = [], walletCoin, villageTitle, villageRaster;
    CanvasRenderingContext2D.prototype.fillText = function(value,x,y,...rest) {
      if (this.canvas.parentElement === document.body) labels.push({value,x,y,width:this.measureText(value).width});
      return fillText.call(this,value,x,y,...rest);
    };
    CanvasRenderingContext2D.prototype.drawImage = function(source,...args) {
      if(this.canvas.parentElement===document.body&&source instanceof HTMLCanvasElement&&args.length===4){
        const [x,y,w,h]=args;
        if(x===0&&y===0&&Math.abs(w-innerWidth)<1&&h>=innerHeight-.5){
          villageRaster={width:source.width,height:source.height};
        }
      }
      if (this.canvas.parentElement===document.body && source.src?.endsWith('/ui/icons/coin.png') && args.length===4) {
        const [x,y,w,h] = args;
        walletCoin = {x,y,w,h};
      }
      if (this.canvas.parentElement===document.body && source.src?.endsWith('/ui/village-title.png') && args.length===4) {
        const [x,y,w,h] = args;
        const scale=w/source.naturalWidth;
        villageTitle={left:x+101*scale,top:y+138*scale,width:1972*scale,height:456*h/source.naturalHeight};
      }
      return drawImage.call(this,source,...args);
    };
    Object.defineProperty(window,'v36',{
      get: () => frame,
      set(value) {
        frame = value;
        window.villageLabels = labels;
        window.walletCoin = walletCoin;
        window.villageTitle = villageTitle;
        window.villageRaster = villageRaster;
        labels = [];
        walletCoin = undefined;
        villageTitle = undefined;
        villageRaster = undefined;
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
    const {labels,coin,logo} = await page.evaluate(() => ({
      labels:window.villageLabels,coin:window.walletCoin,logo:window.villageTitle,
    }));
    const starLabel = labels.find(({value}) => value==='累计星数');
    assert.ok(starLabel && starLabel.y>=safeTop && starLabel.y<safeTop+50);
    const counts = labels.filter(({value}) => value===`${stars} / ${LEVELS.length*3}`);
    assert.equal(counts.length,1);
    assert.equal(counts[0].x,starLabel.x);
    assert.ok(counts[0].y>starLabel.y && counts[0].y<safeTop+50);
    const subtitle=labels.find(({value})=>value==='连通水渠，灌溉农田');
    assert.equal(subtitle?.x,width/2);
    assert.ok(!labels.some(({value})=>value==='水渠大作战'),'the logo replaces the text title');
    const narrow=width<=350;
    assert.ok(logo,'the village title PNG was drawn');
    assert.ok(Math.abs(logo.width-Math.min(narrow?212:270,Math.min(width,486)*(narrow?.66:.69)))<.01);
    assert.ok(Math.abs(logo.left+logo.width/2-width/2)<.01);
    assert.ok(logo.top>=settings.y+settings.h+7);
    assert.equal(subtitle.y,Math.round(logo.top+logo.height+(narrow?13:16)));
    assert.ok(!labels.some(({value}) => /^★ \d+\/\d+$|^(水渠建造者|青禾村)$/.test(value)));
    const settingLabel = labels.find(({value}) => value==='设置');
    const walletLabel = labels.find(({value}) => value===String(gold));
    assert.ok(settingLabel && settingLabel.x>=settings.x+25 && settingLabel.x+settingLabel.width<=settings.x+settings.w-6);
    assert.equal(settingLabel.y,settings.y+settings.h/2);
    assert.ok(walletLabel && walletLabel.x<=settings.x-19, 'space between wallet and settings');
    assert.ok(coin && coin.x-9>=starLabel.x+starLabel.width+8, 'space between stars and wallet');
    const coinGap = walletLabel.x-walletLabel.width-coin.x-coin.w;
    assert.ok(coinGap>=3 && coinGap<=6, `wallet icon-to-number spacing is ${coinGap}`);
    assert.equal(coin.y+coin.h/2,walletLabel.y);
    return settingLabel;
  }
  async function tap(action, detail) {
    const hit = detail === undefined ? (await getHits())[action] : await page.evaluate(({action,detail}) =>
      v36.ui.hits.find(hit => hit.action===action && hit.detail===detail)?.b, {action,detail});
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
  async function checkPreview(width, expectedIndex) {
    await tap('preview');
    await sees('preview');
    const { labels, box, index } = await page.evaluate(() => ({
      labels:window.villageLabels, box:v36.ui.scrollBox, index:v36.state.previewIndex,
    }));
    assert.equal(index,expectedIndex);
    assert.ok(labels.some(label => label.value==='地形预览'));
    assert.ok(!labels.some(label => label.value.includes('青禾村')));
    const mapName = labels.find(label => label.value===`第 ${String(index+1).padStart(2,'0')} 关  ${LEVELS[index].name}`);
    assert.ok(mapName && mapName.y>=box.y && mapName.y<box.y+box.h);
    assert.ok(labels.some(label => label.value==='水源' && label.y>mapName.y && label.y<box.y+box.h));
    const challenge = labels.find(label => label.value.startsWith('三星挑战 · '));
    const firstButton = labels.find(label => label.value==='01');
    assert.ok(challenge && firstButton && challenge.y>mapName.y && firstButton.y>challenge.y && firstButton.y<box.y+box.h);
    await page.screenshot({path:path.join(output,`preview-${width}.png`)});

    const x=box.x+box.w/2, bottom=box.y+box.h-8;
    for(let step=0; step<4; step++) {
      if(await page.evaluate(() => v36.state.modalScroll>=v36.ui.scrollLimit)) break;
      await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:bottom}]});
      await device.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:box.y+8}]});
      await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    const finalRow = await page.evaluate(() => ({
      labels:window.villageLabels, hits:v36.ui.hits, atEnd:v36.state.modalScroll>=v36.ui.scrollLimit,
    }));
    assert.ok(finalRow.atEnd, 'last map row accessible by scrolling');
    assert.ok(finalRow.labels.some(label => label.value==='50' && label.y>=box.y && label.y<box.y+box.h));
    assert.equal(finalRow.hits.some(hit => hit.action==='preview-level' && hit.detail===49),expectedIndex===49);
    if(expectedIndex===49) {
      await tap('preview-level',48);
      await page.waitForFunction(() => v36.state.previewIndex===48 && v36.state.modalScroll===0);
      await tap('preview-level',49);
      await page.waitForFunction(() => v36.state.previewIndex===49 && v36.state.modalScroll===0);
    }
    await tap('close');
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
      const raster=await page.evaluate(() => window.villageRaster);
      assert.ok(raster&&raster.width>=width*3&&raster.height>=height*3,width+' high-density village backdrop');
      const settingLabel = await checkHomeHeader(27,width,top,220,hits.settings);
      assert.ok(hits['daily-chest']);
      for (const label of [...locations,'settings','continue','preview']) {
        const b = hits[label];
        assert.ok(b && b.w >= 40 && b.h >= 24, width+' '+label);
        assert.ok(b.x >= 0 && b.x+b.w <= width && b.y >= top && b.y+b.h <= height-bottom, width+' '+label);
      }
      const intersects = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
      const interactiveLocations=[...locations,'daily-chest'];
      for (const [i,a] of interactiveLocations.entries()) {
        for (const b of [...interactiveLocations.slice(i+1),'continue','preview']) {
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
        if(width===390) await checkPreview(width,12);
        for (const action of locations) {
          await tap(action);
          await sees(action);
          assert.ok(!(await page.evaluate(() => window.villageLabels)).some(({value}) => value.includes('广告')));
          await tap('close');
          await sees('home');
        }
      }
    }
    if (!before) {
      await page.setViewportSize({width:390,height:844});
      await load(5);
      const hits = await getHits();
      assert.ok(hits.shop&&hits.bag&&hits.rank);
      await tap('continue');await sees('shop');
      await tap('shop-continue');await sees('prepare');
      await tap('prep-start');await sees('lesson');await tap('lesson');await sees('');
      for (const remaining of [2,1]) {
        await tap('flow');await sees('revive');
        const labels = await page.evaluate(() => window.villageLabels);
        assert.ok(labels.some(({value}) => value===`这局还能免费复活 ${remaining} / 2 次`));
        assert.ok(!labels.some(({value}) => value.includes('广告')));
        if(remaining===2) await page.screenshot({path:path.join(output,'free-revive.png')});
        await tap('revive-free');
        if(remaining===2){await sees('lesson');await tap('lesson');}
        await sees('');await tap('repair-finish');
      }
      await tap('flow');await sees('result');
      assert.equal(await page.evaluate(() => v36.state.round.revives),2);
      assert.ok(!(await getHits()).supply);
      await page.setViewportSize({width:320,height:568});
      await load(12,9876543);
      await checkHomeHeader(27,320,0,9876543,(await getHits()).settings);
      await load(49);
      await checkPreview(320,49);
      await load(0);
      const fresh = await getHits();
      assert.ok(fresh.levels&&!fresh.shop&&!fresh.bag&&fresh.rank&&!fresh['daily-chest']);
      await checkHomeHeader(0,320,0,0,fresh.settings);
      const lockedLabels = await page.evaluate(() => window.villageLabels);
      for(const name of ['杂货铺','仓库','免费领取']) {
        const label = lockedLabels.find(({value}) => value===name);
        assert.ok(label, name);
        await page.touchscreen.tap(label.x+label.width/2,label.y);
        assert.equal(await page.evaluate(() => v36.state.overlay),'home');
      }
      await page.screenshot({path:path.join(output,'fresh.png')});
      await tap('rank');
      await sees('rank');
      await tap('close');
      await sees('home');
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
