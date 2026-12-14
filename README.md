# 🗄️ TeraBox - Kelola File Lewat Sesi App

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node">
  <img src="https://img.shields.io/badge/Zero--Dependency-ya-3fb950?style=for-the-badge" alt="Zero Dependency">
  <img src="https://img.shields.io/badge/API-dm.terabox.com-2f81f7?style=for-the-badge" alt="Host">
  <img src="https://img.shields.io/badge/Lisensi-MIT-8b949e?style=for-the-badge" alt="License">
  <a href="https://github.com/Cxslin/terabox/actions/workflows/test.yml"><img src="https://github.com/Cxslin/terabox/actions/workflows/test.yml/badge.svg?branch=main" alt="tests"></a>
</p>

Satu CLI untuk daftar, unggah, unduh, bagi link, buat folder, hapus, ganti nama, pindah, dan salin file di TeraBox — memakai **sesi app** yang sudah login (`ndus`), jadi tidak perlu login ulang tiap kali.

## 🌟 Perintah

| Perintah | Kegunaan |
|---|---|
| `list [dir]` | lihat isi folder |
| `upload <lokal> <tujuan>` | unggah file (otomatis 4 MiB per bagian) |
| `download <remote> [keluaran]` | unduh file |
| `link <remote>` | URL tampil/streaming (±8 jam, bisa di-seek) |
| `mkdir <path>` | buat folder |
| `rm <path...>` | hapus (folder harus kosong) |
| `rename <path> <namaBaru>` | ganti nama |
| `mv <path> <folderTujuan>` | pindahkan |
| `cp <path> <folderTujuan>` | salin |
| `search <kata>` | cari file berdasarkan nama |
| `trash` | lihat isi recycle bin |
| `trash-empty` | kosongkan recycle bin |
| `share-info <surl\|link>` | intip share publik: shareid, uk, jumlah file (tanpa login) |

## 🚀 Instalasi

```bash
cd ~/terabox
node bin/tbx.js help      # tidak perlu npm install
```

Butuh **Node.js 18+** (memakai `fetch`, `FormData`, `Blob` bawaan).

## 🔑 Menambah Sesi

1. **Ambil dari app** (Reqable/Fiddler): login di aplikasi TeraBox, lalu cari request `POST passport/login` yang berhasil.
2. Salin nilainya ke `session.json`:

```bash
cp session.example.json session.json
chmod 600 session.json
```

| Field | Ambil dari | Wajib |
|---|---|---|
| `ndus` | `Cookie: ndus=…` atau `data.ndus` pada respons login | ✅ |
| `devuid` | query `devuid` (format `<CUID>\|<suffix>`) | ✅ |
| `cuid` | query `cuid` (biasanya sama dengan `devuid`) | ✅ |
| `zid` | query `zid` | ✅ |
| `oncetoken` | query `oncetoken` | ✅ |
| `channel` | query `channel` | ✅ |
| `version` | query `version` (`4.30.5`) | ✅ |
| `versioncode` | query `versioncode` (`713`) | ✅ |
| `lang` | query `lang` (`id_ID`) | ✅ |
| `userAgent` | header `User-Agent` request app | ✅ |
| `bdstoken` | URL `/api/list` | ⛔ opsional |
| `host` | default `https://dm.terabox.com` | ⛔ opsional |

Kalau sudah punya session dari tempat lain, cukup:
```bash
TBX_SESSION=/path/ke/session.json node bin/tbx.js list /
```

> Host **harus** `dm.terabox.com`. `www` dan `d` menjawab `31045 user not exists`.

## 📖 Penggunaan

```bash
node bin/tbx.js list /
node bin/tbx.js list /folder
node bin/tbx.js upload ./video.mp4 /video.mp4
node bin/tbx.js link "/foto.png"          # tempel URL ke Chrome/VLC
node bin/tbx.js download /video.mp4 video.mp4
node bin/tbx.js mkdir /backup
node bin/tbx.js mv /video.mp4 /backup
node bin/tbx.js rename /backup/video.mp4 rapat.mp4
node bin/tbx.js rm /backup/rapat.mp4 /backup
node bin/tbx.js search rapat
node bin/tbx.js trash
```

Modul (kalau dipakai dari skrip lain):

```js
const { makeClient } = require('./src/client');
const { upload } = require('./src/upload');

const tbx = makeClient();
await tbx.list('/');
await tbx.mkdir('/backup');
await upload('./video.mp4', '/backup/video.mp4');
await tbx.link('/backup/video.mp4');   // { ok, url, ttl_min }
await tbx.rename('/backup/video.mp4', 'rapat.mp4');
await tbx.rm(['/backup/rapat.mp4']);
```

## 🧪 Uji

```bash
npm run test:offline   # tanpa sesi & tanpa network (dipakai CI)
npm test               # uji semua perintah ke akun asli: buat /tbx_smoke, jalankan, hapus
```

`test:offline` memeriksa parsing `surl`, kegagalan sesi yang jelas, dan kelengkapan `help`; workflow `.github/workflows/test.yml` menjalankannya di setiap push/PR.

## 🩺 Kalau Ada Masalah

| Gejala | Arti | Tindakan |
|---|---|---|
| `SESI TIDAK VALID` / `errno -6` | `ndus` kedaluwarsa / di-revoke | harvest ulang, timpa `session.json` |
| `31045 user not exists` | host salah | pastikan `host` = `https://dm.terabox.com` |
| `HTTP 400` saat upload | potongan bukan 4 MiB | jangan ubah ukuran bagian |
| `HTTP 408` di satu bagian | koneksi lambat/putus | ulangi upload |
| `errno 2 param err` saat upload | `uploadid` tidak terkirim | pastikan memakai `src/upload.js` ini |

## ⚠️ Catatan

- `ndus` adalah kredensial hidup (cookie HttpOnly ±1 tahun) — **jangan** di-commit; `.gitignore` sudah mengecualikan `session.json`.
- Semua operasi memakai kuota/storage akun pemilik sesi.
- Tool hanya mencetak URL untuk `link`; tidak membuka browser/player otomatis.
- Endpoint `rename`/`move`/`copy` memakai `filelist` berisi objek (`{path,newname}` / `{path,dest}`), bukan array string.
- **Share:** `share-info <surl>` hanya membaca metadata + daftar file (tanpa login). Membuat share, mengambil `dlink` share, dan `share/transfer` (simpan permanen) **belum didukung** — endpoint-nya di balik verifikasi (`need verify`/`dragdrop`) dan pembuatan share hanya ada di web. Untuk menyimpan share, pakai tombol *Simpan ke TeraBox* di web/app, lalu file bisa dikelola lewat CLI ini.
- **Batas share:** file uji yang dipakai harus milik sendiri; `share-info` menampilkan `username` pemilik share untuk memastikan.
- Restore dari recycle bin belum ada: endpoint `/api/recycle/restore` masih menolak (`param err`); yang tersedia hanya lihat isi dan kosongkan.
