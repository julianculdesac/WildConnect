const fs = require('fs');
const p = JSON.parse(fs.readFileSync('package.json', 'utf8'));
p.main = 'electron/main.js';
p.scripts = {
  ...p.scripts,
  'emulators': 'firebase emulators:start',
  'electron:dev': 'concurrently "vite" "wait-on tcp:5173 && electron ."',
  'test:rules': 'firebase emulators:exec --only firestore "vitest run tests"',
  'dist': 'vite build && electron-builder'
};
p.build = { appId: 'edu.cit.wildlocate', productName: 'WILDLoCATe', files: ['dist/**', 'electron/**'], win: { target: 'nsis' }, mac: { target: 'dmg' } };
fs.writeFileSync('package.json', JSON.stringify(p, null, 2));
