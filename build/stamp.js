'use strict';
// Records which source this build was made from (version, commit, date) in src/build-info.json,
// so a packaged copy can always be matched to the code it came from.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const root = path.join(__dirname, '..');
let commit = 'unknown', dirty = false;
try {
  commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
  dirty = execSync('git status --porcelain -- src package.json', { cwd: root }).toString().trim().length > 0;
} catch { /* not a git checkout */ }
const info = { version: require('../package.json').version, commit: commit + (dirty ? '+local-changes' : ''), built: new Date().toISOString() };
fs.writeFileSync(path.join(root, 'src', 'build-info.json'), JSON.stringify(info, null, 2));
console.log('build-info:', info);
