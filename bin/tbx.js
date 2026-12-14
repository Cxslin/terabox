#!/usr/bin/env node
const path = require('path');
const { makeClient } = require('../src/client');
const { upload } = require('../src/upload');
const { loadSession, sessionPath } = require('../src/session');

const HELP = `
tbx - TeraBox client (sesi app)

Penggunaan:
  node bin/tbx.js list [dir]                    daftar isi folder
  node bin/tbx.js upload <lokal> <tujuan>       unggah file
  node bin/tbx.js download <remote> [keluaran]  unduh file
  node bin/tbx.js link <remote>                 URL tampil/streaming (±8 jam)
  node bin/tbx.js mkdir <path>                  buat folder
  node bin/tbx.js rm <path...>                  hapus (folder harus kosong)
  node bin/tbx.js rename <path> <namaBaru>      ganti nama
  node bin/tbx.js mv <path> <folderTujuan>      pindahkan
  node bin/tbx.js cp <path> <folderTujuan>      salin
  node bin/tbx.js search <kata>                 cari file
  node bin/tbx.js trash                         isi recycle bin
  node bin/tbx.js trash-empty                   kosongkan recycle bin
  node bin/tbx.js share-info <surl|link>        intip share publik (tanpa login)
  node bin/tbx.js help                          bantuan ini

Contoh:
  node bin/tbx.js list /
  node bin/tbx.js upload ./video.mp4 /video.mp4
  node bin/tbx.js link "/foto.png"

Sesi dibaca dari ${sessionPath()} (atau env TBX_SESSION).
`;

const fmt = (v) => JSON.stringify(v, null, 2);
const die = (e) => {
  if (e.code === 'SESSION_INVALID') console.error(`SESI TIDAK VALID\n${e.message}`);
  else console.error(`ERROR: ${e.message}`);
  process.exit(2);
};

(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  if (!cmd || cmd === 'help' || cmd === '-h' || cmd === '--help') return console.log(HELP);

  try {
    const c = makeClient(loadSession());

    if (cmd === 'list') {
      const j = await c.list(a || '/');
      const items = (j && j.list) || [];
      console.log(fmt({ errno: j && j.errno, count: items.length, items: items.map((f) => ({ path: f.path, dir: f.isdir === 1, size: f.size })) }));
    } else if (cmd === 'upload') {
      if (!a || !b) return console.log(HELP);
      const r = await upload(path.resolve(a), b.startsWith('/') ? b : '/' + b, {
        session: c.session,
        onProgress: (e) => {
          if (e.step === 'host') console.error(`[1/4] server ${e.host} - ${e.parts} bagian, ${e.size} byte`);
          else if (e.step === 'part') console.error(`[3/4] bagian ${e.part}/${e.parts}`);
          else if (e.step === 'instant') console.error('[2/4] instan (file sudah ada)');
          else if (e.step === 'done') console.error('[4/4] selesai');
        },
      });
      console.log(fmt(r));
    } else if (cmd === 'download') {
      console.log(fmt(await c.download(a, b || null)));
    } else if (cmd === 'link') {
      console.log(fmt(await c.link(a)));
    } else if (cmd === 'mkdir') {
      console.log(fmt(await c.mkdir(a)));
    } else if (cmd === 'rm') {
      const paths = [a, b].filter(Boolean);
      if (!paths.length) return console.log(HELP);
      console.log(fmt(await c.rm(paths)));
    } else if (cmd === 'rename') {
      console.log(fmt(await c.rename(a, b)));
    } else if (cmd === 'mv') {
      console.log(fmt(await c.move(a, b)));
    } else if (cmd === 'cp') {
      console.log(fmt(await c.copy(a, b)));
    } else if (cmd === 'search') {
      console.log(fmt(await c.search(a)));
    } else if (cmd === 'share-info') {
      const { shareInfo } = require('../src/share');
      const r = await shareInfo(a);
      console.log(fmt(r));
    } else if (cmd === 'trash') {
      console.log(fmt(await c.trash()));
    } else if (cmd === 'trash-empty') {
      console.log(fmt(await c.emptyTrash()));
    } else {
      console.log(HELP);
    }
  } catch (e) {
    die(e);
  }
})();
