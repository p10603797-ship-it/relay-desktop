const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [bundle, expectedArch] = process.argv.slice(2);
assert.equal(process.platform, 'darwin', 'Run this check on macOS');
assert.equal(process.arch, expectedArch, 'The installer must match the runner architecture');
const resources = path.join(bundle, 'Contents', 'Resources');
assert.ok(require('original-fs').statSync(path.join(resources, 'app.asar')).size > 0, 'Missing app archive');
assert.ok(fs.readFileSync(path.join(resources, 'app.asar', 'electron', 'main.cjs'), 'utf8').includes('BrowserWindow'), 'Missing app source');
const ptyDirectory = path.join(resources, 'app.asar.unpacked', 'node_modules', 'node-pty');
const helper = path.join(ptyDirectory, 'prebuilds', `darwin-${expectedArch}`, 'spawn-helper');
fs.accessSync(helper, fs.constants.X_OK);
const pty = require(path.join(resources, 'app.asar', 'node_modules', 'node-pty'));
let output = '';
const terminal = pty.spawn('/bin/zsh', ['-f', '-c', 'printf relay-mac-terminal-ok'], {
  name: 'xterm-256color', cols: 80, rows: 24, cwd: process.env.HOME, env: process.env,
});
const timeout = setTimeout(() => {
  terminal.kill();
  console.error('Packaged terminal timed out');
  process.exit(1);
}, 15000);
terminal.onData(data => { output += data; });
terminal.onExit(({exitCode}) => {
  clearTimeout(timeout);
  assert.equal(exitCode, 0);
  assert.match(output, /relay-mac-terminal-ok/);
  console.log(`Verified packaged ${expectedArch} Electron and zsh terminal.`);
});

