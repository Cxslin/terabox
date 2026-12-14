// TeraBox app API: list / download / link / mkdir / rm / rename / move / copy.
const fs = require('fs');
const { loadSession } = require('./session');

const APP_ID = '250528'; // account-facing app id
const UPLOAD_APP_ID = '16892322'; // upload/file-manager app id used by the app

function makeClient(session = loadSession()) {
  const { host } = session;

  const base = (extra = {}) =>
    new URLSearchParams({
      devuid: session.devuid,
      cuid: session.cuid,
      clienttype: session.clienttype,
      channel: session.channel,
      version: session.version,
      versioncode: session.versioncode,
      lang: session.lang,
      zid: session.zid,
      oncetoken: session.oncetoken,
      app_id: APP_ID,
      web: '1',
      ...extra,
    }).toString();

  const headers = (extra = {}) => ({
    'User-Agent': session.userAgent,
    Cookie: `ndus=${session.ndus}`,
    Accept: 'application/json, text/plain, */*',
    ...extra,
  });

  function checkAuth(json) {
    if (!json) return;
    const code = json.errno !== undefined ? json.errno : json.error_code;
    const msg = json.error_msg || json.errmsg || json.show_msg || '';
    if (code === -6 || code === 31045 || /user not exists|not login/i.test(msg)) {
      const err = new Error(`Sesi tidak valid (${code}: ${msg || 'butuh login'}). Ambil ndus baru lalu perbarui session.json.`);
      err.code = 'SESSION_INVALID';
      throw err;
    }
  }

  async function call(url, opts = {}) {
    const res = await fetch(url, opts);
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    checkAuth(json);
    return { status: res.status, json, text };
  }

  const form = (obj) => new URLSearchParams(obj);
  const postForm = (url, obj) => call(url, { method: 'POST', headers: headers({ 'Content-Type': 'application/x-www-form-urlencoded' }), body: form(obj) });

  async function list(dir = '/', limit = 100) {
    const r = await call(`${host}/api/list?${base({ dir, start: '0', limit: String(limit), order: 'time', desc: 'null', preset: '1', bdstoken: session.bdstoken })}`, { headers: headers() });
    return r.json;
  }

  async function locateDownload(remotePath) {
    return call(
      `${host}/rest/2.0/pcs/file?${new URLSearchParams({ method: 'locatedownload', path: remotePath, ver: '2.0', dtype: '0', esl: '1', ehps: '0', app_id: APP_ID, check_blue: '1' })}`,
      { headers: headers() }
    );
  }

  // Signed CDN URL, ~8h, supports HTTP Range (stream in a browser or player).
  async function link(remotePath) {
    const loc = await locateDownload(remotePath);
    const j = loc.json || {};
    const url = (j.urls && j.urls[0] && j.urls[0].url) || (j.dlink && j.dlink[0]) || j.url;
    if (!url) return { ok: false, errno: j.errno || loc.status };
    let ttl = null;
    try {
      const exp = Number(new URL(url).searchParams.get('expires'));
      if (exp) ttl = Math.max(0, Math.round((exp - Date.now() / 1000) / 60));
    } catch {}
    return { ok: true, url, ttl_min: ttl };
  }

  async function download(remotePath, outFile) {
    const l = await link(remotePath);
    if (!l.ok) return l;
    const res = await fetch(l.url, { headers: { 'User-Agent': session.userAgent, Cookie: `ndus=${session.ndus}` } });
    if (!res.ok) return { ok: false, status: res.status };
    const buf = Buffer.from(await res.arrayBuffer());
    if (outFile) fs.writeFileSync(outFile, buf);
    return { ok: true, bytes: buf.length, file: outFile || null };
  }

  async function mkdir(remotePath) {
    const r = await postForm(`${host}/rest/2.0/xpan/file?method=create&app_id=${UPLOAD_APP_ID}&${base()}`, { path: remotePath, isdir: '1', size: '0', block_list: '[]', rtype: '1' });
    const j = r.json || {};
    return j.errno === 0 ? { ok: true, path: j.path, fs_id: j.fs_id, isdir: 1 } : { ok: false, errno: j.errno, msg: j.errmsg || j.show_msg };
  }

  async function rm(paths) {
    const r = await postForm(`${host}/rest/2.0/xpan/file?method=filemanager&opera=delete&app_id=${UPLOAD_APP_ID}&${base()}`, { async: '1', filelist: JSON.stringify(paths) });
    const j = r.json || {};
    return j.errno === 0 ? { ok: true, info: (j.info || []).map((i) => i.path) } : { ok: false, errno: j.errno, msg: j.errmsg || j.show_msg };
  }

  // opera=rename|move|copy all take filelist as objects: {path, newname?, dest?}
  async function manage(opera, filelist) {    const r = await postForm(`${host}/api/filemanager?opera=${opera}&${base({ bdstoken: session.bdstoken })}`, { async: '1', filelist: JSON.stringify(filelist) });
    const j = r.json || {};
    return j.errno === 0 ? { ok: true, info: (j.info || []).map((i) => i.path) } : { ok: false, errno: j.errno, msg: j.errmsg || j.show_msg };
  }

  const rename = (path, newname) => manage('rename', [{ path, newname }]);
  const move = (path, dest, newname) => manage('move', [{ path, dest, ...(newname ? { newname } : {}) }]);
  const copy = (path, dest, newname) => manage('copy', [{ path, dest, ...(newname ? { newname } : {}) }]);

  async function search(key, page = 1, num = 20) {
    const r = await call(`${host}/api/search?${base({ key, page: String(page), num: String(num), bdstoken: session.bdstoken })}`, { headers: headers() });
    const j = r.json || {};
    return j.errno === 0
      ? { ok: true, has_more: j.has_more === 1 || j.has_more === true, items: (j.list || []).map((f) => ({ path: f.path, dir: f.isdir === 1, size: f.size })) }
      : { ok: false, errno: j.errno, msg: j.errmsg || j.show_msg };
  }

  async function trash(page = 1, num = 20) {
    const r = await call(`${host}/api/recycle/list?num=${num}&page=${page}&${base({ bdstoken: session.bdstoken })}`, { headers: headers() });
    const j = r.json || {};
    return j.errno === 0
      ? { ok: true, total: j.total, items: (j.list || []).map((f) => ({ path: f.path, size: f.size, fs_id: f.fs_id })) }
      : { ok: false, errno: j.errno, msg: j.errmsg || j.show_msg };
  }

  async function emptyTrash() {
    const r = await postForm(`${host}/api/recycle/clear?${base({ bdstoken: session.bdstoken })}`, { async: '1' });
    const j = r.json || {};
    return j.errno === 0 ? { ok: true } : { ok: false, errno: j.errno, msg: j.errmsg || j.show_msg };
  }

  return { session, base, headers, list, link, download, mkdir, rm, rename, move, copy, search, trash, emptyTrash, locateDownload };
}

module.exports = { makeClient, APP_ID, UPLOAD_APP_ID };
