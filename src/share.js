// Read-only inspection of a public share link (no login, no captcha).
// The wap share page embeds "shareInfo" and the root fileList in its HTML.
const UA =
  'Mozilla/5.0 (Linux; Android 13; Infinix X6871) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

function parseSurl(input) {
  const s = String(input).trim();
  const m1 = s.match(/[?&]surl=([A-Za-z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = s.match(/\/s\/1([A-Za-z0-9_-]+)/);
  if (m2) return m2[1];
  return s.replace(/^1(?=[A-Za-z0-9_-]{6,}$)/, '');
}

async function fetchPage(surl) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 20000);
  const res = await fetch(`https://www.terabox.com/wap/share/filelist?surl=${encodeURIComponent(surl)}`, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: ac.signal,
  });
  clearTimeout(tm);
  return res.text();
}

async function shareInfo(input) {
  const surl = parseSurl(input);
  const html = await fetchPage(surl);
  const start = html.indexOf('"shareInfo":{');
  if (start < 0) return { ok: false, error: 'shareInfo tidak ditemukan (share mati / surl salah?)', surl };

  const slice = html.slice(start, html.indexOf('"fileInfo"', start));
  const g = (re) => {
    const m = slice.match(re);
    return m && m[1];
  };
  const info = {
    surl,
    shareid: Number(g(/"shareid":(\d+)/)),
    uk: g(/"uk":(\d+)/),
    sign: g(/"sign":"([0-9a-f]+)"/),
    timestamp: Number(g(/"timestamp":(\d+)/)),
    filesTotal: Number(g(/"filesTotal":(\d+)/)),
    expiredtype: Number(g(/"expiredtype":(\d+)/)),
    username: g(/"username":"([^"]+)"/),
    shorturl: (g(/"shorturl":"([^"]+)"/) || '').replace(/\\u002F/g, '/'),
  };
  if (!info.shareid || !info.uk) return { ok: false, error: 'shareInfo tidak lengkap', surl, info };

  const items = [];
  const seen = new Set();
  for (const m of html.matchAll(/"fs_id":"?(\d+)"?[\s\S]{0,400}?"path":"((?:[^"\\]|\\.)*)"[\s\S]{0,400}?"server_filename":"((?:[^"\\]|\\.)*)"/g)) {
    const [, fs_id, pathRaw, nameRaw] = m;
    if (seen.has(fs_id)) continue;
    seen.add(fs_id);
    items.push({ fs_id, path: pathRaw.replace(/\\u002F/g, '/'), name: nameRaw });
  }

  return { ok: true, share: info, items };
}

module.exports = { shareInfo, parseSurl };
