// Panel operasional untuk owner dan property_admin. Halaman platform_admin ada di admin.js.
// Mode API memakai endpoint backend (docs/API_REFERENCE.md). Tanpa KOSMATE_API_BASE_URL, panel memakai
// API tiruan di ops-demo.js dengan bentuk data dan alur status yang sama.
import { renderAdmin } from './admin.js';
import { demoAccounts, demoApi } from './ops-demo.js';
import { badge, bindForm, bookingBadge, day, empty, esc, filterForm, go, holdOver, labels, message, moment, openForm, pager, refresh, rupiah, timeline } from './ui.js';

const base = '#/operasional';
const tabs = [
  ['ringkasan', 'Ringkasan'], ['booking', 'Booking'], ['kontrak', 'Kontrak'],
  ['kamar', 'Kamar'], ['inventaris', 'Inventaris'], ['keluhan', 'Keluhan'], ['properti', 'Properti']
];
const staffRoles = ['owner', 'property_admin', 'platform_admin'];

// Alur status mengikuti backend (contracts.validation.js dan complaints.validation.js).
const contractNext = { draft: ['scheduled', 'terminated'], scheduled: ['active', 'terminated'], active: ['completed', 'terminated'] };
const contractActions = { scheduled: 'Tandai sudah ditandatangani', active: 'Aktifkan', completed: 'Tandai selesai', terminated: 'Hentikan' };
const complaintNext = { open: ['in_progress', 'resolved', 'rejected'], in_progress: ['resolved', 'rejected'], resolved: ['closed', 'in_progress'] };

let staff = null;
let flash = null;

function client(api) {
  return api ?? demoApi;
}

function route(propertyId, tab = 'ringkasan', extra = '', query) {
  const path = [base, 'p', propertyId, tab, extra].filter(Boolean).map(String).map((part, index) => index ? encodeURIComponent(part) : part).join('/');
  const search = query && new URLSearchParams(Object.entries(query).filter(([, value]) => value !== '' && value != null));
  return path + (search?.size ? '?' + search : '');
}

function handleAuthFailure(failure) {
  if (failure?.status !== 401) return false;
  staff = null;
  flash = { text: 'Sesi berakhir. Masuk lagi untuk melanjutkan.', error: true };
  go(base);
  return true;
}

function logout() {
  staff = null;
  flash = { text: 'Kamu sudah keluar dari panel operasional.' };
  go(base);
}

// ---------- Login ----------

function loginView(app, api, signal) {
  document.title = 'Masuk operasional - Kos Mate';
  const demo = !api;
  app.innerHTML = `<section class="wrap ops-login">
    <p class="eyebrow">Panel operasional${demo ? ' · Data simulasi' : ''}</p>
    <h1 tabindex="-1">Kelola kos</h1>
    <p class="ops-lead">Untuk owner dan pengelola properti: kelola properti dan kamar, setujui booking, buat kontrak, cek inventaris, dan tangani keluhan. Admin platform mengatur akun dan pengelola.</p>
    ${flashHtml()}
    ${demo ? `<div class="ops-role-grid">
        <button type="button" data-demo="owner"><strong>Masuk sebagai owner</strong><span>${esc(demoAccounts.owner.name)} · 2 properti</span></button>
        <button type="button" data-demo="property_admin"><strong>Masuk sebagai pengelola</strong><span>${esc(demoAccounts.property_admin.name)} · mengelola Rumah Meranti</span></button>
        <button type="button" data-demo="platform_admin"><strong>Masuk sebagai admin platform</strong><span>${esc(demoAccounts.platform_admin.name)} · akun dan pengelola</span></button>
      </div><p class="fine">Mode demo: semua perubahan hanya tersimpan sampai halaman dimuat ulang.</p>`
    : `<form class="ops-card ops-form" id="ops-login">
        <label>Email<input type="email" name="email" autocomplete="username" required></label>
        <label>Kata sandi<input type="password" name="password" autocomplete="current-password" required></label>
        <p class="form-error" role="alert" hidden></p>
        <button class="primary" type="submit">Masuk</button>
      </form>`}
    <a class="back" href="#/">Kembali ke pencarian kos</a>
  </section>`;
  app.querySelector('h1').focus();

  const start = async (result) => {
    if (!staffRoles.includes(result.user.role)) throw Object.assign(new Error('role'), { roleRejected: true });
    const next = { token: result.accessToken, user: result.user, properties: [] };
    if (result.user.role === 'owner') {
      const { data } = await client(api).getOwnerProperties(next.token, signal);
      next.properties = data.map(({ id, name, listingStatus }) => ({ id: String(id), name, listingStatus }));
    }
    staff = next;
    go(staff.properties.length ? route(staff.properties[0].id) : base);
  };

  for (const button of app.querySelectorAll('[data-demo]')) {
    button.addEventListener('click', async () => {
      try {
        await start(await client(api).demoLogin(button.dataset.demo));
      } catch (failure) {
        flash = { text: message(failure), error: true };
        refresh();
      }
    });
  }
  const form = app.querySelector('#ops-login');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    const error = form.querySelector('[role=alert]');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Memproses…';
    error.hidden = true;
    try {
      await start(await api.login(form.elements.email.value.trim(), form.elements.password.value));
    } catch (failure) {
      if (!form.isConnected) return;
      error.textContent = failure.roleRejected ? 'Panel ini untuk owner, pengelola properti, dan admin platform.'
        : failure.code === 'INVALID_CREDENTIALS' ? 'Email atau kata sandi salah.'
        : failure.code === 'ACCOUNT_NOT_ACTIVE' ? 'Akun ini sedang tidak aktif.' : message(failure);
      error.hidden = false;
    } finally {
      form.elements.password.value = '';
      button.disabled = false;
      button.textContent = 'Masuk';
    }
  });
}

function flashHtml() {
  if (!flash) return '';
  const html = `<p class="ops-flash${flash.error ? ' is-error' : ''}" role="${flash.error ? 'alert' : 'status'}">${esc(flash.text)}</p>`;
  flash = null;
  return html;
}

// ---------- Pengelola: daftar properti yang dikelola ----------

function addPropertyForm(api, signal) {
  const demoHint = api ? '' : '<p class="fine">ID properti demo: 101 (Rumah Meranti).</p>';
  return `<form class="ops-card ops-form" id="ops-add-property">
    <h2>${staff.properties.length ? 'Tambah properti lain' : 'Properti yang kamu kelola'}</h2>
    <p>Backend belum menyediakan daftar properti untuk pengelola. Masukkan ID properti yang diberikan owner atau admin platform.</p>
    ${demoHint}
    <label>ID properti<input name="propertyId" inputmode="numeric" pattern="[0-9]+" required></label>
    <p class="form-error" role="alert" hidden></p>
    <button class="primary" type="submit">Buka properti</button>
  </form>`;
}

function bindAddProperty(app, api, signal) {
  const form = app.querySelector('#ops-add-property');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = form.elements.propertyId.value.trim();
    const error = form.querySelector('[role=alert]');
    const button = form.querySelector('button');
    button.disabled = true;
    error.hidden = true;
    try {
      const { data } = await client(api).getPropertyRooms(staff.token, id, { pageSize: 1 }, signal);
      let name = 'Properti #' + id;
      if (api) {
        try { name = (await api.getProperty(id, signal)).name; } catch { /* Properti belum published: nama publik tidak tersedia. */ }
      } else {
        name = data[0] ? { 101: 'Rumah Meranti', 102: 'Nara House' }[id] ?? name : name;
      }
      if (!staff.properties.some((item) => item.id === id)) staff.properties.push({ id, name });
      location.hash = route(id);
    } catch (failure) {
      if (handleAuthFailure(failure)) return;
      error.textContent = failure.status === 403 ? 'Properti ini tidak kamu kelola.'
        : failure.status === 404 || failure.status === 400 ? 'Properti dengan ID itu tidak ditemukan.' : message(failure);
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}

// ---------- Kerangka ----------

function shell(app, api, propertyId, tab) {
  const property = staff.properties.find(({ id }) => id === propertyId);
  const tabLabel = tabs.find(([id]) => id === tab)?.[1] ?? 'Properti';
  document.title = `${tabLabel} · ${property?.name ?? 'Operasional'} - Kos Mate`;
  app.innerHTML = `<div class="wrap ops-shell">
    <aside class="ops-sidebar">
      <p class="ops-role-label">${labels.role[staff.user.role]}${api ? '' : ' · demo'}</p>
      <p class="ops-user">${esc(staff.user.name)}</p>
      <label class="ops-property-switch">Properti
        <select name="property">${staff.properties.map((item) =>
          `<option value="${esc(item.id)}"${item.id === propertyId ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}
          <option value="__add">+ Tambah properti…</option>
        </select>
      </label>
      <nav aria-label="Menu operasional">${tabs.map(([id, label]) =>
        `<a href="${route(propertyId, id)}"${id === tab ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
      <button class="text-button" type="button" data-ops-logout>Keluar</button>
    </aside>
    <section class="ops-work">
      <header class="ops-head"><div><p class="eyebrow">${esc(property?.name ?? '')}</p><h1 tabindex="-1">${tabLabel}</h1></div><div class="ops-head-actions"></div></header>
      ${flashHtml()}
      <div class="ops-panel"><p role="status">Memuat…</p></div>
    </section>
    <dialog class="ops-dialog" aria-labelledby="ops-dialog-title"></dialog>
  </div>`;
  app.querySelector('[name=property]').addEventListener('change', (event) => {
    location.hash = event.target.value === '__add' ? base + '/tambah-properti' : route(event.target.value, tab === 'keluhan-detail' ? 'keluhan' : tab);
  });
  app.querySelector('[data-ops-logout]').addEventListener('click', logout);
  app.querySelector('h1').focus();
  return {
    panel: app.querySelector('.ops-panel'),
    actions: app.querySelector('.ops-head-actions'),
    dialog: app.querySelector('.ops-dialog')
  };
}

function bindFilters(panel, propertyId, tab, query) {
  for (const select of panel.querySelectorAll('.ops-filter select')) {
    select.addEventListener('change', () => {
      const next = Object.fromEntries(query);
      next[select.name] = select.value;
      delete next.page;
      location.hash = route(propertyId, tab, '', next);
    });
  }
}

const pageLink = (propertyId, tab, query) => (page) => route(propertyId, tab, '', { ...Object.fromEntries(query), page });

// onSubmit mengembalikan teks konfirmasi yang tampil setelah halaman dimuat ulang.
function openStaffForm(dialog, options) {
  return openForm(dialog, {
    ...options,
    onDone(text) { flash = { text }; refresh(); },
    onFailure: handleAuthFailure
  });
}

async function runAction(action, success) {
  try {
    await action();
    flash = { text: success };
  } catch (failure) {
    if (handleAuthFailure(failure)) return;
    flash = { text: message(failure), error: true };
  }
  refresh();
}

// ---------- Halaman ----------

async function overview(ctx) {
  const { api, token, propertyId, panel, signal } = ctx;
  const c = client(api);
  const count = (promise) => promise.then(({ meta }) => meta.total);
  const [pending, approved, drafts, open, progress, rooms, damaged, missing] = await Promise.allSettled([
    count(c.getPropertyBookings(token, propertyId, { status: 'pending' }, signal)),
    count(c.getPropertyBookings(token, propertyId, { status: 'approved' }, signal)),
    count(c.getPropertyContracts(token, propertyId, { status: 'draft' }, signal)),
    count(c.getPropertyComplaints(token, propertyId, { status: 'open' }, signal)),
    count(c.getPropertyComplaints(token, propertyId, { status: 'in_progress' }, signal)),
    c.getPropertyRooms(token, propertyId, {}, signal),
    count(c.getInventory(token, propertyId, { conditionStatus: 'damaged' }, signal)),
    count(c.getInventory(token, propertyId, { conditionStatus: 'missing' }, signal))
  ]);
  if (signal.aborted) return;
  const failed = [pending, approved, drafts, open, progress, rooms, damaged, missing].find((item) => item.status === 'rejected');
  if (failed && handleAuthFailure(failed.reason)) return;
  if (failed && failed.reason?.status === 403) throw failed.reason;
  const value = (item) => item.status === 'fulfilled' ? item.value : '–';
  const roomList = rooms.status === 'fulfilled' ? rooms.value.data : [];
  const byStatus = (status) => roomList.filter((room) => room.operationalStatus === status).length;
  const tile = (number, text, href, alert) =>
    `<a class="ops-tile${alert && number > 0 ? ' is-alert' : ''}" href="${href}"><strong>${number}</strong><span>${text}</span></a>`;
  panel.innerHTML = `
    <h2 class="ops-section">Perlu tindakan</h2>
    <div class="ops-tiles">
      ${tile(value(pending), 'Booking menunggu persetujuan', route(propertyId, 'booking', '', { status: 'pending' }), true)}
      ${tile(value(approved), 'Booking disetujui, belum ada kontrak', route(propertyId, 'booking', '', { status: 'approved' }), true)}
      ${tile(value(drafts), 'Kontrak draf belum ditandatangani', route(propertyId, 'kontrak', '', { status: 'draft' }), true)}
      ${tile(value(open), 'Keluhan baru', route(propertyId, 'keluhan', '', { status: 'open' }), true)}
    </div>
    <h2 class="ops-section">Kondisi properti</h2>
    <div class="ops-tiles">
      ${tile(value(progress), 'Keluhan sedang diproses', route(propertyId, 'keluhan', '', { status: 'in_progress' }))}
      ${tile(rooms.status === 'fulfilled' ? `${byStatus('available')}/${roomList.length}` : '–', 'Kamar berstatus tersedia', route(propertyId, 'kamar'))}
      ${tile(rooms.status === 'fulfilled' ? byStatus('maintenance') : '–', 'Kamar dalam perbaikan', route(propertyId, 'kamar'))}
      ${tile(value(damaged) === '–' ? '–' : value(damaged) + (value(missing) === '–' ? 0 : value(missing)), 'Barang rusak atau hilang', route(propertyId, 'inventaris', '', { conditionStatus: 'damaged' }), true)}
    </div>
    ${failed ? '<p class="fine">Sebagian angka gagal dimuat.</p>' : ''}
    <p class="fine">"Kamar berstatus tersedia" adalah status operasional kamar, bukan berarti kamar sedang kosong. Cek tanggal sewa di tab Kontrak.</p>`;
}

async function bookingsPage(ctx) {
  const { api, token, propertyId, panel, dialog, query, signal } = ctx;
  const status = query.get('status') ?? '';
  const { data, meta } = await client(api).getPropertyBookings(token, propertyId, { status, page: query.get('page') ?? 1 }, signal);
  if (signal.aborted) return;
  panel.innerHTML = filterForm('status', 'booking', status) + (data.length ? `<ul class="ops-list">${data.map((item) => {
    const over = holdOver(item);
    const actions = over ? '' : item.status === 'pending'
      ? `<button class="primary" type="button" data-approve="${esc(item.id)}">Setujui</button>
         <button class="secondary" type="button" data-reject="${esc(item.id)}">Tolak</button>`
      : item.status === 'approved' ? `<button class="primary" type="button" data-contract="${esc(item.id)}">Buat kontrak</button>` : '';
    return `<li class="ops-item">
      <div class="ops-item-main">
        <h3>${esc(item.tenant?.name ?? 'Penyewa')} · Kamar ${esc(item.room.roomNumber)}</h3>
        <p>${day(item.requestedStartDate)} – ${day(item.requestedEndDate)} · ${rupiah.format(item.room.monthlyRent)} / bulan</p>
        <p class="ops-meta">Booking #${esc(item.id)} · diajukan ${moment(item.requestedAt)}
          ${['pending', 'approved'].includes(item.status) ? ` · hold ${over ? 'sudah lewat' : 'sampai ' + moment(item.holdExpiresAt)}` : ''}
          ${item.tenant?.phone ? ` · ${esc(item.tenant.phone)}` : ''}</p>
        ${item.cancellationReason ? `<p class="ops-meta">Alasan: ${esc(item.cancellationReason)}</p>` : ''}
      </div>
      <div class="ops-item-side">${bookingBadge(item)}
        <div class="ops-actions">${actions}</div></div>
    </li>`;
  }).join('')}</ul>` : empty(status ? 'Tidak ada booking dengan status ini.' : 'Belum ada booking di properti ini.')) +
    pager(meta, pageLink(propertyId, 'booking', query)) +
    '<p class="fine">Booking yang hold-nya sudah lewat ditandai otomatis oleh server paling lambat 5 menit kemudian.</p>';
  bindFilters(panel, propertyId, 'booking', query);
  const find = (id) => data.find((item) => item.id === id);
  for (const button of panel.querySelectorAll('[data-approve]')) {
    button.addEventListener('click', () => {
      button.disabled = true;
      runAction(() => client(api).approveBooking(token, button.dataset.approve), `Booking #${button.dataset.approve} disetujui. Hold diperpanjang 48 jam untuk membuat kontrak.`);
    });
  }
  for (const button of panel.querySelectorAll('[data-reject]')) {
    button.addEventListener('click', () => {
      const item = find(button.dataset.reject);
      openStaffForm(dialog, {
        title: 'Tolak booking', submit: 'Tolak booking', danger: true,
        body: `<p>${esc(item.tenant?.name ?? 'Penyewa')} · Kamar ${esc(item.room.roomNumber)}, ${day(item.requestedStartDate)} – ${day(item.requestedEndDate)}</p>
          <label>Alasan (opsional, terlihat oleh penyewa)<textarea name="reason" maxlength="500" rows="3"></textarea></label>`,
        onSubmit: async (values) => {
          await client(api).rejectBooking(token, item.id, values.get('reason').trim());
          return `Booking #${item.id} ditolak.`;
        }
      });
    });
  }
  for (const button of panel.querySelectorAll('[data-contract]')) {
    button.addEventListener('click', () => {
      const item = find(button.dataset.contract);
      openStaffForm(dialog, {
        title: 'Buat kontrak sewa', submit: 'Buat kontrak draf',
        body: `<p>${esc(item.tenant?.name ?? 'Penyewa')} · Kamar ${esc(item.room.roomNumber)}</p>
          <dl class="summary"><div><dt>Periode</dt><dd>${day(item.requestedStartDate)} – ${day(item.requestedEndDate)}</dd></div>
          <div><dt>Sewa per bulan</dt><dd>${rupiah.format(item.room.monthlyRent)}</dd></div></dl>
          <label>Uang jaminan (Rp)<input name="deposit" type="number" min="0" step="1" value="${Number(item.room.monthlyRent)}" required></label>
          <p class="fine">Tanggal dan harga disalin dari booking dan kamar. Booking akan berstatus Dikonfirmasi.</p>`,
        onSubmit: async (values) => {
          await client(api).createContract(token, item.id, Number(values.get('deposit')));
          return 'Kontrak draf dibuat. Tandai sudah ditandatangani di tab Kontrak setelah penyewa tanda tangan.';
        }
      });
    });
  }
}

async function contractsPage(ctx) {
  const { api, token, propertyId, panel, dialog, query, signal } = ctx;
  const status = query.get('status') ?? '';
  const { data, meta } = await client(api).getPropertyContracts(token, propertyId, { status, page: query.get('page') ?? 1 }, signal);
  if (signal.aborted) return;
  const todayText = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  panel.innerHTML = filterForm('status', 'contract', status) + (data.length ? `<ul class="ops-list">${data.map((item) => `<li class="ops-item">
      <div class="ops-item-main">
        <h3>${esc(item.tenant?.name ?? 'Penyewa')} · Kamar ${esc(item.room.roomNumber)}</h3>
        <p>${day(item.startDate)} – ${day(item.endDate)} · ${rupiah.format(item.monthlyRent)} / bulan · jaminan ${rupiah.format(item.depositAmount ?? 0)}</p>
        <p class="ops-meta">Kontrak #${esc(item.id)} · booking #${esc(item.bookingId)}${item.signedAt ? ' · ditandatangani ' + moment(item.signedAt) : ''}</p>
        ${item.status === 'scheduled' && item.startDate > todayText ? `<p class="ops-meta">Bisa diaktifkan mulai ${day(item.startDate)}.</p>` : ''}
      </div>
      <div class="ops-item-side">${badge('contract', item.status)}<div class="ops-actions">
        ${(contractNext[item.status] ?? []).map((next) => `<button class="${next === 'terminated' ? 'secondary' : 'primary'}" type="button"
          data-contract-status="${next}" data-id="${esc(item.id)}"${next === 'active' && item.startDate > todayText ? ' disabled' : ''}>${contractActions[next]}</button>`).join('')}
      </div></div>
    </li>`).join('')}</ul>` : empty(status ? 'Tidak ada kontrak dengan status ini.' : 'Belum ada kontrak. Kontrak dibuat dari booking yang disetujui.')) +
    pager(meta, pageLink(propertyId, 'kontrak', query));
  bindFilters(panel, propertyId, 'kontrak', query);
  for (const button of panel.querySelectorAll('[data-contract-status]')) {
    button.addEventListener('click', () => {
      const { id, contractStatus: next } = button.dataset;
      const item = data.find((entry) => entry.id === id);
      const done = `Kontrak #${id} sekarang ${labels.contract[next].toLowerCase()}.`;
      if (next !== 'terminated' && next !== 'completed') {
        button.disabled = true;
        runAction(() => client(api).setContractStatus(token, id, next), done);
        return;
      }
      openStaffForm(dialog, {
        title: next === 'terminated' ? 'Hentikan kontrak?' : 'Tandai kontrak selesai?',
        submit: contractActions[next], danger: next === 'terminated',
        body: `<p>Kontrak #${esc(id)} · ${esc(item.tenant?.name ?? 'Penyewa')}, Kamar ${esc(item.room.roomNumber)}.</p>
          <p>Status ini akhir dan tidak bisa dikembalikan.</p>`,
        onSubmit: async () => { await client(api).setContractStatus(token, id, next); return done; }
      });
    });
  }
}

async function roomsPage(ctx) {
  const { api, token, propertyId, panel, dialog, actions, query, signal } = ctx;
  const status = query.get('status') ?? '';
  const { data } = await client(api).getPropertyRooms(token, propertyId, { status }, signal);
  if (signal.aborted) return;
  actions.innerHTML = '<button class="primary" type="button" data-add-room>Tambah kamar</button>';
  panel.innerHTML = filterForm('status', 'room', status) + (data.length ? `<ul class="ops-list">${data.map((room) => `<li class="ops-item">
      <div class="ops-item-main">
        <h3>Kamar ${esc(room.roomNumber)}</h3>
        <p>${esc(room.roomType?.name ?? '')}${room.floor != null ? ` · lantai ${esc(room.floor)}` : ''} · ${Number(room.capacity)} orang · ${rupiah.format(room.monthlyRent)} / bulan</p>
        ${room.facilities?.length ? `<p class="ops-meta">${room.facilities.map((item) => esc(item.name)).join(', ')}</p>` : ''}
      </div>
      <div class="ops-item-side">${badge('room', room.operationalStatus)}
        <div class="ops-actions"><button class="secondary" type="button" data-room-facilities="${esc(room.id)}">Fasilitas</button>
          <button class="secondary" type="button" data-edit-room="${esc(room.id)}">Ubah</button></div></div>
    </li>`).join('')}</ul>` : empty(status ? 'Tidak ada kamar dengan status ini.' : 'Belum ada kamar. Tambahkan kamar pertama.'));
  bindFilters(panel, propertyId, 'kamar', query);
  // Tipe kamar dan daftar fasilitas dimuat saat form dibuka, bukan di setiap kunjungan.
  const openWith = (button, load, open) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const list = await load(signal);
      if (!signal.aborted) open(list);
    } catch (failure) {
      if (signal.aborted) return;
      flash = { text: message(failure), error: true };
      refresh();
    } finally {
      button.disabled = false;
    }
  });
  const roomTypes = (requestSignal) => client(api).getRoomTypes(requestSignal);
  openWith(actions.querySelector('[data-add-room]'), roomTypes, (types) => openStaffForm(dialog, {
    title: 'Tambah kamar', submit: 'Simpan kamar',
    body: roomFields(types) + statusField('Status awal', 'available'),
    onSubmit: async (values) => {
      const body = { ...readRoom(values), operationalStatus: values.get('operationalStatus') };
      await client(api).createRoom(token, propertyId, body);
      return `Kamar ${body.roomNumber} ditambahkan.`;
    }
  }));
  const find = (id) => data.find((room) => room.id === id);
  for (const button of panel.querySelectorAll('[data-edit-room]')) {
    const room = find(button.dataset.editRoom);
    openWith(button, roomTypes, (types) => openStaffForm(dialog, {
      title: 'Ubah Kamar ' + room.roomNumber, submit: 'Simpan perubahan',
      body: roomFields(types, room) + statusField('Status operasional', room.operationalStatus) +
        `<label>Alasan perubahan status (opsional)<input name="reason" maxlength="500"></label>
        <p class="fine">Harga baru hanya berlaku untuk kontrak berikutnya, termasuk dari booking yang belum punya kontrak.</p>`,
      onSubmit: async (values) => {
        const body = changed({ ...readRoom(values), operationalStatus: values.get('operationalStatus') }, { ...room, roomTypeId: room.roomType.id });
        if (!Object.keys(body).length) return 'Tidak ada perubahan.';
        const reason = values.get('reason').trim();
        if (body.operationalStatus && reason) body.reason = reason;
        await client(api).updateRoom(token, room.id, body);
        return `Kamar ${body.roomNumber ?? room.roomNumber} diperbarui.`;
      }
    }));
  }
  for (const button of panel.querySelectorAll('[data-room-facilities]')) {
    const room = find(button.dataset.roomFacilities);
    openWith(button, (requestSignal) => client(api).getFacilities(requestSignal), (facilities) => openStaffForm(dialog, {
      title: 'Fasilitas Kamar ' + room.roomNumber, submit: 'Simpan fasilitas',
      body: facilityFields(facilities, room.facilities) +
        '<p class="fine">Fasilitas yang dicentang masuk ke inventaris. Menghapus centang juga menghapus catatan kondisi barang itu.</p>',
      onSubmit: async (values) => {
        await client(api).setRoomFacilities(token, room.id, readFacilities(values, room.facilities));
        return `Fasilitas Kamar ${room.roomNumber} diperbarui.`;
      }
    }));
  }
}

const changed = (next, current) => Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== (current[key] ?? null)));

function roomFields(types, room) {
  return `<label>Nomor kamar<input name="roomNumber" maxlength="30" value="${esc(room?.roomNumber)}" required></label>
    <label>Tipe kamar<select name="roomTypeId" required>${types.map((type) =>
      `<option value="${esc(type.id)}"${type.id === room?.roomType.id ? ' selected' : ''}>${esc(type.name)}</option>`).join('')}</select></label>
    <div class="ops-form-row"><label>Sewa per bulan (Rp)<input name="monthlyRent" type="number" min="1" step="1" value="${esc(room?.monthlyRent)}" required></label>
    <label>Lantai<input name="floor" type="number" min="-5" max="200" value="${esc(room?.floor)}"></label>
    <label>Kapasitas<input name="capacity" type="number" min="1" max="20" value="${esc(room?.capacity ?? 1)}" required></label></div>`;
}

const statusField = (label, value) => `<label>${label}<select name="operationalStatus">${Object.entries(labels.room).map(([id, text]) =>
  `<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;

const readRoom = (values) => ({
  roomNumber: values.get('roomNumber').trim(), roomTypeId: values.get('roomTypeId'),
  monthlyRent: Number(values.get('monthlyRent')), capacity: Number(values.get('capacity')),
  floor: values.get('floor') === '' ? null : Number(values.get('floor'))
});

function facilityFields(facilities, selected = []) {
  const chosen = new Set(selected.map(({ id }) => id));
  const groups = Map.groupBy(facilities, ({ category }) => category ?? 'lainnya');
  return [...groups].map(([category, list]) => `<fieldset class="ops-checks"><legend>${esc(category)}</legend>${list.map((item) =>
    `<label><input type="checkbox" name="facility" value="${esc(item.id)}"${chosen.has(item.id) ? ' checked' : ''}>${esc(item.name)}</label>`).join('')}</fieldset>`).join('');
}

// PUT mengganti seluruh daftar beserta catatannya, jadi catatan yang sudah ada harus ikut dikirim.
const readFacilities = (values, selected = []) => values.getAll('facility').map((facilityId) => {
  const notes = selected.find(({ id }) => id === facilityId)?.notes;
  return notes ? { facilityId, notes } : { facilityId };
});

async function inventoryPage(ctx) {
  const { api, token, propertyId, panel, dialog, query, signal } = ctx;
  const conditionStatus = query.get('conditionStatus') ?? '';
  const roomId = query.get('roomId') ?? '';
  const c = client(api);
  const [{ data, meta }, rooms] = await Promise.all([
    c.getInventory(token, propertyId, { conditionStatus, roomId, page: query.get('page') ?? 1 }, signal),
    c.getPropertyRooms(token, propertyId, {}, signal)
  ]);
  if (signal.aborted) return;
  panel.innerHTML = `<div class="ops-filters">${filterForm('conditionStatus', 'condition', conditionStatus, 'Kondisi')}
      <form class="ops-filter"><label>Kamar<select name="roomId"><option value="">Semua</option>${rooms.data.map((room) =>
        `<option value="${esc(room.id)}"${room.id === roomId ? ' selected' : ''}>Kamar ${esc(room.roomNumber)}</option>`).join('')}</select></label></form></div>` +
    (data.length ? `<ul class="ops-list">${data.map((entry, index) => `<li class="ops-item">
      <div class="ops-item-main">
        <h3>${esc(entry.item.name)} · Kamar ${esc(entry.room.roomNumber)}</h3>
        <p>Jumlah ${Number(entry.quantity)}${entry.notes ? ' · ' + esc(entry.notes) : ''}</p>
        <p class="ops-meta">${entry.lastCheckedAt ? 'Terakhir dicek ' + moment(entry.lastCheckedAt) : 'Belum pernah dicek'}</p>
      </div>
      <div class="ops-item-side">${badge('condition', entry.conditionStatus)}
        <div class="ops-actions"><button class="secondary" type="button" data-inventory="${index}">Perbarui</button></div></div>
    </li>`).join('')}</ul>` : empty('Tidak ada barang yang cocok dengan filter.')) +
    pager(meta, pageLink(propertyId, 'inventaris', query)) +
    '<p class="fine">Daftar barang berasal dari fasilitas kamar. Tambah atau hapus barang lewat tombol Fasilitas di tab Kamar.</p>';
  bindFilters(panel, propertyId, 'inventaris', query);
  for (const button of panel.querySelectorAll('[data-inventory]')) {
    button.addEventListener('click', () => {
      const entry = data[Number(button.dataset.inventory)];
      openStaffForm(dialog, {
        title: `${entry.item.name} · Kamar ${entry.room.roomNumber}`, submit: 'Simpan hasil pengecekan',
        body: `<label>Kondisi<select name="conditionStatus">${Object.entries(labels.condition).map(([id, text]) =>
            `<option value="${id}"${id === entry.conditionStatus ? ' selected' : ''}>${text}</option>`).join('')}</select></label>
          <label>Jumlah<input name="quantity" type="number" min="0" max="1000" value="${Number(entry.quantity)}" required></label>
          <label>Catatan<textarea name="notes" maxlength="500" rows="2">${esc(entry.notes ?? '')}</textarea></label>`,
        onSubmit: async (values) => {
          await client(api).updateInventory(token, entry.room.id, entry.item.id, {
            conditionStatus: values.get('conditionStatus'), quantity: Number(values.get('quantity')),
            notes: values.get('notes').trim() || null
          });
          return `${entry.item.name} di Kamar ${entry.room.roomNumber} sudah diperbarui.`;
        }
      });
    });
  }
}

async function complaintsPage(ctx) {
  const { api, token, propertyId, panel, query, signal } = ctx;
  const status = query.get('status') ?? '';
  const { data, meta } = await client(api).getPropertyComplaints(token, propertyId, { status, page: query.get('page') ?? 1 }, signal);
  if (signal.aborted) return;
  panel.innerHTML = filterForm('status', 'complaint', status) + (data.length ? `<ul class="ops-list">${data.map((item) => `<li class="ops-item">
      <div class="ops-item-main">
        <h3><a href="${route(propertyId, 'keluhan', item.id)}">${esc(item.title)}</a></h3>
        <p>${esc(item.category.label)} · Kamar ${esc(item.room.roomNumber)} · ${esc(item.tenant?.name ?? '')}</p>
        <p class="ops-meta">Keluhan #${esc(item.id)} · dibuat ${moment(item.createdAt)}</p>
      </div>
      <div class="ops-item-side">${badge('complaint', item.status)}
        <div class="ops-actions"><a class="secondary" href="${route(propertyId, 'keluhan', item.id)}">Tangani</a></div></div>
    </li>`).join('')}</ul>` : empty(status ? 'Tidak ada keluhan dengan status ini.' : 'Belum ada keluhan di properti ini.')) +
    pager(meta, pageLink(propertyId, 'keluhan', query));
  bindFilters(panel, propertyId, 'keluhan', query);
}

async function complaintDetail(ctx, complaintId) {
  const { api, token, propertyId, panel, signal } = ctx;
  const item = await client(api).getComplaint(token, complaintId, signal);
  if (signal.aborted) return;
  document.querySelector('.ops-head h1').textContent = item.title;
  const terminal = ['closed', 'rejected'].includes(item.status);
  const options = terminal ? [] : [item.status, ...(complaintNext[item.status] ?? [])];
  panel.innerHTML = `<a class="back" href="${route(propertyId, 'keluhan')}">Kembali ke daftar keluhan</a>
    <div class="ops-detail">
      <div class="ops-card">
        <p>${badge('complaint', item.status)} <span class="ops-meta">${esc(item.category.label)} · Kamar ${esc(item.room.roomNumber)} · ${esc(item.tenant?.name ?? '')}</span></p>
        <p>${esc(item.description)}</p>
        <h2 class="ops-section">Riwayat penanganan</h2>
        ${timeline(item.updates)}
      </div>
      ${terminal ? `<div class="ops-card"><p>Keluhan ini sudah ${esc(labels.complaint[item.status].toLowerCase())} dan tidak bisa diperbarui lagi.</p></div>`
        : `<form class="ops-card ops-form" id="ops-complaint-update">
          <h2>Perbarui penanganan</h2>
          <label>Status<select name="status">${options.map((value) =>
            `<option value="${value}">${value === item.status ? 'Tetap ' + labels.complaint[value].toLowerCase() + ' (catatan progres)' : labels.complaint[value]}</option>`).join('')}</select></label>
          <label>Catatan untuk penyewa<textarea name="note" rows="4" maxlength="1000"></textarea></label>
          <p class="form-error" role="alert" hidden></p>
          <button class="primary" type="submit">Simpan</button>
        </form>`}
    </div>`;
  const form = panel.querySelector('#ops-complaint-update');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    const error = form.querySelector('[role=alert]');
    const next = form.elements.status.value;
    const note = form.elements.note.value.trim();
    if (next === item.status && !note) {
      error.textContent = 'Tulis catatan progres bila status tidak diubah.';
      error.hidden = false;
      return;
    }
    button.disabled = true;
    try {
      await client(api).addComplaintUpdate(token, item.id, { status: next, ...(note ? { note } : {}) });
      flash = { text: next === item.status ? 'Catatan progres ditambahkan.' : `Status keluhan menjadi ${labels.complaint[next].toLowerCase()}.` };
      refresh();
    } catch (failure) {
      if (handleAuthFailure(failure)) return;
      error.textContent = message(failure);
      error.hidden = false;
      button.disabled = false;
    }
  });
}

// ---------- Properti ----------

function propertyFields(property) {
  return `<label>Nama properti<input name="name" maxlength="180" value="${esc(property?.name)}" required></label>
    <label>Deskripsi (opsional)<textarea name="description" maxlength="5000" rows="4">${esc(property?.description)}</textarea></label>
    <label>Alamat lengkap<textarea name="fullAddress" maxlength="1000" rows="2" required>${esc(property?.fullAddress)}</textarea></label>
    <label>Provinsi<select name="province" required></select></label>
    <label>Kota atau kabupaten<select name="city" required></select></label>
    <label>Kecamatan<select name="district" required></select></label>
    <div class="ops-form-row"><label>Kode pos<input name="postalCode" maxlength="10" value="${esc(property?.postalCode)}"></label>
    <label>Lintang<input name="latitude" type="number" min="-90" max="90" step="any" value="${esc(property?.latitude)}"></label>
    <label>Bujur<input name="longitude" type="number" min="-180" max="180" step="any" value="${esc(property?.longitude)}"></label></div>
    <p class="fine">Kode pos dan koordinat opsional. Isi lintang dan bujur bersamaan.</p>`;
}

// Pilihan kota mengikuti provinsi, kecamatan mengikuti kota. Backend hanya menerima wilayah dari daftar ini.
function bindRegions(form, regions, current = {}) {
  const { province, city, district } = form.elements;
  const fill = (select, names, value) => {
    select.replaceChildren(new Option('Pilih', ''), ...names.map((name) => new Option(name, name)));
    select.value = names.includes(value) ? value : '';
    select.disabled = !names.length;
  };
  const cities = () => regions.find((item) => item.province === province.value)?.cities ?? [];
  const fillDistricts = (value) => fill(district, cities().find((item) => item.city === city.value)?.districts ?? [], value);
  const fillCities = (value) => fill(city, cities().map((item) => item.city), value);
  fill(province, regions.map((item) => item.province), current.province);
  fillCities(current.city);
  fillDistricts(current.district);
  province.addEventListener('change', () => { fillCities(); fillDistricts(); });
  city.addEventListener('change', () => fillDistricts());
  const pairCoordinates = () => {
    const { latitude, longitude } = form.elements;
    longitude.setCustomValidity((latitude.value === '') === (longitude.value === '') ? '' : 'Isi lintang dan bujur bersamaan, atau kosongkan keduanya.');
  };
  form.elements.latitude.addEventListener('input', pairCoordinates);
  form.elements.longitude.addEventListener('input', pairCoordinates);
}

function readProperty(values) {
  const text = (name) => values.get(name).trim() || null;
  const number = (name) => values.get(name) === '' ? null : Number(values.get(name));
  return {
    name: text('name'), description: text('description'), fullAddress: text('fullAddress'), postalCode: text('postalCode'),
    province: values.get('province'), city: values.get('city'), district: values.get('district'),
    latitude: number('latitude'), longitude: number('longitude')
  };
}

// Alur mengikuti backend: diarsipkan adalah status akhir.
const listingActions = {
  draft: [['published', 'Terbitkan'], ['archived', 'Arsipkan']],
  published: [['paused', 'Jeda']],
  paused: [['published', 'Terbitkan lagi'], ['archived', 'Arsipkan']],
  archived: []
};
const listingNotes = {
  draft: 'Properti belum terlihat di pencarian.',
  published: 'Properti terlihat di pencarian selama punya minimal satu kamar berstatus tersedia.',
  paused: 'Properti disembunyikan dari pencarian dan tidak bisa dipesan.',
  archived: 'Properti diarsipkan dan tidak bisa ditayangkan lagi.'
};

async function propertyPage(ctx) {
  const { api, token, propertyId, panel, dialog, signal } = ctx;
  const c = client(api);
  const isOwner = staff.user.role === 'owner';
  let property;
  let rooms;
  try {
    [property, rooms] = await Promise.all([
      c.getStaffProperty(token, staff.user.role, propertyId, signal),
      c.getPropertyRooms(token, propertyId, { status: 'available', pageSize: 1 }, signal)
    ]);
  } catch (failure) {
    if (isOwner || failure.status !== 404) throw failure;
    if (!signal.aborted) panel.innerHTML = empty('Properti ini sedang tidak tayang. Backend hanya membuka data properti yang tayang untuk pengelola, jadi pengaturannya perlu dilakukan owner.');
    return;
  }
  if (signal.aborted) return;
  const { location: place } = property;
  // Pengelola yang menjeda properti tidak bisa membacanya lagi, jadi status tayang hanya diatur owner.
  const actions = isOwner ? listingActions[property.listingStatus] : [];
  const noRooms = rooms.meta.total === 0;
  panel.innerHTML = `<div class="ops-stack">
    <div class="ops-card"><h2>Status tayang</h2>
      <p>${badge('listing', property.listingStatus)} ${listingNotes[property.listingStatus]}</p>
      ${noRooms && property.listingStatus !== 'archived' ? `<p>Belum ada kamar berstatus tersedia. <a href="${route(propertyId, 'kamar')}">Atur kamar</a> supaya properti muncul di pencarian.</p>` : ''}
      ${isOwner ? '' : '<p>Status tayang diatur oleh owner.</p>'}
      <div class="ops-actions">${actions.map(([next, text]) =>
        `<button class="${next === 'published' ? 'primary' : 'secondary'}" type="button" data-listing="${next}">${text}</button>`).join('')}</div></div>
    <div class="ops-card"><h2>Data properti</h2>
      <dl class="summary">
        <div><dt>Nama</dt><dd>${esc(property.name)}</dd></div>
        <div><dt>Alamat</dt><dd>${esc(property.fullAddress)}</dd></div>
        <div><dt>Wilayah</dt><dd>${esc([place.district, place.city, place.province].join(', '))}</dd></div>
        <div><dt>Kode pos</dt><dd>${esc(property.postalCode ?? 'Belum diisi')}</dd></div>
        <div><dt>Koordinat</dt><dd>${property.latitude == null ? 'Belum diisi' : esc(`${property.latitude}, ${property.longitude}`)}</dd></div>
        <div><dt>Deskripsi</dt><dd>${esc(property.description ?? 'Belum diisi')}</dd></div>
      </dl>
      <div class="ops-actions"><button class="secondary" type="button" data-edit-property>Ubah data</button></div></div>
    <div class="ops-card"><h2>Fasilitas bersama</h2>
      ${property.facilities.length ? `<div class="tags">${property.facilities.map((item) => `<span>${esc(item.name)}</span>`).join('')}</div>` : '<p>Belum ada fasilitas.</p>'}
      <div class="ops-actions"><button class="secondary" type="button" data-edit-facilities>Atur fasilitas</button></div></div>
  </div>`;

  const showError = (failure) => {
    if (signal.aborted) return;
    flash = { text: message(failure), error: true };
    refresh();
  };
  for (const button of panel.querySelectorAll('[data-listing]')) {
    button.addEventListener('click', () => {
      const next = button.dataset.listing;
      const save = () => c.updateProperty(token, propertyId, { listingStatus: next });
      const done = `Status properti sekarang ${labels.listing[next].toLowerCase()}.`;
      if (next !== 'archived') {
        button.disabled = true;
        runAction(save, done);
        return;
      }
      openStaffForm(dialog, {
        title: 'Arsipkan properti?', submit: 'Arsipkan', danger: true,
        body: `<p>${esc(property.name)} tidak akan bisa ditayangkan lagi.</p>`,
        onSubmit: async () => { await save(); return done; }
      });
    });
  }
  panel.querySelector('[data-edit-property]').addEventListener('click', async () => {
    let regions;
    try { regions = await c.getRegions(signal); } catch (failure) { showError(failure); return; }
    if (signal.aborted) return;
    const form = openStaffForm(dialog, {
      title: 'Ubah data properti', submit: 'Simpan perubahan', body: propertyFields(property),
      onSubmit: async (values) => {
        const { province, city, district, ...rest } = readProperty(values);
        const body = changed(rest, property);
        // Backend mewajibkan ketiga nama wilayah dikirim bersamaan.
        if (province !== place.province || city !== place.city || district !== place.district) Object.assign(body, { province, city, district });
        if (!Object.keys(body).length) return 'Tidak ada perubahan.';
        const saved = await c.updateProperty(token, propertyId, body);
        staff.properties.find(({ id }) => id === propertyId).name = saved.name;
        return 'Data properti diperbarui.';
      }
    });
    bindRegions(form, regions, place);
  });
  panel.querySelector('[data-edit-facilities]').addEventListener('click', async () => {
    let facilities;
    try { facilities = await c.getFacilities(signal); } catch (failure) { showError(failure); return; }
    if (signal.aborted) return;
    openStaffForm(dialog, {
      title: 'Fasilitas bersama', submit: 'Simpan fasilitas', body: facilityFields(facilities, property.facilities),
      onSubmit: async (values) => {
        await c.setPropertyFacilities(token, propertyId, readFacilities(values, property.facilities));
        return 'Fasilitas properti diperbarui.';
      }
    });
  });
}

const createPropertyForm = `<form class="ops-card ops-form" id="ops-create-property">
  <p>Properti baru tersimpan sebagai draf. Tambahkan kamar, lalu terbitkan.</p>${propertyFields()}
  <p class="form-error" role="alert" hidden></p>
  <button class="primary" type="submit">Simpan properti</button></form>`;

async function bindCreateProperty(app, api, signal) {
  const form = app.querySelector('#ops-create-property');
  const c = client(api);
  const submit = form.querySelector('button');
  bindForm(form, {
    onSubmit: (values) => c.createProperty(staff.token, Object.fromEntries(Object.entries(readProperty(values)).filter(([, value]) => value !== null))),
    onDone({ id, name }) {
      staff.properties.push({ id, name });
      flash = { text: `${name} tersimpan sebagai draf. Tambahkan kamar, lalu terbitkan di tab Properti.` };
      go(route(id, 'kamar'));
    },
    onFailure: handleAuthFailure
  });
  submit.disabled = true;
  try {
    bindRegions(form, await c.getRegions(signal));
    submit.disabled = false;
  } catch (failure) {
    if (signal.aborted) return;
    const error = form.querySelector('[role=alert]');
    error.textContent = 'Daftar wilayah gagal dimuat. ' + message(failure);
    error.hidden = false;
  }
}

const pages = { properti: propertyPage, ringkasan: overview, booking: bookingsPage, kontrak: contractsPage, kamar: roomsPage, inventaris: inventoryPage, keluhan: complaintsPage };

export async function renderOperations(app, hash, signal, api) {
  const [path, search = ''] = hash.slice(1).split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const query = new URLSearchParams(search);
  if (!staff) {
    loginView(app, api, signal);
    return;
  }

  const showFailure = (panel, failure) => {
    if (signal.aborted || handleAuthFailure(failure)) return;
    panel.innerHTML = `<p class="ops-flash is-error" role="alert">${esc(failure.status === 403
      ? 'Akun ini tidak punya akses ke data ini.' : failure.status === 404 ? 'Data tidak ditemukan.' : message(failure))}</p>
      <button class="secondary" type="button">Coba lagi</button>`;
    panel.querySelector('button').addEventListener('click', refresh);
  };
  if (staff.user.role === 'platform_admin') {
    await renderAdmin(app, {
      client: client(api), staff, demo: !api, tab: parts[1], query, signal, flashHtml, showFailure,
      setFlash(text) { flash = { text }; }, logout, onFailure: handleAuthFailure
    });
    return;
  }

  const [, kind, propertyId, requestedTab, detailId] = parts;
  const known = kind === 'p' && staff.properties.some(({ id }) => id === propertyId);
  if (!known) {
    if (kind !== 'tambah-properti' && staff.properties.length) {
      location.replace(route(staff.properties[0].id));
      return;
    }
    const isOwner = staff.user.role === 'owner';
    const title = isOwner ? 'Tambah properti' : 'Pilih properti';
    document.title = title + ' - Kos Mate';
    app.innerHTML = `<section class="wrap ops-login"><p class="eyebrow">${labels.role[staff.user.role]} · ${esc(staff.user.name)}</p>
      <h1 tabindex="-1">${title}</h1>${flashHtml()}
      ${isOwner ? createPropertyForm : addPropertyForm(api, signal)}
      <div class="ops-actions">${staff.properties.length ? `<a class="secondary" href="${route(staff.properties[0].id)}">Kembali</a>` : ''}
      <button class="text-button" type="button" data-ops-logout>Keluar</button></div></section>`;
    app.querySelector('[data-ops-logout]').addEventListener('click', logout);
    if (isOwner) bindCreateProperty(app, api, signal);
    else bindAddProperty(app, api, signal);
    app.querySelector('h1').focus();
    return;
  }

  const tab = Object.hasOwn(pages, requestedTab) ? requestedTab : 'ringkasan';
  const view = shell(app, api, propertyId, tab);
  const ctx = { api, token: staff.token, propertyId, query, signal, ...view };
  try {
    if (tab === 'keluhan' && detailId) await complaintDetail(ctx, detailId);
    else await pages[tab](ctx);
  } catch (failure) {
    showFailure(view.panel, failure);
  }
}
