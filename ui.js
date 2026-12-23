// Label status, format, dan form yang dipakai bersama oleh halaman penyewa dan panel operasional.

export const labels = {
  booking: { pending: 'Menunggu persetujuan', approved: 'Disetujui', confirmed: 'Dikonfirmasi', rejected: 'Ditolak', cancelled: 'Dibatalkan', expired: 'Kedaluwarsa' },
  contract: { draft: 'Draf', scheduled: 'Terjadwal', active: 'Aktif', completed: 'Selesai', terminated: 'Dihentikan' },
  room: { available: 'Tersedia', maintenance: 'Perbaikan', unavailable: 'Tidak disewakan' },
  condition: { good: 'Baik', fair: 'Cukup', damaged: 'Rusak', missing: 'Hilang' },
  complaint: { open: 'Baru', in_progress: 'Diproses', resolved: 'Selesai ditangani', closed: 'Ditutup', rejected: 'Ditolak' },
  listing: { draft: 'Draf', published: 'Tayang', paused: 'Dijeda', archived: 'Diarsipkan' },
  account: { active: 'Aktif', suspended: 'Ditangguhkan', deactivated: 'Dinonaktifkan' },
  role: { tenant: 'Penyewa', owner: 'Owner', property_admin: 'Pengelola properti', platform_admin: 'Admin platform' }
};
const tone = {
  pending: 'warn', approved: 'info', confirmed: 'ok', rejected: 'muted', cancelled: 'muted', expired: 'muted',
  draft: 'warn', scheduled: 'info', active: 'ok', completed: 'muted', terminated: 'muted',
  available: 'ok', maintenance: 'warn', unavailable: 'muted',
  good: 'ok', fair: 'info', damaged: 'bad', missing: 'bad',
  open: 'bad', in_progress: 'warn', resolved: 'ok', closed: 'muted',
  published: 'ok', paused: 'warn', archived: 'muted',
  suspended: 'warn', deactivated: 'muted'
};

export const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dayFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' });
const timeFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const htmlCharacters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => htmlCharacters[character]);
export const day = (value) => dayFormat.format(new Date(value.slice(0, 10) + 'T12:00:00'));
export const moment = (value) => timeFormat.format(new Date(value));
export const badge = (group, status) => `<span class="ops-badge" data-tone="${tone[status] ?? 'info'}">${esc(labels[group][status] ?? status)}</span>`;
export const empty = (text) => `<p class="ops-empty">${text}</p>`;

// Server menandai hold yang lewat paling lambat 5 menit kemudian, jadi bandingkan juga dengan jam sekarang.
export const holdOver = (booking) => ['pending', 'approved'].includes(booking.status) && Date.parse(booking.holdExpiresAt) <= Date.now();
export const bookingBadge = (booking) => holdOver(booking) ? '<span class="ops-badge" data-tone="muted">Hold lewat</span>' : badge('booking', booking.status);

export function filterForm(name, group, value, label = 'Status') {
  return `<form class="ops-filter"><label>${label}<select name="${name}"><option value="">Semua</option>
    ${Object.entries(labels[group]).map(([id, text]) => `<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`).join('')}
  </select></label></form>`;
}

// link(page) mengembalikan hash untuk halaman tersebut.
export function pager(meta, link) {
  if (!meta || meta.totalPages <= 1) return '';
  const button = (page, text) => `<a class="secondary" href="${esc(link(page))}">${text}</a>`;
  return `<nav class="ops-pager" aria-label="Halaman">${meta.page > 1 ? button(meta.page - 1, 'Sebelumnya') : ''}
    <span>Halaman ${meta.page} dari ${meta.totalPages} · ${meta.total} data</span>
    ${meta.page < meta.totalPages ? button(meta.page + 1, 'Berikutnya') : ''}</nav>`;
}

export function timeline(updates) {
  return `<ol class="ops-timeline">${updates.map((update) => `<li>
    <p>${badge('complaint', update.status)} <span class="ops-meta">${moment(update.createdAt)} · ${esc(update.updatedBy)}</span></p>
    ${update.note ? `<p>${esc(update.note)}</p>` : ''}
    ${update.attachments?.length ? `<p class="ops-meta">${update.attachments.length} lampiran (belum bisa dibuka dari web)</p>` : ''}
  </li>`).join('')}</ol>`;
}

export function message(failure) {
  if (failure?.name === 'TypeError') return 'Tidak bisa terhubung ke backend Kos Mate.';
  if (failure?.name === 'TimeoutError') return 'Backend terlalu lama merespons. Coba lagi.';
  if (failure?.details?.length) return failure.details.map((item) => item.message).join(' ');
  return failure?.serverMessage || {
    FORBIDDEN: 'Akun ini tidak punya akses ke data tersebut.',
    VALIDATION_ERROR: 'Periksa kembali isian form.'
  }[failure?.code] || 'Permintaan gagal. Coba lagi.';
}

export function refresh() {
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function go(hash) {
  if (location.hash === hash) refresh();
  else location.hash = hash;
}

// Form dengan satu tombol submit dan elemen [role=alert]. Bila gagal, isian tetap ada dan pesan ditampilkan.
// onFailure boleh mengembalikan true bila kegagalan sudah ditangani (misalnya sesi berakhir).
export function bindForm(form, { onSubmit, onDone, onFailure }) {
  const error = form.querySelector('[role=alert]');
  const button = form.querySelector('button[type=submit]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    error.hidden = true;
    try {
      const result = await onSubmit(new FormData(form));
      if (form.isConnected) onDone(result);
    } catch (failure) {
      if (!form.isConnected || onFailure?.(failure)) return;
      error.textContent = message(failure);
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}

export function openForm(dialog, { title, body = '', submit, danger = false, onSubmit, onDone, onFailure }) {
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="ops-dialog-title">${esc(title)}</h2>
      <form method="dialog"><button class="close" type="submit" aria-label="Tutup">×</button></form></div>
    <form class="ops-form">${body}<p class="form-error" role="alert" hidden></p>
      <div class="ops-actions"><button class="primary${danger ? ' is-danger' : ''}" type="submit">${esc(submit)}</button>
      <button class="secondary" type="button" data-cancel>Batal</button></div></form>`;
  const form = dialog.querySelector('form.ops-form');
  form.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  bindForm(form, {
    onSubmit,
    onDone(result) { dialog.close(); onDone(result); },
    onFailure(failure) {
      const handled = onFailure?.(failure);
      if (handled) dialog.close();
      return handled;
    }
  });
  dialog.showModal();
  (form.querySelector('input, select, textarea') ?? form.querySelector('button[type=submit]')).focus();
  return form;
}
