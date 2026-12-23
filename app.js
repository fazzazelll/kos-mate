import { facilities, findProperties, availableRooms, getProperty, simulateBooking } from './data.js';
import { addRentalMonths, createApi } from './api.js';
import { apiBaseUrl } from './config.js';
import { enterStaff, leaveStaff, renderOperations } from './operations.js';
import { demoApi } from './ops-demo.js';
import { renderRolePicker, renderWrongRole, roleBadge } from './roles.js';
import { renderTenant, tenantRoute } from './tenant.js';
import { bindForm, esc as escapeHtml, go, rupiah } from './ui.js';

const app = document.querySelector('#app');
const booking = document.querySelector('#booking');
const accountNav = document.querySelector('#account-nav');
const api = apiBaseUrl ? createApi(apiBaseUrl) : null;
let session = null;
let demoRole = null; // Hanya mode demo: satu role aktif pada satu waktu.
const attempts = new Map();
if (api) {
  document.querySelector('.demo').hidden = true;
  document.querySelector('#footer-caption').textContent = 'Pencarian dan booking kos';
}
updateAccountNav();
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' });
const initialFilters = { location: '', maxPrice: Infinity, facility: '', sort: 'newest' };
let filters = { ...initialFilters };
let lastProperty = '';
let resultFocus = false;
let routeRequest;
let resultsRequest;
const tags = (list) => list.map((name) => '<span>' + escapeHtml(name) + '</span>').join('');

function updateAccountNav() {
  if (!api) {
    updateRoleHeader();
    return;
  }
  accountNav.innerHTML = `<a class="account-link" href="#/booking-saya">Booking Saya</a>
    <button class="secondary" type="button">${session ? 'Keluar' : 'Masuk'}</button>`;
  accountNav.querySelector('button').addEventListener('click', () => {
    if (session) endSession();
    else openLogin();
  });
}

function updateRoleHeader() {
  const pill = document.querySelector('.demo');
  document.querySelector('#operations-link').hidden = true;
  if (demoRole) document.body.dataset.roleTheme = demoRole;
  else delete document.body.dataset.roleTheme;
  pill.innerHTML = demoRole ? roleBadge(demoRole) : 'Demo<span class="demo-detail"> · Data simulasi</span>';
  const links = !demoRole ? [] : demoRole === 'tenant'
    ? [['#/', 'Cari kos', !location.hash || location.hash === '#/' || location.hash.startsWith('#/kos/')], ['#/booking-saya', 'Booking Saya', tenantRoute.test(location.hash)]]
    : [['#/operasional', 'Panel', isOperations(location.hash)]];
  accountNav.innerHTML = links.map(([href, text, current]) => `<a class="account-link" href="${href}"${current ? ' aria-current="page"' : ''}>${text}</a>`).join('') +
    (location.hash === '#/role' || (!demoRole && !location.hash) ? '' : `<a class="secondary role-switch" href="#/role">${demoRole ? 'Ganti role' : 'Pilih role'}</a>`);
}

async function chooseRole(role, hash = '#/') {
  const result = await demoApi.demoLogin(role);
  session = null;
  leaveStaff();
  demoRole = role;
  if (role === 'tenant') {
    startSession(result);
    go(hash);
  } else {
    await enterStaff(demoApi, result);
  }
}

function endSession() {
  session = null;
  updateAccountNav();
  if (tenantRoute.test(location.hash)) render();
}

function startSession(result) {
  session = { token: result.accessToken, tenantId: String(result.user.id) };
  updateAccountNav();
}

const accountForms = `<div class="account-forms">
  <form class="login-form" data-form="login">
    <label>Email<input type="email" name="email" autocomplete="username" required></label>
    <label>Kata sandi<input type="password" name="password" autocomplete="current-password" required></label>
    <p class="form-error" role="alert" hidden></p>
    <button class="primary" type="submit">Masuk sebagai penyewa</button>
    <p class="fine">Belum punya akun? <button class="text-button" type="button" data-show="register">Daftar</button></p>
  </form>
  <form class="login-form" data-form="register" hidden>
    <label>Nama lengkap<input name="name" autocomplete="name" maxlength="150" required></label>
    <label>Email<input type="email" name="email" autocomplete="username" maxlength="254" required></label>
    <label>Nomor telepon (opsional)<input type="tel" name="phone" autocomplete="tel"></label>
    <label>Kata sandi (minimal 8 karakter)<input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="128" required></label>
    <p class="form-error" role="alert" hidden></p>
    <button class="primary" type="submit">Daftar sebagai penyewa</button>
    <p class="fine">Sudah punya akun? <button class="text-button" type="button" data-show="login">Masuk</button></p>
  </form>
</div>`;

function bindAccountForms(container, onSuccess) {
  const login = container.querySelector('[data-form=login]');
  const register = container.querySelector('[data-form=register]');
  for (const button of container.querySelectorAll('[data-show]')) {
    button.addEventListener('click', () => {
      const next = button.dataset.show === 'login' ? login : register;
      login.hidden = next !== login;
      register.hidden = next !== register;
      next.elements.email.value ||= (next === login ? register : login).elements.email.value;
      next.querySelector('input').focus();
    });
  }
  const showError = (form, text) => {
    const error = form.querySelector('[role=alert]');
    error.textContent = text;
    error.hidden = false;
  };

  function bind(form, authenticate, errors) {
    bindForm(form, {
      onSubmit: async (values) => {
        try {
          return await authenticate(values);
        } finally {
          form.elements.password.value = '';
        }
      },
      onDone(result) {
        if (!booking.open) return;
        if (result.user.role !== 'tenant') {
          showError(form, 'Akun ini bukan akun penyewa. Owner dan pengelola masuk lewat menu Operasional.');
          return;
        }
        startSession(result);
        onSuccess();
      },
      onFailure(failure) {
        if (!errors[failure.code]) return false;
        showError(form, errors[failure.code]);
        return true;
      }
    });
  }

  const signIn = (values) => api.login(values.get('email').trim(), values.get('password'));
  bind(login, signIn, { INVALID_CREDENTIALS: 'Email atau kata sandi salah.', ACCOUNT_NOT_ACTIVE: 'Akun ini sedang tidak aktif.' });
  bind(register, async (values) => {
    await api.register({
      name: values.get('name').trim(), email: values.get('email').trim(),
      phone: values.get('phone').trim() || undefined, password: values.get('password')
    });
    return signIn(values);
  }, { EMAIL_ALREADY_REGISTERED: 'Email ini sudah terdaftar. Masuk dengan akun tersebut.' });
}

function openLogin() {
  const finish = () => {
    booking.close();
    if (tenantRoute.test(location.hash)) render();
  };
  booking.innerHTML = `<div class="dialog-heading"><h2 id="booking-title">Masuk ke Kos Mate</h2>
    <form method="dialog"><button class="close" type="submit" aria-label="Tutup">×</button></form></div>
    ${accountForms}`;
  bindAccountForms(booking, finish);
  booking.showModal();
}

function card(property) {
  const rooms = api ? null : availableRooms(property, filters.maxPrice);
  const price = api ? property.minPrice : Math.min(...rooms.map((room) => room.price));
  const count = api ? property.matchingRoomCount : rooms.length;
  return `<a class="card" href="#/kos/${encodeURIComponent(property.id)}">
    <div class="card-photo ${api ? 'api-photo' : 'photo ' + property.image}">
    <span class="availability">${Number(count)} kamar ${api ? 'cocok' : 'tersedia'}</span></div>
    <div class="card-body"><h3>${escapeHtml(property.name)}</h3><p class="location">${escapeHtml(property.district)}, ${escapeHtml(property.city)}</p>
    <div class="tags">${tags(property.facilities)}</div>
    <div class="card-bottom"><div class="card-price"><span>Mulai dari</span><strong>${rupiah.format(price)}</strong><span> / bulan</span></div>
    <span class="card-action">Lihat kamar</span></div></div>
  </a>`;
}

async function updateResults() {
  const results = document.querySelector('#results');
  const count = document.querySelector('#result-count');
  resultsRequest?.abort();
  const request = new AbortController();
  resultsRequest = request;
  document.querySelector('#reset').hidden = !filters.location && !filters.facility && filters.maxPrice === Infinity;
  let list;
  try {
    if (api) {
      count.textContent = 'Memuat hasil pencarian…';
      results.replaceChildren();
      list = await api.findProperties(filters, request.signal);
    } else {
      list = findProperties(filters);
    }
  } catch {
    if (request.signal.aborted) return;
    count.textContent = 'Pencarian gagal dimuat';
    results.innerHTML = '<div class="empty"><p>Periksa koneksi ke backend Kos Mate.</p><button class="secondary" type="button">Coba lagi</button></div>';
    results.querySelector('button').addEventListener('click', updateResults);
    return;
  }
  if (request.signal.aborted) return;
  count.textContent = list.length + ' kos ditemukan';
  results.innerHTML = list.length ? list.map(card).join('') :
    '<div class="empty"><h3>Belum ada kos yang cocok</h3><p>Coba lokasi lain atau ubah filter pencarian.</p><button class="secondary" type="button" id="empty-reset">Reset filter</button></div>';
  document.querySelector('#empty-reset')?.addEventListener('click', resetFilters);
  if (resultFocus) {
    results.querySelector('[href="#/kos/' + encodeURIComponent(lastProperty) + '"]')?.focus();
    resultFocus = false;
  }
}

function resetFilters() {
  filters = { ...initialFilters };
  document.querySelector('#search').reset();
  document.querySelector('#sort').value = filters.sort;
  updateResults();
  document.querySelector('#location').focus();
}

function home(signal) {
  document.title = 'Kos Mate — Cari kos';
  app.innerHTML = `
    <section class="wrap hero">
      <div class="hero-panel">
        <div class="hero-copy"><p class="eyebrow">${api ? 'Pencarian kos' : 'Cari kos di Malang'}</p>
          <h1>Temukan<br><em>kos yang pas.</em></h1>
          <p class="hero-description">Bandingkan harga, fasilitas, dan kamar yang tersedia dalam satu pencarian.</p>
        </div>
        <div class="hero-photo photo" role="img" aria-label="Ilustrasi kamar kos dengan tempat tidur, meja belajar, dan jendela besar"></div>
      </div>
      <form id="search" class="search" aria-label="Cari dan filter kos">
        <label>Lokasi atau nama kos<input id="location" name="location" placeholder="${api ? 'Contoh: Palmerah' : 'Contoh: Lowokwaru'}" type="search"></label>
        <label>Harga per bulan<select id="price" name="maxPrice">
          <option value="">Semua harga</option><option value="1000000">Maks. Rp1.000.000</option>
          <option value="1500000">Maks. Rp1.500.000</option><option value="2000000">Maks. Rp2.000.000</option>
        </select></label>
        <label>Fasilitas<select id="facility" name="facility"><option value="">Semua fasilitas</option>
          ${api ? '' : facilities.map((name) => '<option>' + escapeHtml(name) + '</option>').join('')}
        </select></label>
        <button class="primary search-button" type="submit"><span class="search-icon" aria-hidden="true"></span>Cari kos</button>
      </form>
    </section>
    <section class="wrap listings" aria-labelledby="results-title">
      <div class="results-heading"><h2 id="results-title" tabindex="-1">Pilihan kos</h2>
      <div class="results-meta"><p id="result-count" role="status"></p>
      <label class="sort">Urutkan<select id="sort"><option value="newest">${api ? 'Terbaru' : 'Bawaan'}</option><option value="price_asc">Harga terendah</option><option value="price_desc">Harga tertinggi</option></select></label><button id="reset" hidden class="text-button" type="button">Reset filter</button></div></div>
      <div id="results" class="grid"></div>
    </section>`;
  const form = document.querySelector('#search');
  form.elements.location.value = filters.location;
  form.elements.maxPrice.value = filters.maxPrice === Infinity ? '' : filters.maxPrice;
  const facility = form.elements.facility;
  if (api) {
    facility.disabled = true;
    facility.options[0].textContent = 'Memuat fasilitas…';
    api.getFacilities(signal).then((list) => {
      if (signal.aborted) return;
      facility.options[0].textContent = 'Semua fasilitas';
      facility.append(...list.map((item) => new Option(item.name, String(item.id))));
      facility.value = filters.facility;
      facility.disabled = false;
    }).catch(() => {
      if (!signal.aborted) facility.options[0].textContent = 'Fasilitas gagal dimuat';
    });
  } else {
    facility.value = filters.facility;
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = new FormData(form);
    filters = {
      ...filters,
      location: query.get('location').trim(),
      maxPrice: query.get('maxPrice') ? Number(query.get('maxPrice')) : Infinity,
      facility: query.get('facility') ?? filters.facility
    };
    updateResults();
    document.querySelector('#results-title').focus();
  });
  document.querySelector('#reset').addEventListener('click', resetFilters);
  const sort = document.querySelector('#sort');
  sort.value = filters.sort;
  sort.addEventListener('change', () => {
    filters.sort = sort.value;
    updateResults();
  });
  updateResults();
}

function detail(property) {
  document.title = property.name + ' — Kos Mate';
  const minimum = Math.min(...availableRooms(property).map((room) => room.price));
  app.innerHTML = `<section class="wrap detail">
    <a class="back" href="#/">Kembali ke hasil kos</a>
    <div class="detail-head"><div><p class="eyebrow">${escapeHtml(property.district)}, ${escapeHtml(property.city)}</p>
      <h1 tabindex="-1">${escapeHtml(property.name)}</h1></div>
      ${Number.isFinite(minimum) ? `<div class="detail-price"><span>Mulai dari</span><strong>${rupiah.format(minimum)}</strong><span> / bulan</span></div>` : ''}
    </div>
    ${api ? '' : `<div class="detail-photo photo ${property.image}" role="img" aria-label="Ilustrasi kamar ${escapeHtml(property.name)}"></div>`}
    <div class="detail-grid"><div class="detail-about"><h2>Tentang kos</h2>
      ${property.fullAddress ? `<p>${escapeHtml(property.fullAddress)}</p>` : ''}
      ${property.description ? `<p>${escapeHtml(property.description)}</p>` : ''}
      <h3>Fasilitas</h3>${property.facilities.length ? `<div class="tags">${tags(property.facilities)}</div>` : '<p>Belum ada fasilitas properti yang dicantumkan.</p>'}</div>
      <div><h2>Pilih kamar</h2>${property.rooms.length ? property.rooms.map((room) => `<article class="room">
        <div><h3>${escapeHtml(room.name)}</h3><p>${api ? `${escapeHtml(room.type)} · ${Number(room.capacity)} orang` : `${room.area} m² · ${room.available ? 'Tersedia' : 'Penuh'}`}</p>
        ${room.facilities?.length ? `<div class="tags">${tags(room.facilities)}</div>` : ''}
        <strong>${rupiah.format(room.price)} / bulan</strong></div>
        <button type="button" class="primary" data-room="${escapeHtml(room.id)}" ${room.available ? '' : 'disabled'}>${room.available ? 'Pilih kamar' : 'Penuh'}</button>
      </article>`).join('') : '<p>Belum ada kamar yang tersedia.</p>'}</div></div>
  </section>`;
  app.querySelector('.back').addEventListener('click', () => { resultFocus = true; });
  app.querySelectorAll('[data-room]:enabled').forEach((button) => {
    button.addEventListener('click', () => openBooking(property, property.rooms.find((room) => room.id === button.dataset.room)));
  });
  app.querySelector('h1').focus();
}

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function openBooking(property, room) {
  if (!api && demoRole !== 'tenant') {
    booking.innerHTML = `<div class="dialog-heading"><h2 id="booking-title">Booking untuk penyewa</h2>
      <form method="dialog"><button class="close" type="submit" aria-label="Tutup">×</button></form></div>
      <p>Hanya role penyewa yang bisa mengajukan booking.</p>
      <button class="primary" type="button">Lanjut sebagai penyewa</button>`;
    booking.querySelector('.primary').addEventListener('click', () => chooseRole('tenant', location.hash));
    booking.showModal();
    return;
  }
  booking.innerHTML = `<div class="dialog-heading"><h2 id="booking-title">${api ? 'Booking kamar' : 'Simulasi booking'}</h2>
    <form method="dialog"><button class="close" type="submit" aria-label="Tutup">×</button></form></div>
    <p>${escapeHtml(property.name)} · ${escapeHtml(room.name)}</p>
    <form id="book-form">
      <label>Tanggal masuk<input type="date" name="start" required min="${localDate()}"></label>
      <label>Durasi sewa (bulan)<input type="number" name="months" min="1" max="12" step="1" value="1" required></label>
      <p class="total">Estimasi sewa <strong id="estimate">${rupiah.format(room.price)}</strong></p>
      ${api ? '' : '<p class="fine">Pemesanan ini memakai data simulasi.</p><p role="alert" id="booking-error" hidden>Periksa tanggal masuk dan durasi sewamu.</p>'}
      ${api ? '<p class="fine" role="status" id="availability-status" hidden></p>' : ''}
      <button class="primary" type="submit">${api ? 'Cek ketersediaan' : 'Konfirmasi simulasi'}</button>
    </form>
    ${api ? `<div id="booking-login" hidden>${accountForms}</div>
      <div id="booking-confirm" hidden><p id="booking-period"></p>
      <p class="form-error" role="alert" hidden></p><button class="primary" type="button">Ajukan booking</button></div>` : ''}`;
  const form = booking.querySelector('#book-form');
  form.elements.months.addEventListener('input', () => {
    const months = form.elements.months.valueAsNumber;
    booking.querySelector('#estimate').textContent = form.elements.months.validity.valid ? rupiah.format(room.price * months) : '—';
  });
  if (api) bindApiBooking(form, property, room, routeRequest.signal);
  else form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = simulateBooking(property.id, room.id, form.elements.start.value, form.elements.months.valueAsNumber);
    if (!result) {
      booking.querySelector('#booking-error').hidden = false;
      return;
    }
    booking.innerHTML = `<h2 id="booking-title" tabindex="-1">Simulasi selesai</h2>
      <p>${escapeHtml(result.property.name)} · ${escapeHtml(result.room.name)}</p>
      <dl class="summary"><div><dt>Tanggal masuk</dt><dd>${dateFormat.format(result.start)}</dd></div>
      <div><dt>Durasi sewa</dt><dd>${result.months} bulan</dd></div>
      <div><dt>Estimasi sewa</dt><dd>${rupiah.format(result.total)}</dd></div></dl>
      <p class="fine">Status ketersediaan kamar tetap mengikuti data demo.</p>
      <form method="dialog"><button class="primary" type="submit">Selesai</button></form>`;
    booking.querySelector('h2').focus();
  });
  booking.showModal();
}

function attemptStorageKey(input) {
  return JSON.stringify(['kosmate-booking', apiBaseUrl, session.tenantId, input.roomId, input.requestedStartDate, input.requestedEndDate]);
}

function readAttempt(storageKey) {
  try {
    return sessionStorage.getItem(storageKey) ?? attempts.get(storageKey);
  } catch {
    return attempts.get(storageKey);
  }
}

function rememberAttempt(storageKey, key) {
  attempts.set(storageKey, key);
  try { sessionStorage.setItem(storageKey, key); } catch { /* The in-memory copy supports retry in this page. */ }
}

function forgetAttempt(storageKey) {
  attempts.delete(storageKey);
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be unavailable. */ }
}

function formatBookingDate(value) {
  return dateFormat.format(new Date(value.slice(0, 10) + 'T12:00:00'));
}

function bindApiBooking(form, property, room, signal) {
  const status = form.querySelector('#availability-status');
  const submit = form.querySelector('button[type=submit]');
  const start = form.elements.start;
  const months = form.elements.months;
  const login = booking.querySelector('#booking-login');
  const confirm = booking.querySelector('#booking-confirm');
  const send = confirm.querySelector('button');
  const error = confirm.querySelector('[role=alert]');
  const close = booking.querySelector('.close');
  const stillOpen = () => form.isConnected && booking.open && !signal.aborted;
  const setDateControls = (disabled) => { submit.disabled = start.disabled = months.disabled = disabled; };
  let selection = null;

  function showConfirmation() {
    login.hidden = Boolean(session);
    confirm.hidden = !session;
    if (!session) return;
    const retry = Boolean(readAttempt(attemptStorageKey(selection)));
    send.textContent = retry ? 'Coba kirim lagi' : 'Ajukan booking';
    confirm.querySelector('#booking-period').textContent = formatBookingDate(selection.requestedStartDate) +
      ' – ' + formatBookingDate(selection.requestedEndDate);
    send.focus();
  }

  bindAccountForms(login, () => {
    if (selection) showConfirmation();
  });

  form.addEventListener('input', () => {
    selection = null;
    status.hidden = login.hidden = confirm.hidden = error.hidden = true;
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    login.hidden = confirm.hidden = error.hidden = true;
    const from = start.value;
    const to = addRentalMonths(from, months.valueAsNumber);
    const input = { roomId: room.id, requestedStartDate: from, requestedEndDate: to };
    status.hidden = false;
    if (session && readAttempt(attemptStorageKey(input))) {
      selection = input;
      status.textContent = 'Ada pengajuan yang menunggu konfirmasi. Coba kirim lagi untuk memeriksa hasilnya.';
      showConfirmation();
      return;
    }
    selection = null;
    status.textContent = 'Mengecek ketersediaan…';
    setDateControls(true);
    try {
      const result = await api.checkAvailability(room.id, from, to, AbortSignal.any([signal, AbortSignal.timeout(12000)]));
      if (!stillOpen()) return;
      status.textContent = result.isAvailable ? 'Kamar tersedia pada periode ini.' : 'Kamar tidak tersedia pada periode ini. Coba tanggal lain.';
      if (result.isAvailable) {
        selection = input;
        showConfirmation();
        if (!session) login.querySelector('input').focus();
      }
    } catch {
      if (stillOpen()) status.textContent = 'Ketersediaan gagal dimuat. Coba lagi.';
    } finally {
      setDateControls(false);
    }
  });

  send.addEventListener('click', async () => {
    if (send.disabled || !session || !selection) return;
    const input = selection;
    const storageKey = attemptStorageKey(input);
    const key = readAttempt(storageKey) ?? crypto.randomUUID();
    rememberAttempt(storageKey, key);
    error.hidden = true;
    send.disabled = close.disabled = true;
    setDateControls(true);
    send.textContent = 'Mengirim…';
    try {
      const result = await api.createBooking(session.token, input, key);
      forgetAttempt(storageKey);
      if (!stillOpen()) return;
      booking.innerHTML = `<h2 id="booking-title" tabindex="-1">Booking diajukan</h2>
        <p>${escapeHtml(property.name)} · ${escapeHtml(room.name)}</p>
        <p>Booking #${escapeHtml(result.id)} · Menunggu persetujuan</p>
        <div class="booking-actions"><a class="primary" href="#/booking-saya">Lihat Booking Saya</a>
        <form method="dialog"><button class="secondary" type="submit">Tutup</button></form></div>`;
      booking.querySelector('h2').focus();
    } catch (failure) {
      if (!stillOpen()) return;
      if (failure.status === 401) {
        session = null;
        updateAccountNav();
        status.textContent = 'Sesi berakhir. Masuk lagi untuk melanjutkan pengajuan.';
        showConfirmation();
        login.querySelector('input').focus();
      } else if (['BOOKING_DATE_CONFLICT', 'ROOM_NOT_AVAILABLE', 'ROOM_NOT_FOUND', 'VALIDATION_ERROR'].includes(failure.code)) {
        forgetAttempt(storageKey);
        selection = null;
        confirm.hidden = true;
        status.textContent = 'Kamar atau periode ini tidak bisa dipesan. Periksa tanggal atau pilih kamar lain.';
      } else if (failure.status === 403 || ['IDEMPOTENCY_KEY_REUSED', 'IDEMPOTENCY_KEY_EXPIRED'].includes(failure.code)) {
        forgetAttempt(storageKey);
        selection = null;
        confirm.hidden = true;
        status.textContent = 'Pengajuan tidak dapat dilanjutkan. Periksa Booking Saya sebelum mengajukan ulang.';
      } else {
        error.textContent = 'Status pengajuan belum terkonfirmasi. Coba kirim lagi untuk memeriksa hasilnya.';
        error.hidden = false;
      }
    } finally {
      send.disabled = close.disabled = false;
      setDateControls(false);
      send.textContent = 'Coba kirim lagi';
    }
  });
}

function showPropertyMessage(message, retry = false) {
  app.innerHTML = `<section class="wrap detail"><h1 tabindex="-1">${message}</h1>
    ${retry ? '<button class="secondary retry-detail" type="button">Coba lagi</button> ' : ''}
    <a class="back" href="#/">Lihat pilihan kos</a></section>`;
  app.querySelector('.retry-detail')?.addEventListener('click', render);
  app.querySelector('h1').focus();
}

const isOperations = (hash) => /^#\/operasional(?:[/?]|$)/.test(hash);

// Mode demo: pilih role lebih dulu, dan halaman tiap role tidak bercampur. Mengembalikan true bila halaman sudah ditangani.
function renderDemoRole(operationsRoute) {
  const tenantPage = tenantRoute.test(location.hash);
  updateRoleHeader();
  if (location.hash === '#/role' || (!demoRole && (!location.hash || operationsRoute || tenantPage))) {
    renderRolePicker(app, chooseRole);
    return true;
  }
  if (!demoRole) return false;
  const staffRole = demoRole !== 'tenant';
  if (staffRole && !location.hash) {
    location.replace('#/operasional');
    return true;
  }
  if (staffRole ? tenantPage : operationsRoute) {
    renderWrongRole(app, demoRole, staffRole ? 'penyewa' : 'owner, pengelola, dan admin platform');
    return true;
  }
  return false;
}

async function render() {
  if (booking.open) booking.close();
  routeRequest?.abort();
  resultsRequest?.abort();
  routeRequest = new AbortController();
  const { signal } = routeRequest;
  const operationsRoute = isOperations(location.hash);
  document.querySelector('#operations-link').setAttribute('aria-current', operationsRoute ? 'true' : 'false');
  if (!api && renderDemoRole(operationsRoute)) return;
  if (operationsRoute) {
    renderOperations(app, location.hash, signal, api);
    return;
  }
  if (tenantRoute.test(location.hash)) {
    await renderTenant(app, signal, { client: api ?? demoApi, session, openLogin, endSession });
    return;
  }
  if (!location.hash.startsWith('#/kos/')) {
    home(signal);
    return;
  }

  const id = location.hash.slice('#/kos/'.length);
  let property;
  try {
    if (api && /^[1-9][0-9]*$/.test(id)) {
      document.title = 'Memuat detail — Kos Mate';
      app.innerHTML = '<p class="wrap detail" role="status">Memuat detail kos…</p>';
      property = await api.getProperty(id, signal);
    } else if (!api && /^[a-z-]+$/.test(id)) {
      property = getProperty(id);
    }
  } catch (error) {
    if (signal.aborted) return;
    if (error.status !== 404) {
      document.title = 'Detail gagal dimuat — Kos Mate';
      showPropertyMessage('Detail kos gagal dimuat', true);
      return;
    }
  }
  if (signal.aborted) return;
  if (!property) {
    document.title = 'Kos tidak ditemukan — Kos Mate';
    showPropertyMessage('Kos tidak ditemukan');
    return;
  }
  lastProperty = property.id;
  detail(property);
}

window.addEventListener('hashchange', render);
render();
