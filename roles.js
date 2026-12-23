// Pilihan role untuk uji coba (mode demo). Di mode API role ditentukan oleh akun yang masuk, jadi file ini tidak dipakai.
import { demoAccounts } from './ops-demo.js';
import { esc, labels, openForm, refresh } from './ui.js';

const roles = [
  ['tenant', 'Mencari dan menyewa kamar.', ['Cari kos dan ajukan booking', 'Lihat status booking dan kontrak', 'Kirim keluhan kamar']],
  ['owner', 'Pemilik kos.', ['Tambah properti dan atur status tayang', 'Setujui booking dan buat kontrak', 'Kelola kamar, inventaris, dan keluhan']],
  ['property_admin', 'Mengurus kos milik owner sehari-hari.', ['Hanya properti yang ditugaskan', 'Setujui booking dan tangani keluhan', 'Tidak bisa menambah atau menayangkan properti']],
  ['platform_admin', 'Mengatur akun di Kos Mate.', ['Ubah role dan status pengguna', 'Tetapkan pengelola untuk properti', 'Tidak mengurus booking atau kamar']]
];

let resetDone = false;

export function renderRolePicker(app, onChoose, onReset) {
  document.title = 'Pilih role - Kos Mate';
  app.innerHTML = `<section class="wrap role-picker">
    <h1 tabindex="-1">Pilih role</h1>
    <p class="ops-lead">Kamu mau mencoba Kos Mate sebagai siapa? Role bisa diganti kapan saja lewat tombol di atas.</p>
    ${resetDone ? '<p class="ops-flash" role="status">Data contoh sudah kembali ke awal.</p>' : ''}
    <p class="ops-flash is-error" role="alert" hidden></p>
    <div class="role-grid">${roles.map(([id, summary, points]) => `<button type="button" class="role-card" data-role-theme="${id}" data-choose-role="${id}">
      <strong>${labels.role[id]}</strong><span>${summary}</span>
      <span class="role-points">${points.map((text) => `<span>${text}</span>`).join('')}</span>
      <span class="role-enter">Masuk sebagai ${labels.role[id].toLowerCase()}</span>
    </button>`).join('')}</div>
    <p class="fine">Semua data adalah contoh. Perubahan terlihat oleh role lain dan tersimpan di browser ini saja.</p>
    <div class="ops-actions"><a class="back" href="#/">Lihat katalog tanpa memilih role</a>
      <button class="secondary" type="button" data-reset-demo>Reset data contoh</button></div>
    <dialog class="ops-dialog" aria-labelledby="ops-dialog-title"></dialog>
  </section>`;
  resetDone = false;
  const error = app.querySelector('[role=alert]');
  for (const button of app.querySelectorAll('[data-choose-role]')) {
    button.addEventListener('click', async () => {
      error.hidden = true;
      try {
        await onChoose(button.dataset.chooseRole);
      } catch (failure) {
        error.textContent = failure.serverMessage ?? 'Role ini gagal dibuka. Coba lagi.';
        error.hidden = false;
      }
    });
  }
  app.querySelector('[data-reset-demo]').addEventListener('click', () => openForm(app.querySelector('dialog'), {
    title: 'Reset data contoh?', submit: 'Reset data', danger: true,
    body: '<p>Semua booking, kontrak, keluhan, dan perubahan lain yang kamu buat di browser ini akan dihapus.</p>',
    onSubmit: onReset,
    onDone() { resetDone = true; refresh(); }
  }));
  app.querySelector('h1').focus();
}

// Halaman milik role lain: jelaskan, jangan alihkan diam-diam.
export function renderWrongRole(app, current, needed) {
  document.title = 'Bukan halaman role ini - Kos Mate';
  app.innerHTML = `<section class="wrap role-picker"><h1 tabindex="-1">Bukan halaman ${labels.role[current].toLowerCase()}</h1>
    <p class="ops-lead">Halaman ini untuk ${needed}. Ganti role untuk membukanya.</p>
    <a class="primary role-link" href="#/role">Ganti role</a></section>`;
  app.querySelector('h1').focus();
}

export function roleBadge(role) {
  return `<strong>${labels.role[role]}</strong><span class="demo-detail"> · ${esc(demoAccounts[role].name.replace(/ \(.*/, ''))}</span>`;
}
