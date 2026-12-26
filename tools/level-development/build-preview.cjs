const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { parseBaseJson, registerLevels } = require('../../game/shared/level-config');
const legacy = require('../../game/shared/levels');
const campaignPack = require('../../game/shared/level-pack');

const project = path.resolve(__dirname, '../../game');
const runtimeEntries = [
  'assets', 'audio', 'opening', 'platform', 'scenes', 'shared', 'ui',
  'app.js', 'game.js', 'game.json', 'project.config.json', 'service.config.js',
];

function buildPreview({ extraFile, appendFiles = [], outputParent = os.tmpdir() } = {}) {
  const levelsToRegister = [...campaignPack];
  if (extraFile) {
    const extra = parseBaseJson(fs.readFileSync(extraFile, 'utf8'));
    if (Array.isArray(extra) || extra.id !== 51 || extra.status !== 'draft') {
      throw new Error('仅接受第 51 关单关测试草稿');
    }
    levelsToRegister.push(extra);
  }
  for (const file of appendFiles) {
    const imported = parseBaseJson(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const batch = Array.isArray(imported) ? imported : [imported];
    if (!batch.length || batch.some(level => level.id <= 50 || !['draft', 'reviewed'].includes(level.status))) {
      throw new Error('追加文件须为第 51 关起的基础 JSON，状态须为草稿或已审核');
    }
    levelsToRegister.push(...batch);
  }
  const levels = registerLevels(legacy, levelsToRegister).slice(legacy.length);
  const output = fs.mkdtempSync(path.join(path.resolve(outputParent), 'canal-v36-draft-preview-'));
  for (const name of runtimeEntries) {
    fs.cpSync(path.join(project, name), path.join(output, name), {
      recursive: true, filter: source => !source.endsWith('.~#0'),
    });
  }
  const manifestFile=path.join(output,'game.json');
  const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
  delete manifest.openDataContext;
  fs.writeFileSync(manifestFile,JSON.stringify(manifest,null,2)+'\n');
  fs.appendFileSync(path.join(output,'service.config.js'),'\nmodule.exports.socialEnabled=false;\n');
  // Keep the target CommonJS loader the same as the existing legacy level module.
  fs.writeFileSync(path.join(output, 'shared', 'level-pack.js'),
    '// Internal preview, generated from the current campaign and optional drafts.\nmodule.exports = ' +
    JSON.stringify(levels, null, 2) + ';\n');
  return output;
}

if (require.main === module) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { append: { type: 'string', multiple: true }, 'output-parent': { type: 'string' } },
    });
    const [extraFile, legacyParent] = positionals;
    if (positionals.length > 2) throw new Error('用法：node tools/level-development/build-preview.cjs --append <基础 JSON>');
    console.log(buildPreview({ extraFile, appendFiles: values.append, outputParent: values['output-parent'] ?? legacyParent }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { buildPreview };
