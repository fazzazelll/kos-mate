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

Mode API membaca daftar fasilitas, katalog, detail properti, dan ketersediaan tanggal. Urutan hasil (terbaru, harga) juga dikerjakan API. Filter harga dan fasilitas diterapkan API. Pencarian nama dan lokasi di frontend menyaring hasil yang sudah difilter tersebut karena endpoint saat ini hanya mendukung lokasi persis. API belum mengirim foto properti.

Untuk menguji booking, pakai akun dengan role `tenant` atau daftar akun baru dari dialog masuk (hasil pendaftaran selalu `tenant`). Pilih kamar dan cek periode sewa, masuk bila diminta, lalu tekan **Ajukan booking**. Hasil pengajuan muncul di **Booking Saya**. Saat koneksi terputus, **Coba kirim lagi** mengirim tanggal yang sama dengan kunci yang sama. Token login hanya aktif di halaman sampai dimuat ulang atau keluar. Kunci pengajuan yang belum terkonfirmasi tersimpan di tab bila browser mengizinkan penyimpanan sesi. Jalankan frontend di localhost atau HTTPS agar pembuatan kunci melalui Web Crypto tersedia.

## Halaman penyewa

- **Booking Saya** (`#/booking-saya`): filter status, detail booking beserta kontraknya, dan pembatalan selama booking masih menunggu atau disetujui.
- **Keluhan** (`#/keluhan`): daftar, detail dengan riwayat penanganan, dan pembuatan keluhan. Backend hanya menerima keluhan untuk kamar dengan kontrak `active`. Karena belum ada endpoint daftar kontrak untuk penyewa, pilihan kamar dibaca dari detail setiap booking yang dikonfirmasi.

Dalam mode demo, role penyewa memakai akun contoh Nadia Putri. Datanya sama dengan panel operasional, jadi booking dan keluhan yang dibuat penyewa langsung terlihat di sana.

## Panel operasional (owner dan pengelola)

Mode API: buka **Operasional** di header (`#/operasional`). Mode demo: pilih role (lihat Alur demo). Panel ini untuk role `owner` dan `property_admin`. Akun `platform_admin` mendapat menu sendiri (lihat bawah), dan `tenant` ditolak. Isinya:

- **Ringkasan**: jumlah booking menunggu, booking disetujui tanpa kontrak, kontrak draf, keluhan baru/diproses, status kamar, dan barang rusak/hilang.
- **Booking**: setujui atau tolak (alasan opsional), lalu buat kontrak draf dari booking yang disetujui (uang jaminan diisi di form).
- **Kontrak**: `draft → scheduled → active → completed`, atau hentikan. Tombol Aktifkan nonaktif sebelum tanggal mulai (backend juga menolak dengan `CONTRACT_NOT_STARTED`). Selesai dan Hentikan meminta konfirmasi.
- **Kamar**: tambah kamar, ubah data, status, dan harga, serta atur fasilitas kamar. Menghapus fasilitas juga menghapus catatan inventarisnya di backend.
- **Inventaris**: filter kondisi/kamar, catat hasil pengecekan (kondisi, jumlah, catatan).
- **Keluhan**: daftar, detail dengan riwayat, tambah catatan progres atau ubah status sesuai alur backend.
- **Properti**: ubah data dan fasilitas bersama. Owner juga bisa menambah properti (tersimpan sebagai draf), menerbitkan, menjeda, dan mengarsipkan. Pengelola tidak bisa mengubah status tayang dari frontend, karena backend tidak mengizinkannya membaca properti yang tidak tayang.

Halaman `platform_admin` di menu yang sama:

- **Pengguna**: cari akun, saring role dan status, ubah role atau status akun. Akun sendiri tidak bisa diubah.
- **Pengelola properti**: tetapkan atau lepas pengelola. Backend belum punya daftar semua properti untuk admin, jadi properti yang tidak tampil di pencarian diatur lewat ID.

Akun uji: `admin@example.com`.

Wilayah properti hanya bisa dipilih dari `GET /reference/regions`. Daftar di backend saat ini berisi DKI Jakarta, Jawa Barat, dan Banten, jadi **properti di Malang belum bisa didaftarkan** sampai tim backend menambah wilayahnya di `src/common/regions.js`.

Owner melihat propertinya dari `GET /owner/properties`. **Backend belum punya endpoint daftar properti untuk `property_admin`**, jadi pengelola memasukkan ID properti sekali, lalu panel memeriksanya ke API (403 berarti bukan properti yang dikelolanya). Bila tim backend menambahkan endpoint seperti `GET /me/managed-properties`, form ini bisa diganti.

Token panel terpisah dari login penyewa dan hanya ada di memori halaman. Tanpa `KOSMATE_API_BASE_URL`, panel memakai API tiruan di `ops-demo.js`. Alur status dan pesan error-nya meniru backend.

Akun uji dari seed backend (kata sandi `KosMate#Demo2026`): `budi.owner@example.com` (owner) dan `rina.pengelola@example.com` (property_admin, properti ID 2).

## Alur demo

Tanpa `KOSMATE_API_BASE_URL`, situs dibuka dengan halaman **Pilih role** (`#/role`): penyewa, owner, pengelola properti, atau admin platform. Hanya satu role aktif pada satu waktu. Nama dan warna role tampil di header, menu mengikuti role, dan halaman milik role lain ditolak dengan penjelasan. **Ganti role** ada di header. Perubahan data terbawa saat berganti role dan tersimpan di `localStorage` browser (kunci `kosmate-demo-v1`), jadi tetap ada setelah dimuat ulang dan terlihat di tab lain, tetapi tidak di browser atau perangkat lain. Role diingat per tab. **Reset data contoh** ada di halaman Pilih role. Naikkan versi kunci di `ops-demo.js` bila bentuk data contoh berubah. Di mode API halaman ini tidak ada, karena role mengikuti akun.

Cari lokasi atau nama kos, gabungkan filter harga dan fasilitas, buka detail, lalu pilih kamar yang tersedia. Isi tanggal masuk dan lama sewa, tekan **Cek ketersediaan**, lalu **Ajukan booking**. Ganti role ke owner untuk menyetujui booking dan membuat kontrak, lalu kembali ke penyewa untuk melihat hasilnya. Kontrak hanya bisa diaktifkan bila tanggal masuk sudah tiba, jadi pakai tanggal hari ini untuk mencoba alur sampai keluhan. Properti yang diterbitkan owner juga muncul di katalog bila punya kamar tersedia.

## Handoff GPT dan Claude

- `app.js` menangani tampilan, navigasi berbasis hash, filter, dan dialog booking.
- `tenant.js` berisi halaman penyewa. `operations.js` berisi panel operasional. `operations.css` dipakai keduanya.
- `ui.js` berisi label status, format, dan form yang dipakai bersama. `ops-demo.js` adalah API tiruan untuk mode demo, termasuk katalog dan booking. Nama, harga, dan foto di dalamnya adalah ilustrasi.
- `roles.js` berisi pilihan role untuk mode demo.
- `admin.js` berisi halaman `platform_admin`.
- `api.js` berisi klien API berdasarkan `docs/API_REFERENCE.md` dari paket backend terbaru. Referensi domain adalah `../database_kosmate/database/migrations/0014_revisi_penyederhanaan.sql`.
- Untuk publish statis, jalankan `npm run build` lalu gunakan folder `dist` sebagai output. Rute detail berbasis hash dan tidak memerlukan aturan rewrite di hosting. Bagikan URL hasil deploy setelah alur pencarian dan booking diuji lewat URL tersebut.
