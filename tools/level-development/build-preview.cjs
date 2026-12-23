const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { parseBaseJson, registerLevels } = require('../../game/shared/level-config');
const legacy = require('../../game/shared/levels');

const project = path.resolve(__dirname, '../../game');
const batchFile = path.join(__dirname, 'levels_21_50.json');
const runtimeEntries = [
  'assets', 'audio', 'platform', 'scenes', 'shared', 'ui',
  'app.js', 'game.js', 'game.json', 'project.config.json', 'service.config.js',
];

function buildPreview({ extraFile, appendFiles = [], outputParent = os.tmpdir() } = {}) {
  const drafts = parseBaseJson(fs.readFileSync(batchFile, 'utf8'));
  if (!Array.isArray(drafts) || drafts.length !== 30 || drafts.some(level => level.status !== 'draft')) {
    throw new Error('联调批次必须是 21–50 共 30 个待审草稿');
  }
  if (extraFile) {
    const extra = parseBaseJson(fs.readFileSync(extraFile, 'utf8'));
    if (Array.isArray(extra) || extra.id !== 51 || extra.status !== 'draft') {
      throw new Error('仅接受第 51 关单关测试草稿');
    }
    drafts.push(extra);
  }
  for (const file of appendFiles) {
    const imported = parseBaseJson(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const batch = Array.isArray(imported) ? imported : [imported];
    if (!batch.length || batch.some(level => level.id <= 50 || !['draft', 'reviewed'].includes(level.status))) {
      throw new Error('追加文件须为第 51 关起的基础 JSON，状态须为草稿或已审核');
    }
    drafts.push(...batch);
  }
  const levels = registerLevels(legacy, drafts).slice(legacy.length);
  const output = fs.mkdtempSync(path.join(path.resolve(outputParent), 'canal-v36-draft-preview-'));
  for (const name of runtimeEntries) {
    fs.cpSync(path.join(project, name), path.join(output, name), {
      recursive: true, filter: source => !source.endsWith('.~#0'),
    });
  }
  // Keep the target CommonJS loader the same as the existing legacy level module.
  fs.writeFileSync(path.join(output, 'shared', 'level-pack.js'),
    '// Internal preview, generated from the fixed base v1 JSON.\nmodule.exports = ' +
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
