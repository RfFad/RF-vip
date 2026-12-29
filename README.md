# MLBB VIP Queue

Antrean Mabar VIP: HTML, CSS, JavaScript, Firebase (Realtime Database + Authentication), GitHub Pages.
Disarankan dikerjakan lewat komputer.

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Halaman publik |
| `admin.html` | Login, dashboard admin, riwayat |
| `css/style.css` | Tampilan |
| `js/firebase-config.js` | **Satu-satunya file yang wajib Anda isi** |
| `js/db.js` | Operasi database dan transaksi |
| `js/admin.js`, `js/public.js`, `js/utils.js` | Logika halaman |
| `database.rules.json` | Security Rules |
| `assets/` | Logo dan ilustrasi hero |

## A. Siapkan Firebase (gratis, paket Spark)

1. Buka https://console.firebase.google.com, **Create project**.
2. Tambahkan **Web app** (ikon `</>`).
3. Buka **Realtime Database** > **Create database** (lokasi Singapore) > **locked mode**.
4. Salin `firebaseConfig` ke `js/firebase-config.js`. Isi juga `databaseURL` dengan alamat yang tampil di atas tab **Data** (diawali `https://`, diakhiri `.firebasedatabase.app` atau `.firebaseio.com`).
5. Tab **Rules**: hapus isinya, tempel seluruh isi `database.rules.json`, **Publish**.
6. **Authentication** > **Get started** > aktifkan **Email/Password**.
7. Tab **Users** > **Add user** untuk akun admin, lalu salin **User UID**.
8. Di **Realtime Database > Data**, tekan **+** dan buat: `admins` > (nama: UID tadi) = `true` (tipe boolean).
9. Disarankan: **Authentication > Settings > User actions**, matikan *Enable create*.

`apiKey` memang terlihat publik. Yang melindungi data adalah Rules.

## B. Coba di komputer (opsional)

File tidak bisa dibuka dengan klik dua kali karena memakai JavaScript module. Jalankan di folder ini:

    python -m http.server 8000

lalu buka http://localhost:8000 (atau pakai ekstensi **Live Server** di VS Code).

## C. Deploy ke GitHub Pages

1. Buat akun di https://github.com.
2. Klik **+** > **New repository**, nama misalnya `mlbb-vip-queue`, pilih **Public**, **Create repository**.
3. Klik **uploading an existing file**. Ekstrak ZIP, lalu seret **isi** folder (termasuk folder `css`, `js`, `assets`) ke halaman itu. `index.html` harus berada di tingkat paling atas.
4. Klik **Commit changes**.
5. Buka **Settings** > **Pages**. Source: **Deploy from a branch**, Branch: **main**, folder **/(root)**, **Save**.
6. Tunggu beberapa menit, muat ulang halaman itu sampai link muncul: `https://USERNAME.github.io/mlbb-vip-queue/`
7. Di Firebase: **Authentication > Settings > Authorized domains** > **Add domain** > `USERNAME.github.io`.

Halaman admin: `https://USERNAME.github.io/mlbb-vip-queue/admin.html`

Mengubah file nanti: edit di GitHub (ikon pensil), commit, tunggu sebentar, lalu muat ulang paksa (Ctrl+F5).

## D. Tes setelah online

1. Login admin, tambah 2 pemain.
2. Buka halaman utama di HP lain: data harus sudah ada.
3. Centang kedua pemain, tekan **Selesai 1 Match**: sisa match berkurang di kedua perangkat.
4. Cek bagian Riwayat.

## Cara kerja penting

- **Selesai 1 Match** bersifat atomik dan memakai nomor versi (`rev`), sehingga dua admin tidak saling menimpa. Pemain yang sisanya sudah berubah dilewati.
- **Total pemasukan** = jumlah pembayaran pemain yang masih tersimpan.
- **Tambah jatah** pemain lama: gunakan Edit.
- **Riwayat** hanya bisa dilihat admin dan tidak bisa diubah atau dihapus dari website.
- ID, username, dan pembayaran terlihat oleh semua pengunjung.

## Batas gratis (Spark)

100 koneksi bersamaan, 1 GB penyimpanan, 10 GB unduhan per bulan.

## Ganti gambar hero

Gambar bawaan adalah ilustrasi buatan sendiri, bukan karakter resmi Mobile Legends.
Untuk memakai gambar lain yang boleh Anda gunakan, simpan di `assets/` (misalnya `hero.png`) lalu ubah `src="assets/hero.svg"` di `index.html`.

## Masalah umum

| Gejala | Penyebab |
|---|---|
| "Firebase belum dikonfigurasi" | Masih ada `ISI_` (termasuk `databaseURL`) |
| "Bukan akun admin" | Nama di bawah `admins` tidak sama dengan UID |
| "Akses ditolak" / data tidak dimuat | Rules belum di-Publish, atau `admins/UID` belum dibuat |
| "Email atau password salah" | Akun belum dibuat di Authentication |
| Halaman 404 | `index.html` tidak di tingkat teratas, atau Pages belum selesai |

## Overlay untuk live streaming

Link: `https://USERNAME.github.io/NAMA-REPO/overlay.html` (bisa disalin dari halaman admin).

- Tambahkan sebagai **Browser Source** (OBS) atau **Web widget / URL** (aplikasi HP yang mendukung).
- Ukuran yang disarankan: lebar 420, tinggi 520.
- Tambahkan `?max=3` di akhir link untuk mengatur jumlah antrean berikutnya yang tampil (bawaan 5).
- Hanya username, status, dan sisa match yang tampil.
- Tiap overlay yang terbuka dihitung satu koneksi database.
