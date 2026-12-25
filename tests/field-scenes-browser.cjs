const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { game, run, shim } = require('./stage-one-browser.cjs');
const { LEVELS, key, levelTerrain } = require('../game/shared/rules');

const output = process.env.V36_FIELD_SCENES_OUTPUT;
const baseline = process.env.V36_FIELD_ART_BASELINE;
const baselineDirectory = process.env.V36_FIELD_SCENES_BASELINE;
const origin = 'http://field-scenes.test';

async function main() {
  if (!output) throw new Error('Set V36_FIELD_SCENES_OUTPUT to the screenshot directory');
  fs.mkdirSync(output, { recursive:true });
  const versions = { after:run };
  if (baselineDirectory||baseline) {
    const modules=baselineDirectory?['art.js','field-scenery.js']:['art.js'];
    versions.before=run;
    for(const file of modules){
      const current=fs.readFileSync(path.join(game,'scenes',file),'utf8');
      const original=fs.readFileSync(baselineDirectory?path.join(baselineDirectory,file):baseline,'utf8');
      assert.ok(versions.before.includes(current),file+' must be present in the browser bundle');
      versions.before=versions.before.replace(current,()=>original);
    }
    assert.notEqual(versions.before,run,'at least one scene module should differ from the baseline');
  }
  const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, headless:true });
  const page = await browser.newPage({ viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-CN' });
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.route(origin+'/**', route => {
    const url = new URL(route.request().url());
    const name = decodeURIComponent(url.pathname);
    if (name==='/') return route.fulfill({contentType:'text/html; charset=utf-8',body:
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
       <style>html,body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style>
       <body><script>(${shim.toString()})();localStorage.setItem('canal-battle-v36-stage-one',
       JSON.stringify({introSeen:true,reduceMotion:true,soundEnabled:false}));</script>
       <script src="/native.js?${url.searchParams.get('version')}"></script>`});
    if (name==='/native.js') return route.fulfill({contentType:'application/javascript',body:versions[url.search.slice(1)]});
    if (name.startsWith('/assets/')&&!name.includes('..')) return route.fulfill({path:path.join(game,name.slice(1))});
    return route.fulfill({status:404});
  });
  const reports = {};

  async function touch(action) {
    const hit = await page.waitForFunction(action => window.v36?.ui.hits.find(hit => hit.action===action)?.b,action);
    const {x,y,w,h} = await hit.jsonValue();
    await hit.dispose();
    await page.touchscreen.tap(x+w/2,y+h/2);
  }

  try {
    for (const version of Object.keys(versions)) {
      const directory = path.join(output,version);
      fs.mkdirSync(directory,{recursive:true});
      reports[version] = [];
      await page.goto(origin+'/?version='+version);
      await page.waitForFunction(() => window.v36?.state.overlay==='home');
      for (const level of LEVELS) {
        await page.evaluate(id => {
          const {state}=v36;
          state.round=null;
          state.home=true;
          state.overlay='home';
          state.profile.rewards=Array.from({length:id-1},(_,i)=>i+1);
          state.profile.cleared=id>1;
          state.profile.unlocked=id-1;
        },level.id);
        await touch('continue');
        if (await page.evaluate(() => v36.state.overlay==='shop')) {
          await touch('shop-continue');
          await touch('prep-start');
        }
        if (await page.evaluate(() => v36.state.overlay==='lesson')) await touch('lesson');
        await page.waitForFunction(id => v36.state.round?.level.id===id&&!v36.state.overlay&&v36.ui.cells.length>0,level.id);

        const scene = await page.evaluate(() => {
          const {state:{round},ui,m}=v36;
          const ctx=document.querySelector('canvas').getContext('2d');
          const digest=(box,inset=0) => {
            const x=Math.ceil(box.x)+inset,y=Math.ceil(box.y)+inset;
            const width=Math.floor(box.x+box.w)-inset-x,height=Math.floor(box.y+box.h)-inset-y;
            const {data}=ctx.getImageData(x,y,width,height);
            let value=2166136261;
            for(const byte of data)value=Math.imul(value^byte,16777619);
            return value>>>0;
          };
          const cells=ui.cells.filter(({id})=>round.terrain[id]!=='void');
          return {
            scene:m.scene, cells:cells.map(({id,b})=>({id,b,terrain:round.terrain[id]||'field',pixels:digest(b,3)})),
            playableHits:ui.hits.filter(({action})=>action==='cell').map(({detail})=>detail.cell),
            sceneDigest:digest(m.scene),
          };
        });
        const terrain = levelTerrain(level,false);
        const expected=Array.from({length:level.n**2},(_,i)=>key(Math.floor(i/level.n),i%level.n));
        assert.deepEqual(scene.playableHits,expected.filter(id=>terrain[id]!=='void'),`level ${level.id} touch targets`);
        assert.ok(scene.scene.y>=0&&scene.scene.y+scene.scene.h<=844,`level ${level.id} scene fits the screenshot`);
        assert.ok(scene.cells.every(({b})=>b.x>=scene.scene.x&&b.y>=scene.scene.y&&b.y+b.h<=scene.scene.y+scene.scene.h));
        const file = String(level.id).padStart(2,'0')+'.png';
        await page.screenshot({path:path.join(directory,file)});
        reports[version].push({id:level.id,name:level.name,biome:level.biome,file,...scene});
      }
    }
    assert.deepEqual(errors,[]);
    if (reports.before) {
      for (const [index,after] of reports.after.entries()) {
        const before=reports.before[index];
        assert.deepEqual(after.playableHits,before.playableHits,`level ${after.id} input mask`);
        const geometry=({id,b,terrain})=>({id,b,terrain});
        assert.deepEqual(after.cells.map(geometry),before.cells.map(geometry),`level ${after.id} cell geometry and terrain`);
        for(const [cellIndex,cell] of after.cells.entries()){
          if(!baselineDirectory&&cell.terrain==='house')assert.notEqual(cell.pixels,before.cells[cellIndex].pixels,`level ${after.id} house artwork changed`);
          else assert.equal(cell.pixels,before.cells[cellIndex].pixels,`level ${after.id} cell ${cell.id} artwork preserved`);
        }
        assert.notEqual(after.sceneDigest,before.sceneDigest,`level ${after.id} scenery changed`);
      }
    }
    fs.writeFileSync(path.join(output,'场景验证.json'),JSON.stringify(reports,null,2)+'\n');
    const pixelCheck=baselineDirectory?', all playable cell pixels preserved':baseline?', cell pixels preserved outside the rebuilt house artwork':'';
    console.log(`PASS ${reports.after.length} level screenshots and touch layouts${pixelCheck}`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode=1; });
