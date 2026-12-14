// Loads the captured TeraBox app session from session.json (or TBX_SESSION).
const fs = require('fs');
const path = require('path');

// Everything except ndus can be copied verbatim from the login request; see README.
const REQUIRED = ['ndus', 'devuid', 'cuid', 'zid', 'oncetoken', 'channel', 'version', 'versioncode', 'lang'];
const DEFAULTS = {
  host: 'https://dm.terabox.com',
  clienttype: '1',
  userAgent: 'dubox;4.30.5;android',
};

function sessionPath() {
  return process.env.TBX_SESSION || path.join(__dirname, '..', 'session.json');
}

function loadSession() {
  const file = sessionPath();
  if (!fs.existsSync(file)) {
    throw new Error(`session.json tidak ada di ${file}. Salin session.example.json lalu isi (lihat README).`);
  }
  const mode = fs.statSync(file).mode & 0o777;
  if (mode & 0o077) {
    console.warn(`[peringatan] ${file} bisa dibaca user lain (mode ${mode.toString(8)}). Jalankan: chmod 600 ${file}`);
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const s = { ...DEFAULTS, ...raw };
  const missing = REQUIRED.filter((k) => !s[k] || /^(ISI_|opsional_)/.test(String(s[k])));
  if (missing.length) {
    throw new Error(`session.json belum lengkap: ${missing.join(', ')}. Lihat tabel parameter di README.`);
  }
  return s;
}

module.exports = { loadSession, sessionPath, REQUIRED };
