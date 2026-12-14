// Offline checks: no session file, no network. Runs in CI (see .github/workflows/test.yml).
const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');

const { parseSurl } = require('../src/share');
const { loadSession } = require('../src/session');

// surl extraction from the shapes users paste
assert.strictEqual(parseSurl('https://1024terabox.com/s/1Q642TT4O5RiIL2yoXuKxJQ'), 'Q642TT4O5RiIL2yoXuKxJQ');
assert.strictEqual(parseSurl('https://www.terabox.com/wap/share/filelist?surl=abc123'), 'abc123');
assert.strictEqual(parseSurl('abc123'), 'abc123');

// a missing session must fail loudly, not silently
process.env.TBX_SESSION = path.join(__dirname, 'does-not-exist.json');
assert.throws(() => loadSession(), /session\.json tidak ada/);

// CLI help stays complete
const help = execFileSync('node', [path.join(__dirname, '..', 'bin', 'tbx.js'), 'help'], { encoding: 'utf8' });
for (const cmd of ['list', 'upload', 'download', 'link', 'mkdir', 'rm', 'rename', 'mv', 'cp', 'search', 'trash', 'share-info']) {
  assert.ok(help.includes(cmd), `help is missing "${cmd}"`);
}

console.log('offline checks passed');
