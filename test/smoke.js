// Smoke test: exercises every command against the live account, then cleans up.
// Usage: TBX_TEST_DIR=/tbx_smoke node test/smoke.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { makeClient } = require('../src/client');
const { upload } = require('../src/upload');
const { loadSession } = require('../src/session');

const DIR = process.env.TBX_TEST_DIR || '/tbx_smoke';
const results = [];
const step = async (name, fn) => {
  try {
    const r = await fn();
    results.push({ name, ok: true, detail: r });
    return r;
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    throw e;
  }
};

(async () => {
  const c = makeClient(loadSession());
  const tmp = path.join(__dirname, '..', '.smoke.txt'); // /tmp does not exist on Termux
  fs.writeFileSync(tmp, 'smoke ' + Date.now() + '\n');

  try {
    await step('list', () => c.list('/').then((j) => ({ errno: j.errno })));
    await step('mkdir', () => c.mkdir(DIR));
    await step('upload', () => upload(tmp, `${DIR}/a.txt`, { session: c.session }));
    await step('link', () => c.link(`${DIR}/a.txt`).then((l) => ({ ok: l.ok, ttl: l.ttl_min })));
    await step('rename', () => c.rename(`${DIR}/a.txt`, 'b.txt'));
    await step('copy', () => c.copy(`${DIR}/b.txt`, DIR, 'c.txt'));
    await step('download', () => c.download(`${DIR}/c.txt`).then((d) => ({ ok: d.ok, bytes: d.bytes })));
    await step('list dir', () => c.list(DIR).then((j) => j.list.map((f) => f.path)));
    await step('rm files', () => c.rm([`${DIR}/b.txt`, `${DIR}/c.txt`]));
    await step('rm dir', () => c.rm([DIR]));
    await step('search', () => c.search('smoke').then((r) => ({ ok: r.ok, hits: r.items.length })));
    await step('trash', () => c.trash().then((r) => ({ ok: r.ok, total: r.total })));
  } finally {
    fs.unlinkSync(tmp);
  }

  console.log(JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok);
  process.exit(failed.length ? 1 : 0);
})();
