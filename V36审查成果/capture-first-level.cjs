// Supplemental browser-only evidence. Run with Playwright on NODE_PATH.
// The sole input application is the unmodified V36 HTML.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error('Pass the original V36_Demo.html path.');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
  });
  const output = path.join(__dirname, '首关补充证据');
  await fs.mkdir(output, { recursive: true });
  const problems = [];
  const report = { chromium: browser.version(), viewport: [390, 844], dpr: 1, problems, checks: [] };
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    page.on('pageerror', error => problems.push(String(error)));
    await page.addInitScript(() => {
      const create = AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor = function (...args) {
        const compressor = create.apply(this, args);
        if (window.auditAudio) return compressor;
        const tap = this.createMediaStreamDestination();
        compressor.connect(tap);
        const recorder = new MediaRecorder(tap.stream, { mimeType: 'audio/webm;codecs=opus' });
        const data = [];
        const recorded = new Promise(resolve => {
          recorder.ondataavailable = event => data.push(event.data);
          recorder.onstop = () => resolve(new Blob(data, { type: recorder.mimeType }));
        });
        window.auditAudio = {
          startedAt: performance.now(),
          format: recorder.mimeType,
          sampleRate: this.sampleRate,
          async stop() {
            recorder.stop();
            const blob = await recorded;
            const decoded = await new AudioContext().decodeAudioData(await blob.arrayBuffer());
            let peak = 0;
            let sum = 0;
            for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
              for (const sample of decoded.getChannelData(channel)) {
                peak = Math.max(peak, Math.abs(sample));
                sum += sample * sample;
              }
            }
            const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
            return {
              bytes, duration: decoded.duration, channels: decoded.numberOfChannels, peak,
              rms: Math.sqrt(sum / (decoded.length * decoded.numberOfChannels)),
            };
          },
        };
        recorder.start();
        return compressor;
      };
    });
    await page.goto(pathToFileURL(path.resolve(source)).href);
    await page.locator('#homeContinue').waitFor();
    await page.evaluate(() => {
      window.auditEvents = [];
      for (const method of ['play', 'startWater', 'stopWater', 'villagers', 'sprout']) {
        const original = SFX[method];
        SFX[method] = function (...args) {
          auditEvents.push({ t: performance.now(), method, args });
          return original.apply(this, args);
        };
      }
    });
    const cdp = await context.newCDPSession(page);
    const frames = [];
    let recording = true;
    cdp.on('Page.screencastFrame', async frame => {
      if (recording) frames.push({ t: frame.metadata.timestamp, data: frame.data });
      await cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', {
      format: 'jpeg', quality: 90, maxWidth: 390, maxHeight: 844, everyNthFrame: 1,
    });
    const pause = ms => page.waitForTimeout(ms);
    const tap = selector => page.locator(selector).tap({ timeout: 4000 });
    const cell = key => '.cellbtn[data-k="' + key + '"]';
    const mark = async label => {
      report.checks.push(await page.evaluate(label => ({
        label, t: performance.now(), overlay: overlayType, level: S.level.id, remaining: S.remaining,
        discards: S.discardUsed, queueLength: S.queue.length, placed: Object.keys(S.pipes).length,
        result: S.result && {
          irrigated: S.result.cnt, target: S.result.total, stars: S.result.stars,
          points: S.result.points, gold: S.result.gold, committed: S.result.committed,
        },
      }), label));
    };
    const shot = name => page.screenshot({ path: path.join(output, name + '.png') });
    await pause(350);
    await tap('#homeContinue');
    await pause(750);
    await tap('#storyStart');
    await mark('first lesson opened');
    const time = await page.evaluate(() => S.remaining);
    await pause(550);
    assert.equal(await page.evaluate(() => S.remaining), time);
    await tap('#v35LessonOK');
    await pause(550);
    const route = await page.evaluate(() => S.tutorialRoute.slice());
    const from = await page.locator('#currentSlot').boundingBox();
    const to = await page.locator(cell(route[0])).boundingBox();
    const point = rect => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    const start = point(from);
    const end = point(to);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let i = 1; i <= 9; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: start.x + (end.x - start.x) * i / 9, y: start.y + (end.y - start.y) * i / 9 }],
      });
      await pause(29);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.locator('#v35LessonOK').waitFor();
    assert.equal(await page.evaluate(k => S.pipes[k]?.source, route[0]), 'hand');
    await mark('touch drag placed first pipe');
    await pause(550);
    await tap('#v35LessonOK');
    await tap(cell(route[0]));
    assert.equal(await page.evaluate(() => Object.keys(S.pipes).length), 0);
    await mark('second tap returned the piece');
    await pause(400);
    for (const key of route) {
      await tap(cell(key));
      await pause(145);
      if (await page.locator('#v35LessonOK').isVisible()) {
        await mark('flow lesson opened');
        await pause(550);
        await tap('#v35LessonOK');
      }
    }
    await tap('#helpButton');
    await mark('help opened');
    const remaining = await page.evaluate(() => S.remaining);
    await pause(600);
    assert.equal(await page.evaluate(() => S.remaining), remaining);
    await tap('#helpOK');
    await pause(350);
    await tap('#flowButton');
    await mark('flow started');
    report.flow = await page.evaluate(() => {
      const { lead, step, fill, harvestAt, harvestHold, duration } = S.flowVisual;
      return { lead, step, fill, harvestAt, harvestHold, duration };
    });
    await page.locator('#retry').waitFor();
    await pause(1550);
    await mark('natural completion');
    assert.equal(await page.evaluate(() => S.result.stars), 3);
    assert.equal(await page.evaluate(() => S.result.cnt), 12);
    const wallet = await page.evaluate(() => P.gold);
    await tap('#closeModal');
    await page.locator('#homeContinue').waitFor();
    await shot('10_首通后村庄');
    assert.equal(await page.evaluate(() => P.gold), wallet);
    await pause(550);
    recording = false;
    await cdp.send('Page.stopScreencast');
    const audio = await page.evaluate(() => auditAudio.stop());
    const { bytes, ...metrics } = audio;
    await fs.writeFile(path.join(output, 'V36_首关浏览器混音.webm'), Buffer.from(bytes));
    report.audio = {
      ...metrics, ...await page.evaluate(() => ({
        startedAt: auditAudio.startedAt, format: auditAudio.format, sampleRate: auditAudio.sampleRate,
      })),
      note: 'Chrome Web Audio master compressor output, recorded via a parallel MediaStream, Opus encoded.',
    };
    assert.ok(metrics.peak > 0.01 && metrics.rms > 0.001);
    report.audioEvents = await page.evaluate(() => auditEvents.slice());

    // The remaining cases preserve the same original rules and use only UI actions.
    await page.reload();
    await page.locator('#homeContinue').waitFor();
    await tap('#homeLevels');
    await tap('[data-level="0"]');
    await page.locator('#discardButton:not([disabled])').waitFor();
    await tap('#discardButton');
    assert.equal(await page.evaluate(() => S.discardUsed), 1);
    await shot('11_首关弃件后');
    await mark('discard advanced the queue');
    await tap('#flowButton');
    await tap('#flowButton');
    await page.locator('#retry').waitFor();
    await pause(1200);
    await shot('12_首关失败');
    await mark('flow skipped to failed settlement');
    assert.equal(await page.evaluate(() => S.result.stars), 0);
    assert.equal(await page.evaluate(() => P.gold), wallet);
    assert.equal(await page.locator('.result-field-preview').count(), 0);
    for (const [count, stars] of [[8, 1], [10, 2]]) {
      await tap('#retry');
      for (const key of route.slice(0, count)) await tap(cell(key));
      await tap('#flowButton');
      await tap('#flowButton');
      await page.locator('#retry').waitFor();
      await pause(1200);
      assert.equal(await page.evaluate(() => S.result.stars), stars);
      assert.equal(await page.evaluate(() => S.result.gold), 0);
      await mark('repeat clear with ' + stars + ' star(s)');
      await shot('13_首关复耕_' + stars + '星');
    }
    assert.equal(await page.evaluate(() => P.gold), wallet);
    await page.setViewportSize({ width: 320, height: 568 });
    await pause(400);
    const footer = await page.locator('.result-actions').boundingBox();
    report.shortScreen = { viewport: [320, 568], footer, fullyVisible: footer.y + footer.height <= 568 };
    await shot('14_短屏结算');
    await page.setViewportSize({ width: 390, height: 844 });
    await tap('#next');
    await page.locator('#v35LessonOK').waitFor();
    assert.equal(await page.evaluate(() => S.level.id), 2);
    await mark('next entered level 2');
    await shot('15_下一关边界');
    assert.deepEqual(problems, []);
    await fs.writeFile(path.join(output, '首关补充测试.json'), JSON.stringify(report, null, 2));

    // Encode the actual CDP screenshots on their observed time axis using Chrome.
    const encoder = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const clip = await encoder.evaluate(async frames => {
      const canvas = document.createElement('canvas');
      canvas.width = 390;
      canvas.height = 844;
      document.body.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      const pictures = await Promise.all(frames.map(frame =>
        createImageBitmap(new Blob([Uint8Array.from(atob(frame.data), c => c.charCodeAt(0))], { type: 'image/jpeg' }))));
      ctx.drawImage(pictures[0], 0, 0, 390, 844);
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 3000000 });
      const chunks = [];
      recorder.ondataavailable = event => chunks.push(event.data);
      const done = new Promise(resolve => { recorder.onstop = resolve; });
      recorder.start(1000);
      const start = performance.now();
      const base = frames[0].t;
      let i = 0;
      await new Promise(resolve => {
        function draw(now) {
          while (i + 1 < frames.length && (frames[i + 1].t - base) * 1000 <= now - start) i++;
          ctx.drawImage(pictures[i], 0, 0, 390, 844);
          if (i + 1 < frames.length || now - start < (frames[i].t - base) * 1000 + 250) requestAnimationFrame(draw);
          else resolve();
        }
        requestAnimationFrame(draw);
      });
      recorder.stop();
      await done;
      return Array.from(new Uint8Array(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer()));
    }, frames);
    await fs.writeFile(path.join(output, 'V36_首关操作动效_无声.webm'), Buffer.from(clip));
    report.recording = { frames: frames.length, bytes: clip.length };
    await fs.writeFile(path.join(output, '首关补充测试.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ browser: report.chromium, checks: report.checks.length, audio: report.audio, video: report.recording }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
