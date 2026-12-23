const { stripTypeScriptTypes } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', 'shared', 'rules.ts'), 'utf8');
fs.writeFileSync(path.join(root, 'game', 'shared', 'rules.js'),
  '// Built from src/shared/rules.ts using tests/build-rules.cjs.\n'+stripTypeScriptTypes(source,{mode:'transform'}));
