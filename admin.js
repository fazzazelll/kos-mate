// Halaman platform_admin di panel operasional: akun pengguna dan penetapan pengelola properti.
import { badge, bindForm, empty, esc, filterForm, labels, moment, openForm, pager, refresh } from './ui.js';

const base = '#/operasional';
const tabs = [['pengguna', 'Pengguna'], ['pengelola', 'Pengelola properti']];

const link = (tab, query = {}) => {
  const search = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
  return `${base}/${tab}${search.size ? '?' + search : ''}`;
};
const options = (group, value) => Object.entries(labels[group]).map(([id, text]) =>
  `<option value="${id}"${id === value ? ' selected' : ''}>${text}</option>`).join('');

async function usersPage({ client, token, user, panel, dialog, query, signal, form }) {
  const filters = { q: query.get('q') ?? '', role: query.get('role') ?? '', accountStatus: query.get('accountStatus') ?? '' };
  const { data, meta } = await client.getUsers(token, { ...filters, page: query.get('page') ?? 1 }, signal);
  if (signal.aborted) return;
  panel.innerHTML = `<div class="ops-filters">
      <form class="ops-filter" data-search><label>Nama atau email<input type="search" name="q" maxlength="100" value="${esc(filters.q)}"></label></form>
      ${filterForm('role', 'role', filters.role, 'Role')}${filterForm('accountStatus', 'account', filters.accountStatus, 'Status akun')}</div>` +
    (data.length ? `<ul class="ops-list">${data.map((item) => `<li class="ops-item">
      <div class="ops-item-main">
        <h3>${esc(item.name)}</h3>
        <p>${esc(item.email)}${item.phone ? ' · ' + esc(item.phone) : ''}</p>
        <p class="ops-meta">${esc(labels.role[item.role] ?? item.role)} · terdaftar ${moment(item.createdAt)}</p>
        ${item.managedProperties.length ? `<p class="ops-meta">Mengelola ${item.managedProperties.map(({ name }) => esc(name)).join(', ')}</p>` : ''}
      </div>
      <div class="ops-item-side">${badge('account', item.accountStatus)}
        <div class="ops-actions">${item.id === user.id ? '<span class="ops-meta">Akunmu</span>'
          : `<button class="secondary" type="button" data-role="${esc(item.id)}">Ubah role</button>
             <button class="secondary" type="button" data-status="${esc(item.id)}">Ubah status</button>`}</div></div>
    </li>`).join('')}</ul>` : empty('Tidak ada pengguna yang cocok.')) +
    pager(meta, (page) => link('pengguna', { ...filters, page }));

  panel.querySelector('[data-search]').addEventListener('submit', (event) => {
    event.preventDefault();
    location.hash = link('pengguna', { ...filters, q: event.target.elements.q.value.trim() });
  });
  for (const select of panel.querySelectorAll('.ops-filter select')) {
    select.addEventListener('change', () => { location.hash = link('pengguna', { ...filters, [select.name]: select.value }); });
  }
  const find = (id) => data.find((item) => item.id === id);
  for (const button of panel.querySelectorAll('[data-role]')) {
    button.addEventListener('click', () => {
      const item = find(button.dataset.role);
      form(dialog, {
        title: 'Ubah role', submit: 'Simpan role',
        body: `<p>${esc(item.name)} · ${esc(item.email)}</p>
          <label>Role<select name="role">${options('role', item.role)}</select></label>
          <p class="fine">Berlaku seketika, dan satu akun hanya punya satu role. Admin platform bisa mengubah semua akun lain.</p>`,
        onSubmit: async (values) => {
          const role = values.get('role');
          if (role === item.role) return 'Tidak ada perubahan.';
          await client.setUserRole(token, item.id, role);
          return `${item.name} sekarang ${labels.role[role].toLowerCase()}.`;
        }
      });
    });
  }
  for (const button of panel.querySelectorAll('[data-status]')) {
    button.addEventListener('click', () => {
      const item = find(button.dataset.status);
      form(dialog, {
        title: 'Ubah status akun', submit: 'Simpan status',
        body: `<p>${esc(item.name)} · ${esc(item.email)}</p>
          <label>Status<select name="status">${options('account', item.accountStatus)}</select></label>
          <p class="fine">Akun yang tidak aktif langsung kehilangan akses, termasuk sesi yang sedang berjalan.</p>`,
        onSubmit: async (values) => {
          const status = values.get('status');
          if (status === item.accountStatus) return 'Tidak ada perubahan.';
          await client.setUserStatus(token, item.id, status);
          return `Status akun ${item.name}: ${labels.account[status].toLowerCase()}.`;
        }
      });
    });
  }
}

async function allManagers(client, token, signal) {
  const managers = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const { data, meta } = await client.getUsers(token, { role: 'property_admin', page, pageSize: 100 }, signal);
    managers.push(...data);
    totalPages = meta.totalPages;
  }
  return managers;
}

// Backend tidak punya daftar semua properti untuk platform_admin. Daftar ini menggabungkan properti yang tampil
// di pencarian dengan properti yang sudah punya pengelola. Sisanya bisa diatur lewat ID.
async function managersPage({ client, token, panel, dialog, signal, form, onFailure, setFlash }) {
  const [managers, listed] = await Promise.all([
    allManagers(client, token, signal),
    client.findProperties({ location: '', sort: 'newest' }, signal)
  ]);
  if (signal.aborted) return;
  const properties = new Map(listed.map((item) => [item.id, { id: item.id, name: item.name, place: `${item.district}, ${item.city}` }]));
  for (const manager of managers) {
    for (const { id, name } of manager.managedProperties) properties.set(id, { id, name, ...properties.get(id), manager });
  }
  const choices = (current) => `<label>Pengelola<select name="adminUserId"><option value="">Tanpa pengelola</option>${managers
    .filter((item) => item.accountStatus === 'active' || item.id === current?.id).map((item) =>
      `<option value="${esc(item.id)}"${item.id === current?.id ? ' selected' : ''}>${esc(item.name)} (${esc(item.email)})</option>`).join('')}</select></label>`;
  const save = async (propertyId, values) => {
    const saved = await client.setPropertyAdmin(token, propertyId, values.get('adminUserId') || null);
    const manager = managers.find(({ id }) => id === saved.adminUserId);
    return manager ? `${saved.name} sekarang dikelola ${manager.name}.` : `${saved.name} sekarang tanpa pengelola.`;
  };
  const list = [...properties.values()];
  panel.innerHTML = `${managers.length ? '' : '<p class="fine">Belum ada akun pengelola properti. Ubah role sebuah akun di tab Pengguna.</p>'}
    ${list.length ? `<ul class="ops-list">${list.map((item) => `<li class="ops-item">
      <div class="ops-item-main"><h3>${esc(item.name)}</h3>
        <p>${item.manager ? 'Dikelola ' + esc(item.manager.name) : 'Belum ada pengelola'}</p>
        <p class="ops-meta">ID ${esc(item.id)}${item.place ? ' · ' + esc(item.place) : ' · tidak tampil di pencarian'}</p></div>
      <div class="ops-item-side"><div class="ops-actions"><button class="secondary" type="button" data-property="${esc(item.id)}">Atur pengelola</button></div></div>
    </li>`).join('')}</ul>` : empty('Belum ada properti yang tampil di pencarian.')}
    <form class="ops-card ops-form" id="ops-assign-by-id"><h2>Properti lain</h2>
      <p>Properti draf atau dijeda tidak muncul di daftar ini. Masukkan ID dari owner.</p>
      <label>ID properti<input name="propertyId" inputmode="numeric" pattern="[1-9][0-9]*" required></label>${choices()}
      <p class="form-error" role="alert" hidden></p><button class="primary" type="submit">Simpan pengelola</button></form>`;
  for (const button of panel.querySelectorAll('[data-property]')) {
    button.addEventListener('click', () => {
      const item = properties.get(button.dataset.property);
      form(dialog, { title: item.name, submit: 'Simpan pengelola', body: choices(item.manager), onSubmit: (values) => save(item.id, values) });
    });
  }
  bindForm(panel.querySelector('#ops-assign-by-id'), {
    onSubmit: (values) => save(values.get('propertyId').trim(), values),
    onDone(text) { setFlash(text); refresh(); },
    onFailure
  });
}

export async function renderAdmin(app, { client, staff, demo, tab, query, signal, flashHtml, setFlash, logout, onFailure, showFailure }) {
  const current = tabs.some(([id]) => id === tab) ? tab : 'pengguna';
  const title = tabs.find(([id]) => id === current)[1];
  document.title = title + ' - Kos Mate';
  app.innerHTML = `<div class="wrap ops-shell">
    <aside class="ops-sidebar">
      <p class="ops-role-label">${labels.role.platform_admin}${demo ? ' · demo' : ''}</p>
      <p class="ops-user">${esc(staff.user.name)}</p>
      <nav aria-label="Menu admin">${tabs.map(([id, label]) =>
        `<a href="${link(id)}"${id === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
      ${demo ? '' : '<button class="text-button" type="button" data-ops-logout>Keluar</button>'}
    </aside>
    <section class="ops-work"><header class="ops-head"><h1 tabindex="-1">${title}</h1></header>
      ${flashHtml()}<div class="ops-panel ops-stack"><p role="status">Memuat…</p></div></section>
    <dialog class="ops-dialog" aria-labelledby="ops-dialog-title"></dialog>
  </div>`;
  app.querySelector('[data-ops-logout]')?.addEventListener('click', logout);
  app.querySelector('h1').focus();
  const panel = app.querySelector('.ops-panel');
  const form = (dialog, settings) => openForm(dialog, { ...settings, onDone(text) { setFlash(text); refresh(); }, onFailure });
  const ctx = { client, token: staff.token, user: staff.user, panel, dialog: app.querySelector('dialog'), query, signal, form, onFailure, setFlash };
  try {
    await (current === 'pengelola' ? managersPage : usersPage)(ctx);
  } catch (failure) {
    showFailure(panel, failure);
  }
}
