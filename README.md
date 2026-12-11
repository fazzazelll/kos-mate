# Kos Mate Frontend

Demo frontend pencarian kos. Buat perubahan di `C:\kos mate\kosmate-frontend`.

## Jalankan lokal

Dari folder ini, jalankan `npm start`, lalu buka http://127.0.0.1:4173/. Perlu Node.js, tanpa paket tambahan untuk frontend. Pakai `npm run check` untuk validasi sintaks.

## Uji dengan backend terbaru

Backend di `../kosmate_backend_baru.zip` membutuhkan database revisi 0014. Jalankan backend dan database sesuai README paket tersebut. Untuk frontend lokal, backend perlu mengizinkan origin `http://127.0.0.1:4173` di `CORS_ORIGIN`.

```powershell
$env:KOSMATE_API_BASE_URL = 'http://localhost:3000/api/v1'
npm.cmd start
```

Setelan yang sama bisa dipakai saat `npm run build`. URL API bersifat publik. Simpan kredensial di backend. Jika variabel kosong, frontend memakai data contoh.

Mode API membaca daftar fasilitas, katalog, detail properti, dan ketersediaan tanggal. Filter harga dan fasilitas diterapkan API. Pencarian nama dan lokasi di frontend menyaring hasil yang sudah difilter tersebut karena endpoint saat ini hanya mendukung lokasi persis. API belum mengirim foto properti.

Untuk menguji booking, pakai akun dengan role `tenant`. Pilih kamar dan cek periode sewa, masuk bila diminta, lalu tekan **Ajukan booking**. Hasil pengajuan muncul di **Booking Saya**. Saat koneksi terputus, **Coba kirim lagi** mengirim tanggal yang sama dengan kunci yang sama. Token login hanya aktif di halaman sampai dimuat ulang atau keluar. Kunci pengajuan yang belum terkonfirmasi tersimpan di tab bila browser mengizinkan penyimpanan sesi. Jalankan frontend di localhost atau HTTPS agar pembuatan kunci melalui Web Crypto tersedia.

## Alur demo

Cari lokasi atau nama kos, gabungkan filter harga dan fasilitas, buka detail, lalu pilih kamar yang tersedia. Tentukan tanggal masuk dan lama sewa untuk melihat ringkasan simulasi. Coba juga filter tanpa hasil dan kamar berstatus penuh.

## Handoff GPT dan Claude

- `data.js` menyediakan pencarian, detail, ketersediaan, dan simulasi pemesanan. Nama, harga, fasilitas, dan foto adalah ilustrasi. Booking demo tidak mengubah ketersediaan.
- `app.js` menangani tampilan, navigasi berbasis hash, filter, dan dialog booking.
- `api.js` berisi klien API berdasarkan `docs/API_REFERENCE.md` dari paket backend terbaru. Referensi domain adalah `../database_kosmate/database/migrations/0014_revisi_penyederhanaan.sql`.
- Untuk publish statis, jalankan `npm run build` lalu gunakan folder `dist` sebagai output. Rute detail berbasis hash dan tidak memerlukan aturan rewrite di hosting. Bagikan URL hasil deploy setelah alur pencarian dan booking diuji lewat URL tersebut.
