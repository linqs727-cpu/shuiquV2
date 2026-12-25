const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const native = [
  'game/shared/catalog.js', 'game/shared/levels.js', 'game/shared/level-config.js', 'game/shared/level-copy.js',
  'game/shared/level-pack.js', 'game/shared/rules.js', 'game/shared/progress.js',
  'game/scenes/session.js', 'game/scenes/campaign.js', 'game/scenes/tools.js',
];
const editor = ['model.js', 'engine.js', 'generator.js', 'story.js', 'visuals.js', 'map-design.js']
  .map(name => 'tools/level-editor/' + name);

function sourceBundle() {
  const hash = createHash('sha256');
  const modules = [...native, ...editor].map(file => {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    if (native.includes(file)) hash.update(file + '\n' + source + '\n');
    return JSON.stringify(file) + ':function(require,module,exports){\n' + source + '\n}';
  });
  return `(() => {
    const modules = {${modules.join(',\n')}};
    return {
      ruleVersion: ${JSON.stringify(hash.digest('hex'))},
      scope() {
        const cache = Object.create(null);
        function load(id) {
          if (cache[id]) return cache[id].exports;
          if (!modules[id]) throw new Error('Unknown local module ' + id);
          const module = cache[id] = { exports: {} };
          modules[id](target => {
            const parts = id.slice(0, id.lastIndexOf('/')).split('/');
            for (const part of target.split('/')) {
              if (part === '..') parts.pop();
              else if (part !== '.') parts.push(part);
            }
            const file = parts.join('/');
            return load(file.endsWith('.js') ? file : file + '.js');
          }, module, module.exports);
          return module.exports;
        }
        return load;
      }
    };
  })()`;
}

module.exports = { sourceBundle };
