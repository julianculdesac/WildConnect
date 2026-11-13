// One command to start everything for local development:  npm start
const { spawn } = require('node:child_process');
const waitOn = require('wait-on');

const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', shell: true });
const done = (child) => new Promise((resolve) => child.on('exit', resolve));
let app = null;

process.on('SIGINT', () => {}); // Ctrl+C reaches the child processes directly; we exit when the emulators have shut down

console.log('\n[start] Starting Firebase emulators…');
const emulators = run('npx', ['firebase', 'emulators:start']);
emulators.on('exit', () => {
  if (app) app.kill();
  console.log('[start] Stopped.');
  process.exit(0);
});

(async () => {
  try {
    await waitOn({ resources: ['tcp:127.0.0.1:8080', 'tcp:127.0.0.1:9099', 'tcp:127.0.0.1:9199'], timeout: 180000 });
  } catch {
    console.error('\n[start] The emulators did not start within 3 minutes. Check the messages above (Java 21 installed? ports 8080, 9099, 9199 free?).');
    emulators.kill();
    return;
  }
  console.log('\n[start] Emulators are ready. Seeding test data…');
  const seed = run('node', ['scripts/seed.cjs']);
  const code = await done(seed);
  if (code !== 0) console.error('[start] Seeding failed (see above). The app will still start.');
  console.log('\n[start] Starting the app. Open http://localhost:5173  (emulator UI: http://localhost:4000)\n');
  app = run('npx', ['vite']);
})();