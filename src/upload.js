// Upload: locateupload -> precreate -> superfile2 (4 MiB parts) -> create.
const fs = require('fs');
const crypto = require('crypto');
const { makeClient } = require('./client');
const { loadSession } = require('./session');

const CHUNK = 4 * 1024 * 1024; // the server rejects other slice sizes (HTTP 400)
const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');

async function upload(localFile, remotePath, opts = {}) {
  const session = opts.session || loadSession();
  const c = makeClient(session);
  const progress = opts.onProgress || (() => {});
  const { host } = session;

  const buf = fs.readFileSync(localFile);
  const blocks = [];
  for (let off = 0; off < buf.length || (buf.length === 0 && off === 0); off += CHUNK) {
    blocks.push(buf.subarray(off, Math.min(off + CHUNK, buf.length)));
  }
  const blockList = blocks.map(md5);

  const lu = await fetch(`${host}/rest/2.0/pcs/file?method=locateupload&upload_version=2.0&app_id=250528`, { headers: c.headers() });
  const luj = JSON.parse(await lu.text());
  const upHost = ((luj.servers || []).find((x) => x.server.startsWith('https://')) || {}).server;
  if (!upHost) throw new Error('Server upload tidak tersedia (locateupload).');
  progress({ step: 'host', host: upHost, parts: blocks.length, size: buf.length });

  const pre = await fetch(`${host}/rest/2.0/xpan/file?method=precreate&app_id=16892322&${c.base()}`, {
    method: 'POST',
    headers: c.headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
    body: new URLSearchParams({ path: remotePath, size: String(buf.length), isdir: '0', autoinit: '1', block_list: JSON.stringify(blockList) }),
  });
  const pj = JSON.parse(await pre.text());
  if (pj.errno !== 0) throw new Error(`precreate gagal: errno ${pj.errno} ${pj.errmsg || ''}`);
  if (pj.return_type === 2) {
    progress({ step: 'instant' });
    return { ok: true, instant: true, path: remotePath, size: buf.length };
  }

  for (let i = 0; i < blocks.length; i++) {
    const fd = new FormData();
    fd.append('file', new Blob([blocks[i]]), 'file');
    const q = new URLSearchParams({
      method: 'upload', type: 'tmpfile', path: remotePath, partoffset: String(i * CHUNK),
      app_id: '16892322', uploadid: pj.uploadid, partseq: String(i), uploadsign: '',
    }).toString();
    const res = await fetch(`${upHost}/rest/2.0/pcs/superfile2?${q}&${c.base()}`, {
      method: 'POST', headers: { 'User-Agent': session.userAgent, Cookie: `ndus=${session.ndus}` }, body: fd,
    });
    if (!res.ok) throw new Error(`Part ${i + 1} gagal (HTTP ${res.status}). Ulangi upload.`);
    progress({ step: 'part', part: i + 1, parts: blocks.length });
  }

  const now = Math.floor(Date.now() / 1000);
  const cr = await fetch(`${host}/rest/2.0/xpan/file?method=create&app_id=16892322&${c.base()}`, {
    method: 'POST',
    headers: c.headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
    body: new URLSearchParams({
      path: remotePath, size: String(buf.length), isdir: '0', block_list: JSON.stringify(blockList),
      rtype: '3', local_mtime: String(now), local_ctime: String(now), uploadid: pj.uploadid, // uploadid is required for multi-part
    }),
  });
  const cj = JSON.parse(await cr.text());
  if (cj.errno !== 0) throw new Error(`create gagal: errno ${cj.errno} ${cj.errmsg || ''}`);
  progress({ step: 'done' });
  return { ok: true, path: cj.path, fs_id: cj.fs_id, size: buf.length };
}

module.exports = { upload, CHUNK, md5 };
