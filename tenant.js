// Halaman penyewa: daftar dan detail booking, pembatalan, serta keluhan kamar yang sedang disewa.
import { badge, bookingBadge, day, empty, esc, filterForm, go, holdOver, message, moment, openForm, pager, refresh, rupiah, timeline } from './ui.js';

export const tenantRoute = /^#\/(booking-saya|keluhan)(?:\/([1-9][0-9]*))?(?:\?(.*))?$/;

let flash = null;

const link = (section, query) => {
  const search = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
  return `#/${section}${search.size ? '?' + search : ''}`;
};

// Backend tidak punya daftar kontrak untuk penyewa. Kontrak dibaca dari detail tiap booking yang sudah dikonfirmasi.
async function activeRooms(client, token, signal) {
  const bookings = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const { data, meta } = await client.getMyBookings(token, { status: 'confirmed', page }, signal);
    bookings.push(...data);
    totalPages = meta.totalPages;
  }
  const details = await Promise.all(bookings.map(({ id }) => client.getBooking(token, id, signal)));
  const rooms = details.filter(({ contract }) => contract?.status === 'active')
    .map(({ room, property }) => [room.id, `${property.name} · Kamar ${room.roomNumber}`]);
  return [...new Map(rooms)];
}

function bindFilter(panel, section) {
  panel.querySelector('.ops-filter select').addEventListener('change', (event) => {
    location.hash = link(section, { status: event.target.value });
  });
}

async function bookingList({ client, token, panel, query, signal }) {
  const status = query.get('status') ?? '';
  const { data, meta } = await client.getMyBookings(token, { status, page: query.get('page') ?? 1 }, signal);
  if (signal.aborted) return;
  panel.innerHTML = filterForm('status', 'booking', status) + (data.length ? `<ul class="ops-list">${data.map((item) => `<li class="ops-item">
      <div class="ops-item-main">
        <h2><a href="#/booking-saya/${esc(item.id)}">${esc(item.property.name)} · Kamar ${esc(item.room.roomNumber)}</a></h2>
        <p>${day(item.requestedStartDate)} – ${day(item.requestedEndDate)}</p>
        <p class="ops-meta">Booking #${esc(item.id)} · diajukan ${moment(item.requestedAt)}</p>
      </div>
      <div class="ops-item-side">${bookingBadge(item)}<a class="secondary" href="#/booking-saya/${esc(item.id)}">Lihat detail</a></div>
    </li>`).join('')}</ul>` : empty(status ? 'Tidak ada booking dengan status ini.' : 'Belum ada booking. Pilih kamar di halaman pencarian untuk mengajukan.')) +
    pager(meta, (page) => link('booking-saya', { status, page }));
  bindFilter(panel, 'booking-saya');
}

function bookingNote(item) {
  if (holdOver(item)) return 'Batas waktu booking ini sudah lewat. Ajukan ulang bila masih membutuhkan kamar.';
  return {
    pending: `Menunggu keputusan pengelola. Kamar ditahan untukmu sampai ${item.holdExpiresAt ? moment(item.holdExpiresAt) : 'ada keputusan'}.`,
    approved: `Booking disetujui. Pengelola perlu membuat kontrak sebelum ${item.holdExpiresAt ? moment(item.holdExpiresAt) : 'batas waktunya'}.`,
    confirmed: 'Kontrak sudah dibuat dari booking ini.',
    rejected: 'Pengelola menolak booking ini.',
    cancelled: 'Kamu membatalkan booking ini.',
    expired: 'Batas waktu booking ini sudah lewat. Ajukan ulang bila masih membutuhkan kamar.'
  }[item.status] ?? '';
}

async function bookingDetail({ client, token, panel, dialog, heading, signal, onFailure }, bookingId) {
  const item = await client.getBooking(token, bookingId, signal);
  if (signal.aborted) return;
  heading.textContent = item.property.name;
  const { contract } = item;
  const canCancel = ['pending', 'approved'].includes(item.status) && !holdOver(item);
  panel.innerHTML = `<a class="back" href="#/booking-saya">Kembali ke daftar booking</a>
    <div class="ops-detail">
      <div class="ops-card">
        <p>${bookingBadge(item)} <span class="ops-meta">Booking #${esc(item.id)} · diajukan ${moment(item.requestedAt)}</span></p>
        <p>${bookingNote(item)}</p>
        ${item.cancellationReason ? `<p>Alasan: ${esc(item.cancellationReason)}</p>` : ''}
        <dl class="summary">
          <div><dt>Kamar</dt><dd>${esc(item.room.roomNumber)}</dd></div>
          <div><dt>Masuk</dt><dd>${day(item.requestedStartDate)}</dd></div>
          <div><dt>Selesai</dt><dd>${day(item.requestedEndDate)}</dd></div>
          ${contract ? '' : `<div><dt>Harga kamar saat ini</dt><dd>${rupiah.format(item.room.monthlyRent)} / bulan</dd></div>`}
          ${item.decisionBy ? `<div><dt>Diputuskan oleh</dt><dd>${esc(item.decisionBy.name)}</dd></div>` : ''}
        </dl>
        ${canCancel ? '<div class="ops-actions"><button class="secondary" type="button" data-cancel-booking>Batalkan booking</button></div>' : ''}
      </div>
      <div class="ops-card"><h2>Kontrak</h2>${contract ? `<p>${badge('contract', contract.status)}</p>
        <dl class="summary">
          <div><dt>Periode</dt><dd>${day(contract.startDate)} – ${day(contract.endDate)}</dd></div>
          <div><dt>Sewa</dt><dd>${rupiah.format(contract.monthlyRent)} / bulan</dd></div>
          <div><dt>Uang jaminan</dt><dd>${rupiah.format(contract.depositAmount ?? 0)}</dd></div>
          <div><dt>Ditandatangani</dt><dd>${contract.signedAt ? moment(contract.signedAt) : 'Belum'}</dd></div>
        </dl>${contract.status === 'active' ? '<p><a href="#/keluhan">Laporkan masalah di kamar ini</a></p>' : ''}`
        : '<p>Belum ada kontrak untuk booking ini.</p>'}</div>
    </div>`;
  panel.querySelector('[data-cancel-booking]')?.addEventListener('click', () => {
    openForm(dialog, {
      title: 'Batalkan booking?', submit: 'Batalkan booking', danger: true,
      body: `<p>${esc(item.property.name)} · Kamar ${esc(item.room.roomNumber)}. Pembatalan tidak bisa dikembalikan, dan kamar bisa dipesan orang lain.</p>
        <label>Alasan (opsional, terlihat oleh pengelola)<textarea name="reason" maxlength="500" rows="3"></textarea></label>`,
      onSubmit: (values) => client.cancelBooking(token, item.id, values.get('reason').trim()),
      onDone() { flash = `Booking #${item.id} dibatalkan.`; refresh(); },
      onFailure
    });
  });
}

async function complaintList({ client, token, panel, actions, dialog, query, signal, onFailure }) {
  const status = query.get('status') ?? '';
  const [{ data, meta }, rooms] = await Promise.all([
    client.getMyComplaints(token, { status, page: query.get('page') ?? 1 }, signal),
    activeRooms(client, token, signal)
  ]);
  if (signal.aborted) return;
  if (rooms.length) actions.innerHTML = '<button class="primary" type="button">Buat keluhan</button>';
  panel.innerHTML = (rooms.length ? '' : '<p class="fine">Keluhan baru hanya bisa dibuat untuk kamar dengan kontrak yang sedang aktif.</p>') +
    filterForm('status', 'complaint', status) + (data.length ? `<ul class="ops-list">${data.map((item) => `<li class="ops-item">
      <div class="ops-item-main">
        <h2><a href="#/keluhan/${esc(item.id)}">${esc(item.title)}</a></h2>
        <p>${esc(item.category.label)} · ${esc(item.property.name)}, Kamar ${esc(item.room.roomNumber)}</p>
        <p class="ops-meta">Keluhan #${esc(item.id)} · dibuat ${moment(item.createdAt)}</p>
      </div>
      <div class="ops-item-side">${badge('complaint', item.status)}</div>
    </li>`).join('')}</ul>` : empty(status ? 'Tidak ada keluhan dengan status ini.' : 'Belum ada keluhan.')) +
    pager(meta, (page) => link('keluhan', { status, page }));
  bindFilter(panel, 'keluhan');
  const create = actions.querySelector('button');
  create?.addEventListener('click', async () => {
    let categories;
    create.disabled = true;
    try {
      categories = await client.getComplaintCategories(signal);
    } catch (failure) {
      if (!signal.aborted) panel.insertAdjacentHTML('afterbegin', `<p class="ops-flash is-error" role="alert">${esc(message(failure))}</p>`);
      return;
    } finally {
      create.disabled = false;
    }
    if (signal.aborted) return;
    openForm(dialog, {
      title: 'Buat keluhan', submit: 'Kirim keluhan',
      body: `<label>Kamar<select name="roomId" required>${rooms.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select></label>
        <label>Kategori<select name="category" required><option value="">Pilih kategori</option>${categories.map((item) =>
          `<option value="${esc(item.code)}">${esc(item.label)} (${esc(item.description)})</option>`).join('')}</select></label>
        <label>Judul<input name="title" maxlength="180" required></label>
        <label>Ceritakan masalahnya<textarea name="description" maxlength="5000" rows="5" required></textarea></label>`,
      onSubmit: (values) => client.createComplaint(token, {
        roomId: values.get('roomId'), category: values.get('category'),
        title: values.get('title').trim(), description: values.get('description').trim()
      }),
      onDone(item) { flash = 'Keluhan terkirim ke pengelola.'; go('#/keluhan/' + item.id); },
      onFailure
    });
  });
}

async function complaintDetail({ client, token, panel, heading, signal }, complaintId) {
  const item = await client.getComplaint(token, complaintId, signal);
  if (signal.aborted) return;
  heading.textContent = item.title;
  panel.innerHTML = `<a class="back" href="#/keluhan">Kembali ke daftar keluhan</a>
    <div class="ops-detail">
      <div class="ops-card"><p>${badge('complaint', item.status)} <span class="ops-meta">${esc(item.category.label)} · ${esc(item.property.name)}, Kamar ${esc(item.room.roomNumber)}</span></p>
        <p>${esc(item.description)}</p></div>
      <div class="ops-card"><h2>Riwayat penanganan</h2>${timeline(item.updates)}</div>
    </div>`;
}

export async function renderTenant(app, signal, { client, session, openLogin, endSession }) {
  const [, section, id, search] = location.hash.match(tenantRoute);
  const title = section === 'keluhan' ? 'Keluhan' : 'Booking Saya';
  document.title = title + ' — Kos Mate';
  app.innerHTML = `<section class="wrap tenant">
    <nav class="tenant-tabs" aria-label="Menu penyewa">
      <a href="#/booking-saya"${section === 'booking-saya' ? ' aria-current="page"' : ''}>Booking</a>
      <a href="#/keluhan"${section === 'keluhan' ? ' aria-current="page"' : ''}>Keluhan</a>
    </nav>
    <header class="ops-head"><h1 tabindex="-1">${title}</h1><div class="ops-head-actions"></div></header>
    ${flash ? `<p class="ops-flash" role="status">${esc(flash)}</p>` : ''}
    <div class="tenant-panel"><p role="status">Memuat…</p></div>
    <dialog class="ops-dialog" aria-labelledby="ops-dialog-title"></dialog>
  </section>`;
  flash = null;
  const heading = app.querySelector('h1');
  const panel = app.querySelector('.tenant-panel');
  heading.focus();
  if (!session) {
    panel.innerHTML = '<p>Masuk dengan akun penyewa untuk melihat booking dan keluhanmu.</p><button class="primary" type="button">Masuk</button>';
    panel.querySelector('button').addEventListener('click', openLogin);
    return;
  }
  const onFailure = (failure) => {
    if (failure.status !== 401) return false;
    endSession();
    return true;
  };
  const ctx = {
    client, token: session.token, panel, heading, signal, onFailure, query: new URLSearchParams(search),
    actions: app.querySelector('.ops-head-actions'), dialog: app.querySelector('dialog')
  };
  try {
    if (section === 'keluhan') await (id ? complaintDetail(ctx, id) : complaintList(ctx));
    else await (id ? bookingDetail(ctx, id) : bookingList(ctx));
  } catch (failure) {
    if (signal.aborted || onFailure(failure)) return;
    panel.innerHTML = `<p class="ops-flash is-error" role="alert">${esc(failure.status === 404 ? 'Data tidak ditemukan.' : message(failure))}</p>
      <button class="secondary" type="button">Coba lagi</button>`;
    panel.querySelector('button').addEventListener('click', refresh);
  }
}
