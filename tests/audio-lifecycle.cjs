const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createSound } = require('../game/audio/original');
const { createWechat } = require('../game/platform/wechat');

const flush = () => new Promise(resolve => setImmediate(resolve));
const noop = () => {};

function context({ compressor = true, state = 'running', blockedFirstResume = false } = {}) {
  const param = () => ({
    value: 1, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop,
    setTargetAtTime: noop, cancelScheduledValues: noop,
  });
  const started = [], stopped = [];
  const node = () => ({
    connect(target) { this.output = target; },
    disconnect() { this.output = null; },
    start() { started.push(this); },
    stop() { stopped.push(this); },
  });
  const destination = node();
  let resumeCount = 0;
  const audio = {
    destination, sampleRate: 44100, currentTime: 1, state, started, stopped,
    gains: [],
    close() { this.closed = true; },
    get resumeCount() { return resumeCount; },
    resume() {
      resumeCount++;
      if (blockedFirstResume && resumeCount === 1) return new Promise(() => {});
      this.state = 'running';
      return Promise.resolve();
    },
    createGain() { const gain = { ...node(), gain: param() }; this.gains.push(gain); return gain; },
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createOscillator: () => ({ ...node(), frequency: param() }),
    createBufferSource: node,
    createBuffer: (channels, length) => {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    },
    decodeAudioData(bytes, resolve) { resolve({ duration: 51.2 }); },
  };
  if (compressor) audio.createDynamicsCompressor = () => ({
    ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
  });
  return audio;
}

function fixture(makeContext) {
  const view = { home: false, hidden: false, overlay: '', round: { level: { id: 1 } } };
  const settings = { ambienceEnabled: false };
  const reports = [];
  const sound = createSound({
    now: () => 1000,
    createAudioContext: makeContext,
    report: scope => reports.push(scope),
    async readBinary(file) {
      return Uint8Array.from(fs.readFileSync(path.join(__dirname, '../game', file))).buffer;
    },
  }, () => view, settings);
  return { sound, view, settings, reports };
}

async function main() {
  const native = context({ compressor: false });
  let created = 0;
  const { sound, settings, view, reports } = fixture(() => { created++; return native; });
  sound.restore();
  assert.equal(created, 0, 'foreground cannot initialize audio before a touch');
  sound.unlock();
  sound.play('click');
  await flush();
  assert.equal(native.gains[0].output, native.destination, 'missing compressor still connects the full mixer');
  assert.ok(native.started.some(n => n.frequency), 'click oscillators reach the mixer');
  const music = () => native.started.filter(n => n.loop && n.loopEnd === 51.2);
  assert.equal(music().length, 1);
  assert.deepEqual(reports, ['audio limiter unavailable']);

  sound.interruption(true);
  const before = native.started.length;
  native.state = 'interrupted';
  sound.unlock(true);
  sound.play('win');
  assert.equal(native.started.length, before, 'system interruption holds playback');
  assert.equal(native.resumeCount, 0);
  sound.interruption(false);
  await flush();
  assert.equal(native.resumeCount, 1);
  assert.equal(music().length, 2, 'interruption end resumes exactly one BGM loop');
  assert.ok(native.stopped.includes(music()[0]));

  view.hidden = true;
  sound.halt();
  native.state = 'suspended';
  sound.restore();
  assert.equal(native.resumeCount, 1, 'cannot resume while hidden');
  view.hidden = false;
  sound.restore();
  await flush();
  assert.equal(native.resumeCount, 2);
  assert.equal(music().length, 3);

  settings.soundEnabled = false;
  sound.applySetting();
  const mutedCount = native.started.length;
  sound.restore();
  sound.play('win');
  assert.equal(native.started.length, mutedCount, 'audio lifecycle respects the in-game mute switch');

  const gated = context({ state: 'suspended', blockedFirstResume: true });
  const touch = fixture(() => gated);
  touch.sound.unlock();
  assert.equal(gated.resumeCount, 1);
  touch.sound.unlock(true);
  touch.sound.play('click');
  await flush();
  assert.equal(gated.resumeCount, 2, 'touch end can recover an unresolved resume from touch start');
  assert.ok(gated.started.some(n => n.frequency));
  assert.equal(gated.started.filter(n => n.loop).length, 1);

  const nativeDefault = context({ state: 'default' });
  const firstUse = fixture(() => nativeDefault);
  firstUse.sound.unlock();
  firstUse.sound.play('click');
  await flush();
  assert.equal(nativeDefault.state, 'running', 'WeChat starts in default until explicitly resumed');
  assert.equal(nativeDefault.resumeCount, 1);
  assert.ok(nativeDefault.started.some(n => n.frequency));
  assert.ok(nativeDefault.started.some(n => n.loop));

  const running = context();
  const gesture = fixture(() => running);
  gesture.sound.unlock();
  assert.equal(running.resumeCount, 0);
  gesture.sound.unlock(true);
  await flush();
  gesture.sound.unlock(true);
  assert.equal(running.resumeCount, 1, 'a running context is explicitly resumed on the first gesture');

  const noNoise = context();
  noNoise.createBuffer = () => { throw new Error('PCM allocation unavailable'); };
  const degraded = fixture(() => noNoise);
  degraded.sound.unlock(true);
  degraded.sound.play('click');
  await flush();
  assert.deepEqual(degraded.reports, ['audio effects buffer']);
  assert.ok(noNoise.started.some(n => n.frequency), 'click tone still plays without the noise layer');
  assert.ok(noNoise.started.some(n => n.loop), 'BGM still plays without the noise layer');
  assert.ok(degraded.sound.openingMixer(), 'the opening mixer is independent of the noise buffer');

  const broken = context(), replacement = context();
  broken.createGain = () => { throw new Error('native graph unavailable'); };
  let attempts = 0;
  const retry = fixture(() => attempts++ === 0 ? broken : replacement);
  retry.sound.unlock();
  assert.equal(broken.closed, true);
  retry.sound.unlock(true);
  retry.sound.play('click');
  assert.ok(replacement.started.some(n => n.frequency), 'a partial graph does not permanently mute later attempts');

  const listeners = {};
  const host = createWechat({
    createCanvas: () => ({}),
    onTouchStart: noop, onTouchMove: noop, onTouchEnd: noop, onTouchCancel: noop,
    onHide: listener => { listeners.hide = listener; },
    onShow: listener => { listeners.show = listener; },
    onAudioInterruptionBegin: listener => { listeners.begin = listener; },
    onAudioInterruptionEnd: listener => { listeners.end = listener; },
  });
  const events = [];
  host.events({
    visibility: value => events.push(['app hidden', value]),
    audioInterruption: value => events.push(['audio interrupted', value]),
  });
  listeners.begin(); listeners.hide(); listeners.end(); listeners.show();
  assert.deepEqual(events, [['audio interrupted', true], ['app hidden', true],
    ['audio interrupted', false], ['app hidden', false]]);
  console.log('PASS audio lifecycle: gesture activation, limiter and PCM fallback, interruption, foreground, and mute.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
