const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { sourceBundle } = require('./bundle.cjs');
const { candidateEntries, writeZip, MAX } = require('./zip.cjs');

const artwork = path.resolve(__dirname, 'prototype-assets');
const input = path.resolve(__dirname, '../level-development');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png' };
const staticFiles = new Map([
  ['/', path.join(__dirname, 'index.html')], ['/editor.css', path.join(__dirname, 'editor.css')],
  ['/prototype.css', path.join(__dirname, 'prototype.css')],
  ['/editor.js', path.join(__dirname, 'editor.js')], ['/advanced.js', path.join(__dirname, 'advanced.js')],
  ['/zones.js', path.join(__dirname, 'zones.js')],
  ['/seed-levels.json', path.join(input, 'levels_21_50.json')],
  ['/reference-proofs.json', path.join(input, 'level_proofs.json')],
]);

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
async function request(req, res) {
  const host = req.headers.host || '';
  if (!/^127\.0\.0\.1:\d+$/.test(host) || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
    return send(res, 403, 'text/plain', 'Use the local editor address.');
  }
  const url = new URL(req.url, 'http://' + host);
  if (req.method === 'POST' && ['/read-candidate-zip', '/write-candidate-zip'].includes(url.pathname)) {
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size <= MAX) chunks.push(chunk);
      }
      if (size > MAX) throw new Error('关卡包超过 4 MB');
      const body = Buffer.concat(chunks);
      if (url.pathname === '/read-candidate-zip') {
        return send(res, 200, types['.json'], JSON.stringify(candidateEntries(body)));
      }
      const bundle = vm.runInThisContext(sourceBundle());
      const load = bundle.scope();
      const model = load('tools/level-editor/model.js');
      const engine = load('tools/level-editor/engine.js');
      const payload = JSON.parse(body.toString());
      const inputs = payload.candidates || [payload];
      if (!Array.isArray(inputs) || !inputs.length || inputs.length > 100) throw new Error('请选择 1–100 个候选关卡。');
      const hash = text => createHash('sha256').update(text).digest('hex');
      const files = {};
      const index = [];
      for (const { entry, proof, review, confirmed } of inputs) {
        const { base, exclusions } = model.baseCandidate(entry, confirmed === true);
        const contentHash = hash(model.signature(entry));
        if (base.status !== 'reviewed' || proof?.hash !== contentHash || review?.hash !== contentHash ||
          proof.ruleVersion !== bundle.ruleVersion || review.ruleVersion !== bundle.ruleVersion ||
          typeof review.name !== 'string' || !review.name.trim() || typeof review.note !== 'string' ||
          !review.note.trim() || !Number.isFinite(Date.parse(review.at)) || !engine.replay(bundle.scope(), base, proof.result.actions).passed) {
          throw new Error('关卡 ' + base.id + ' 需要匹配的真实证明、修订、规则版本和人工审核');
        }
        const name = 'levels/level_' + base.id + '.json';
        if (Object.hasOwn(files, name)) throw new Error('发布候选关号重复：' + base.id);
        files[name] = base;
        index.push({ id: base.id, revision: base.levelRevision, contentHash, baseHash: hash(JSON.stringify(base)),
          ruleVersion: bundle.ruleVersion, review, exclusions });
      }
      files['index.json'] = index.length === 1 ? index[0] : { levels: index };
      return send(res, 200, 'application/zip', writeZip(files));
    } catch (error) {
      return send(res, 400, types['.json'], JSON.stringify({ error: error.message }));
    }
  }
  if (req.method !== 'GET') return send(res, 405, 'text/plain', 'Method not allowed.');
  if (url.pathname === '/core.js') {
    return send(res, 200, types['.js'], 'window.canalModules = ' + sourceBundle() + ';');
  }
  const asset = /^\/art\/((?:terrain|characters|pipes|npc)\/[a-z_0-9]+\.png)$/.exec(url.pathname);
  const file = staticFiles.get(url.pathname) || (asset && path.join(artwork, asset[1]));
  if (!file || !fs.existsSync(file)) return send(res, 404, 'text/plain', 'Not found.');
  return send(res, 200, types[path.extname(file)], fs.readFileSync(file));
}

function makeServer() {
  return http.createServer((req, res) => {
    request(req, res).catch(error => send(res, 500, 'text/plain; charset=utf-8', error.message));
  });
}
if (require.main === module) {
  const port = Number(process.argv[2] || '4173');
  makeServer().listen(port, '127.0.0.1', function () {
    console.log('水渠大作战关卡编辑器 http://127.0.0.1:' + this.address().port);
  });
}
module.exports = { makeServer };
