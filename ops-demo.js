// API tiruan untuk halaman penyewa dan panel operasional saat frontend berjalan tanpa backend (mode demo).
// Bentuk data, alur status, dan kode error meniru docs/API_REFERENCE.md backend revisi 0014.
// Perubahan disimpan di localStorage browser ini, jadi tetap ada setelah dimuat ulang dan terlihat di tab lain.
// Tidak ada yang dikirim ke server. reset() mengembalikan data contoh.
import { ApiError } from './api.js';

const DAY = 86400000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString();
// Tanggal kalender di zona waktu pengguna, sama dengan pilihan tanggal di form.
const dateOnly = (offsetDays) => new Date(Date.now() + offsetDays * DAY - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const clone = (value) => structuredClone(value);
const fail = (status, code, message) => { throw new ApiError(status, code, message); };

export const demoAccounts = {
  owner: { id: 'd-owner', name: 'Bu Laras (owner demo)', role: 'owner' },
  property_admin: { id: 'd-admin', name: 'Raka (pengelola demo)', role: 'property_admin' },
  platform_admin: { id: 'd-platform', name: 'Sinta (admin demo)', role: 'platform_admin' },
  tenant: { id: 't1', name: 'Nadia Putri (penyewa demo)', role: 'tenant' }
};

const tenants = {
  t1: { id: 't1', name: 'Nadia Putri', email: 'nadia@contoh.id', phone: '081200001001' },
  t2: { id: 't2', name: 'Bima Pratama', email: 'bima@contoh.id', phone: '081200001002' },
  t3: { id: 't3', name: 'Salsa Ramadhani', email: 'salsa@contoh.id', phone: '081200001003' },
  t4: { id: 't4', name: 'Yoga Firmansyah', email: 'yoga@contoh.id', phone: '081200001004' }
};

const roomTypes = [
  { id: '1', name: 'Standar', description: 'Kamar dasar, kamar mandi luar' },
  { id: '2', name: 'Deluxe', description: 'Kamar lebih luas dengan kamar mandi dalam' }
];

const facilityNames = {
  1: ['Wi-Fi', 'umum'], 2: ['Parkir motor', 'umum'], 4: ['Dapur bersama', 'umum'], 9: ['Kamar mandi dalam', 'kamar'],
  10: ['Kasur', 'kamar'], 11: ['Lemari', 'kamar'], 12: ['Meja belajar', 'kamar'], 18: ['Lampu', 'elektronik'], 20: ['AC', 'elektronik']
};
const facility = (id, notes = null) => ({ id: String(id), name: facilityNames[id][0], category: facilityNames[id][1], notes });

// Potongan wilayah untuk demo, bukan daftar lengkap.
const regions = [{ province: 'Jawa Timur', cities: [
  { city: 'Kota Malang', districts: ['Blimbing', 'Kedungkandang', 'Klojen', 'Lowokwaru', 'Sukun'] },
  { city: 'Kabupaten Malang', districts: ['Dau', 'Karangploso', 'Singosari'] }
] }];

const complaintCategories = [
  { code: 'electricity', label: 'Listrik', description: 'Lampu, stop kontak, token, korsleting' },
  { code: 'water', label: 'Air', description: 'Air mati, bocor, keran rusak' },
  { code: 'cleanliness', label: 'Kebersihan', description: 'Sampah, area bersama kotor' },
  { code: 'security', label: 'Keamanan', description: 'Kunci rusak, kehilangan, akses orang asing' },
  { code: 'facility', label: 'Fasilitas', description: 'AC, WiFi, perabot, fasilitas lain rusak' },
  { code: 'other', label: 'Lainnya', description: 'Keluhan di luar kategori di atas' }
];

function seed() {
  const properties = [
    { id: '101', name: 'Rumah Meranti', listingStatus: 'published', ownerUserId: 'd-owner', adminUserId: 'd-admin',
      image: 'meranti', description: 'Kos di lingkungan permukiman Lowokwaru. Setiap kamar memiliki meja belajar dan akses ke dapur bersama.', fullAddress: 'Alamat contoh, Lowokwaru', postalCode: null, latitude: null, longitude: null,
      facilities: [facility(1), facility(4)], location: { district: 'Lowokwaru', city: 'Kota Malang', province: 'Jawa Timur' } },
    { id: '102', name: 'Nara House', listingStatus: 'published', ownerUserId: 'd-owner', adminUserId: null,
      image: 'nara', description: 'Kos di Sukun dengan parkir motor dan area jemur bersama.', fullAddress: 'Alamat contoh, Sukun', postalCode: null, latitude: null, longitude: null,
      facilities: [facility(1), facility(2)], location: { district: 'Sukun', city: 'Kota Malang', province: 'Jawa Timur' } },
    { id: '103', name: 'Ruang Teduh', listingStatus: 'published', ownerUserId: 'd-owner', adminUserId: null,
      image: 'ruang-teduh', description: 'Pilihan kos di Dau dengan dapur bersama dan parkir motor.', fullAddress: 'Alamat contoh, Dau', postalCode: null, latitude: null, longitude: null,
      facilities: [facility(1), facility(2), facility(4)], location: { district: 'Dau', city: 'Kabupaten Malang', province: 'Jawa Timur' } }
  ];
  const rooms = [
    ['201', '101', '101', 1, 1250000, '1', 'available'], ['202', '101', '102', 1, 1450000, '2', 'available'],
    ['203', '101', '103', 2, 1250000, '1', 'maintenance'], ['204', '102', '202', 2, 950000, '1', 'available'],
    ['205', '102', '203', 2, 1100000, '1', 'available'], ['206', '103', '105', 1, 1600000, '2', 'available']
  ].map(([id, propertyId, roomNumber, floor, monthlyRent, typeId, operationalStatus]) => ({
    id, propertyId, roomNumber, floor, capacity: 1, monthlyRent, operationalStatus,
    roomType: { id: typeId, name: roomTypes.find((type) => type.id === typeId).name }
  }));
  const inventory = [];
  for (const room of rooms) {
    for (const facilityId of [10, 11, 18, ...(room.roomType.id === '2' ? [9, 20] : [])]) {
      inventory.push({ roomId: room.id, facilityId: String(facilityId), quantity: 1, conditionStatus: 'good', notes: null, lastCheckedAt: iso(-7) });
    }
  }
  Object.assign(inventory.find((item) => item.roomId === '201' && item.facilityId === '18'), { conditionStatus: 'damaged', notes: 'Lampu utama mati' });
  Object.assign(inventory.find((item) => item.roomId === '203' && item.facilityId === '11'), { conditionStatus: 'fair', notes: 'Engsel pintu longgar' });
  const bookings = [
    { id: '301', roomId: '202', tenant: 't2', status: 'pending', start: 45, end: 136, requestedAt: -1, hold: 1 },
    { id: '302', roomId: '204', tenant: 't3', status: 'pending', start: 45, end: 196, requestedAt: -0.2, hold: 1.8 },
    { id: '303', roomId: '205', tenant: 't4', status: 'approved', start: 20, end: 202, requestedAt: -2, hold: 1.5, decisionAt: -0.5 },
    { id: '305', roomId: '204', tenant: 't1', status: 'pending', start: 200, end: 290, requestedAt: -0.3, hold: 1.7 },
    { id: '304', roomId: '201', tenant: 't1', status: 'confirmed', start: -40, end: 142, requestedAt: -50, hold: -48, decisionAt: -49 }
  ].map((item) => ({
    id: item.id, roomId: item.roomId, tenantId: item.tenant, status: item.status,
    requestedStartDate: dateOnly(item.start), requestedEndDate: dateOnly(item.end), requestedAt: iso(item.requestedAt),
    holdExpiresAt: iso(item.hold), decisionAt: item.decisionAt == null ? null : iso(item.decisionAt), cancellationReason: null
  }));
  const contracts = [{
    id: '401', bookingId: '304', roomId: '201', tenantId: 't1', status: 'active', startDate: dateOnly(-40), endDate: dateOnly(142),
    monthlyRent: 1250000, depositAmount: 1250000, signedAt: iso(-45), createdAt: iso(-49)
  }];
  const complaints = [{
    id: '501', roomId: '201', tenantId: 't1', category: { code: 'electricity', label: 'Listrik' }, title: 'Lampu kamar mati',
    description: 'Lampu utama kamar tidak menyala sejak semalam.', status: 'open', createdAt: iso(-0.4), resolvedAt: null,
    updates: [{ id: '601', status: 'open', note: 'Laporan dibuat', createdAt: iso(-0.4), updatedBy: 'Nadia Putri', attachments: [] }]
  }, {
    id: '502', roomId: '201', tenantId: 't1', category: { code: 'water', label: 'Air' }, title: 'Keran wastafel bocor',
    description: 'Air menetes terus dari keran wastafel.', status: 'in_progress', createdAt: iso(-3), resolvedAt: null,
    updates: [
      { id: '602', status: 'open', note: 'Laporan dibuat', createdAt: iso(-3), updatedBy: 'Nadia Putri', attachments: [] },
      { id: '603', status: 'in_progress', note: 'Tukang dijadwalkan datang besok pagi.', createdAt: iso(-2), updatedBy: 'Raka (pengelola demo)', attachments: [] }
    ]
  }];
  const users = [
    ...Object.values(demoAccounts).filter(({ role }) => role !== 'tenant').map((item) => ({ ...item, email: item.id.slice(2) + '@contoh.id', phone: null })),
    { id: 'd-admin2', name: 'Dimas Saputra', email: 'dimas@contoh.id', phone: null, role: 'property_admin' },
    ...Object.values(tenants).map((item) => ({ ...item, role: 'tenant' }))
  ].map((item) => ({ ...item, accountStatus: 'active', createdAt: iso(-60) }));
  return { users, properties, rooms, inventory, bookings, contracts, complaints, nextId: 700 };
}

// Naikkan versi bila bentuk data di seed() berubah, supaya simpanan lama tidak dipakai.
const STORAGE_KEY = 'kosmate-demo-v1';

const CONTRACT_TRANSITIONS = { draft: ['scheduled', 'terminated'], scheduled: ['active', 'terminated'], active: ['completed', 'terminated'] };
const COMPLAINT_TRANSITIONS = { open: ['in_progress', 'resolved', 'rejected'], in_progress: ['resolved', 'rejected'], resolved: ['closed', 'in_progress'] };

function createDemoApi() {
  let db = seed();
  let stored = null;

  // Dibaca ulang sebelum setiap operasi, karena tab lain bisa sudah mengubahnya.
  function load() {
    try {
      const text = localStorage.getItem(STORAGE_KEY);
      if (!text || text === stored) return;
      const saved = JSON.parse(text);
      if (Object.entries(seed()).some(([name, value]) => Array.isArray(value) !== Array.isArray(saved[name]))) return;
      db = saved;
      stored = text;
    } catch { /* Penyimpanan diblokir atau isinya rusak: pakai data di memori. */ }
  }
  function save() {
    const text = JSON.stringify(db);
    if (text === stored) return;
    try {
      localStorage.setItem(STORAGE_KEY, text);
      stored = text;
    } catch { /* Perubahan tetap ada sampai halaman dimuat ulang. */ }
  }
  const today = () => dateOnly(0);
  const nextId = () => String(db.nextId++);
  const user = (token) => Object.values(demoAccounts).find((account) => 'demo:' + account.role === token) ?? fail(401, 'UNAUTHENTICATED', 'Sesi demo berakhir.');

  function property(token, propertyId) {
    const account = user(token);
    const item = db.properties.find(({ id }) => id === String(propertyId)) ?? fail(404, 'PROPERTY_NOT_FOUND', 'Properti tidak ditemukan.');
    const allowed = account.role === 'owner' ? item.ownerUserId === account.id : item.adminUserId === account.id;
    if (!allowed) fail(403, 'FORBIDDEN', 'Anda tidak mengelola properti ini.');
    return item;
  }
  const platformAdmin = (token) => user(token).role === 'platform_admin' || fail(403, 'FORBIDDEN', 'Hanya admin platform.');
  const userView = (item) => clone({ ...item, managedProperties: db.properties.filter(({ adminUserId }) => adminUserId === item.id).map(({ id, name }) => ({ id, name })) });
  const propertyView = (item) => {
    const { ownerUserId, ...rest } = item;
    return clone({ ...rest, roomCount: db.rooms.filter((room) => room.propertyId === item.id).length });
  };
  const roomView = (room) => clone({ ...room, facilities: db.inventory.filter((item) => item.roomId === room.id)
    .map((item) => facility(item.facilityId, item.notes)) });
  const ownBooking = (token, bookingId) => {
    expire();
    return db.bookings.find(({ id, tenantId }) => id === String(bookingId) && tenantId === user(token).id) ??
      fail(404, 'BOOKING_NOT_FOUND', 'Booking tidak ditemukan.');
  };
  const roomOf = (token, roomId) => {
    const room = db.rooms.find(({ id }) => id === String(roomId)) ?? fail(404, 'ROOM_NOT_FOUND', 'Kamar tidak ditemukan.');
    property(token, room.propertyId);
    return room;
  };
  const page = (list, number = 1, size = 20) => ({
    data: clone(list.slice((number - 1) * size, number * size)),
    meta: { page: Number(number), pageSize: size, total: list.length, totalPages: Math.max(1, Math.ceil(list.length / size)) }
  });
  const expire = () => {
    for (const booking of db.bookings) {
      if (['pending', 'approved'].includes(booking.status) && Date.parse(booking.holdExpiresAt) <= Date.now()) booking.status = 'expired';
    }
  };
  const openRooms = (propertyId) => db.rooms.filter((room) => room.propertyId === propertyId && room.operationalStatus === 'available');
  const catalogView = (item) => ({ id: item.id, name: item.name, image: item.image, ...item.location, fullAddress: item.fullAddress,
    facilities: item.facilities.map(({ name }) => name) });
  const publicRoom = (roomId) => db.properties.filter(({ listingStatus }) => listingStatus === 'published')
    .flatMap(({ id }) => openRooms(id)).find(({ id }) => id === String(roomId)) ?? fail(404, 'ROOM_NOT_FOUND', 'Kamar tidak ditemukan.');
  // Sama dengan backend: tanggal akhir tidak ikut dihitung, hold yang masih berlaku dan kontrak berjalan memblokir kamar.
  const isBlocked = (roomId, from, to) => {
    expire();
    return db.bookings.some((item) => item.roomId === String(roomId) && ['pending', 'approved'].includes(item.status) &&
        item.requestedStartDate < to && item.requestedEndDate > from) ||
      db.contracts.some((item) => item.roomId === String(roomId) && ['draft', 'scheduled', 'active'].includes(item.status) &&
        item.startDate < to && item.endDate > from);
  };
  const bookingView = (booking) => {
    const room = db.rooms.find(({ id }) => id === booking.roomId);
    const owner = db.properties.find(({ id }) => id === room.propertyId);
    const { tenantId, roomId, ...rest } = booking;
    return { ...rest, room: { id: room.id, roomNumber: room.roomNumber, monthlyRent: room.monthlyRent },
      property: { id: owner.id, name: owner.name }, tenant: tenants[tenantId] };
  };
  const bookingFor = (token, bookingId) => {
    expire();
    const booking = db.bookings.find(({ id }) => id === String(bookingId)) ?? fail(404, 'BOOKING_NOT_FOUND', 'Booking tidak ditemukan.');
    roomOf(token, booking.roomId);
    return booking;
  };
  const contractView = (contract) => {
    const room = db.rooms.find(({ id }) => id === contract.roomId);
    const owner = db.properties.find(({ id }) => id === room.propertyId);
    const { roomId, tenantId, ...rest } = contract;
    const { phone, ...tenant } = tenants[tenantId];
    return { ...rest, room: { id: room.id, roomNumber: room.roomNumber }, property: { id: owner.id, name: owner.name }, tenant };
  };
  const complaintView = (complaint, withUpdates = false) => {
    const room = db.rooms.find(({ id }) => id === complaint.roomId);
    const owner = db.properties.find(({ id }) => id === room.propertyId);
    const { roomId, tenantId, updates, ...rest } = complaint;
    return { ...rest, room: { id: room.id, roomNumber: room.roomNumber }, property: { id: owner.id, name: owner.name },
      tenant: { id: tenantId, name: tenants[tenantId].name }, ...(withUpdates ? { updates: clone(updates) } : {}) };
  };
  const inPropertyRooms = (propertyId) => new Set(db.rooms.filter((room) => room.propertyId === String(propertyId)).map(({ id }) => id));
  const byNewest = (field) => (a, b) => b[field].localeCompare(a[field]);
  const delay = () => new Promise((resolve) => setTimeout(resolve, 120)).then(load);

  const methods = {
    async reset() { db = seed(); },
    async demoLogin(role) {
      const account = db.users.find(({ id }) => id === demoAccounts[role].id);
      if (account.accountStatus !== 'active') fail(403, 'ACCOUNT_NOT_ACTIVE', 'Akun demo ini sedang tidak aktif. Aktifkan lagi lewat admin platform atau tekan Reset data contoh.');
      if (account.role !== role) fail(403, 'FORBIDDEN', 'Role akun demo ini sudah diubah. Kembalikan lewat admin platform atau tekan Reset data contoh.');
      return {
        accessToken: 'demo:' + role, user: clone(demoAccounts[role]),
        ...(role === 'property_admin' && { managedProperties: userView(account).managedProperties })
      };
    },
    async getRoomTypes() { return clone(roomTypes); },
    async getOwnerProperties(token) {
      const account = user(token);
      if (account.role !== 'owner') fail(403, 'FORBIDDEN', 'Hanya owner.');
      return page(db.properties.filter((item) => item.ownerUserId === account.id).map(propertyView), 1, 100);
    },
    async getFacilities() { return Object.keys(facilityNames).map((id) => { const { notes, ...item } = facility(id); return item; }); },
    async getRegions() { return clone(regions); },
    async getStaffProperty(token, role, propertyId) {
      await delay();
      const item = property(token, propertyId);
      if (role !== 'owner' && item.listingStatus !== 'published') fail(404, 'PROPERTY_NOT_FOUND', 'Properti tidak ditemukan.');
      return propertyView(item);
    },
    async createProperty(token, { province, city, district, ...body }) {
      const account = user(token);
      if (account.role !== 'owner') fail(403, 'FORBIDDEN', 'Hanya owner.');
      const item = { description: null, postalCode: null, latitude: null, longitude: null, ...body, id: nextId(), listingStatus: 'draft',
        ownerUserId: account.id, adminUserId: null, facilities: [], location: { district, city, province } };
      db.properties.push(item);
      return propertyView(item);
    },
    async updateProperty(token, propertyId, { province, city, district, ...body }) {
      const item = property(token, propertyId);
      if (item.listingStatus === 'archived' && body.listingStatus && body.listingStatus !== 'archived') {
        fail(409, 'INVALID_STATUS_TRANSITION', 'Properti yang sudah diarsipkan tidak dapat diaktifkan kembali.');
      }
      Object.assign(item, body, province ? { location: { district, city, province } } : {});
      return propertyView(item);
    },
    async setPropertyFacilities(token, propertyId, list) {
      const item = property(token, propertyId);
      item.facilities = list.map(({ facilityId, notes }) => facility(facilityId, notes));
      return clone(item.facilities);
    },
    async setRoomFacilities(token, roomId, list) {
      const room = roomOf(token, roomId);
      const kept = list.map(({ facilityId, notes = null }) => ({
        quantity: 1, conditionStatus: 'good', lastCheckedAt: null,
        ...db.inventory.find((item) => item.roomId === room.id && item.facilityId === facilityId), roomId: room.id, facilityId, notes
      }));
      db.inventory = [...db.inventory.filter((item) => item.roomId !== room.id), ...kept];
      return roomView(room).facilities;
    },

    // Katalog publik: properti tayang yang punya kamar berstatus tersedia, dari data yang sama dengan panel.
    async findProperties({ location = '', maxPrice = Infinity, facility: wanted = '', sort = 'newest' } = {}) {
      const words = location.toLocaleLowerCase('id-ID').split(/\s+/).filter(Boolean);
      const list = db.properties.filter((item) => item.listingStatus === 'published').flatMap((item) => {
        const summary = catalogView(item);
        const text = [item.name, summary.district, summary.city, summary.province].join(' ').toLocaleLowerCase('id-ID');
        const has = (entries, key) => entries.some((entry) => entry[key] === wanted);
        const rooms = openRooms(item.id).filter((room) => room.monthlyRent <= maxPrice &&
          (!wanted || has(item.facilities, 'id') || has(db.inventory.filter(({ roomId }) => roomId === room.id), 'facilityId')));
        if (!rooms.length || !words.every((word) => text.includes(word))) return [];
        return [{ ...summary, minPrice: Math.min(...rooms.map((room) => room.monthlyRent)), matchingRoomCount: rooms.length }];
      });
      return sort === 'newest' ? list : list.sort((a, b) => (a.minPrice - b.minPrice) * (sort === 'price_desc' ? -1 : 1));
    },
    async getProperty(propertyId) {
      const item = db.properties.find(({ id, listingStatus }) => id === String(propertyId) && listingStatus === 'published') ??
        fail(404, 'PROPERTY_NOT_FOUND', 'Properti tidak ditemukan.');
      return { ...catalogView(item), description: item.description, rooms: openRooms(item.id).map(roomView).map((room) => ({
        id: room.id, name: 'Kamar ' + room.roomNumber, price: room.monthlyRent, type: room.roomType.name, capacity: room.capacity,
        facilities: room.facilities.map(({ name }) => name), available: true
      })).sort((a, b) => a.price - b.price) };
    },
    async checkAvailability(roomId, from, to) {
      await delay();
      publicRoom(roomId);
      return { roomId: String(roomId), from, to, isAvailable: !isBlocked(roomId, from, to) };
    },
    async createBooking(token, { roomId, requestedStartDate, requestedEndDate }) {
      await delay();
      const account = user(token);
      if (account.role !== 'tenant') fail(403, 'FORBIDDEN', 'Hanya penyewa yang bisa mengajukan booking.');
      const room = publicRoom(roomId);
      if (requestedStartDate < today() || requestedEndDate <= requestedStartDate) fail(400, 'VALIDATION_ERROR', 'Periode sewa tidak valid.');
      if (isBlocked(room.id, requestedStartDate, requestedEndDate)) fail(409, 'BOOKING_DATE_CONFLICT', 'Kamar sudah dipesan pada tanggal tersebut.');
      const booking = { id: nextId(), roomId: room.id, tenantId: account.id, status: 'pending', requestedStartDate, requestedEndDate,
        requestedAt: iso(0), holdExpiresAt: iso(2), decisionAt: null, cancellationReason: null };
      db.bookings.push(booking);
      return clone(booking);
    },
    async getUsers(token, { q = '', role, accountStatus, page: number = 1, pageSize = 20 } = {}) {
      await delay();
      platformAdmin(token);
      const text = q.toLowerCase();
      return page(db.users.filter((item) => (!role || item.role === role) && (!accountStatus || item.accountStatus === accountStatus) &&
        (item.name + ' ' + item.email).toLowerCase().includes(text)).map(userView), number, pageSize);
    },
    async setUserRole(token, userId, role) {
      platformAdmin(token);
      const item = db.users.find(({ id }) => id === userId);
      if (item.role === 'owner' && db.properties.some((entry) => entry.ownerUserId === userId)) fail(409, 'ROLE_IN_USE', 'Pengguna masih memiliki properti. Pindahkan kepemilikannya lebih dulu.');
      if (item.role === 'property_admin' && db.properties.some((entry) => entry.adminUserId === userId)) fail(409, 'ROLE_IN_USE', 'Pengguna masih menjadi pengelola properti. Lepaskan dulu dari properti tersebut.');
      item.role = role;
      return userView(item);
    },
    async setUserStatus(token, userId, status) {
      platformAdmin(token);
      const item = db.users.find(({ id }) => id === userId);
      item.accountStatus = status;
      return userView(item);
    },
    async setPropertyAdmin(token, propertyId, adminUserId) {
      platformAdmin(token);
      const item = db.properties.find(({ id }) => id === propertyId) ?? fail(404, 'PROPERTY_NOT_FOUND', 'Properti tidak ditemukan.');
      item.adminUserId = adminUserId;
      return { id: item.id, name: item.name, ownerUserId: item.ownerUserId, adminUserId };
    },

    async getMyBookings(token, { status, page: number = 1 } = {}) {
      await delay();
      expire();
      const { id } = user(token);
      return page(db.bookings.filter((item) => item.tenantId === id && (!status || item.status === status))
        .toSorted(byNewest('requestedAt')).map(bookingView), number);
    },
    async getBooking(token, bookingId) {
      await delay();
      const booking = ownBooking(token, bookingId);
      const contract = db.contracts.find((item) => item.bookingId === booking.id);
      return clone({ ...bookingView(booking), decisionBy: null, contract: contract ?? null });
    },
    async cancelBooking(token, bookingId, reason) {
      const booking = ownBooking(token, bookingId);
      if (!['pending', 'approved'].includes(booking.status)) fail(409, 'INVALID_STATUS_TRANSITION', `Booking berstatus '${booking.status}' tidak dapat dibatalkan.`);
      Object.assign(booking, { status: 'cancelled', cancellationReason: reason || null });
      return bookingView(booking);
    },
    async getComplaintCategories() { return clone(complaintCategories); },
    async getMyComplaints(token, { status, page: number = 1 } = {}) {
      await delay();
      const { id } = user(token);
      return page(db.complaints.filter((item) => item.tenantId === id && (!status || item.status === status))
        .toSorted(byNewest('createdAt')).map((item) => complaintView(item)), number);
    },
    async createComplaint(token, { roomId, category, title, description }) {
      const { id: tenantId } = user(token);
      if (!db.contracts.some((item) => item.roomId === roomId && item.tenantId === tenantId && item.status === 'active')) {
        fail(403, 'FORBIDDEN', 'Keluhan hanya dapat dibuat untuk kamar yang sedang Anda sewa (kontrak aktif).');
      }
      const { code, label } = complaintCategories.find((item) => item.code === category);
      const complaint = { id: nextId(), roomId, tenantId, category: { code, label }, title, description, status: 'open', createdAt: iso(0), resolvedAt: null,
        updates: [{ id: nextId(), status: 'open', note: 'Keluhan dibuat', createdAt: iso(0), updatedBy: tenants[tenantId].name, attachments: [] }] };
      db.complaints.push(complaint);
      return complaintView(complaint, true);
    },

    async getPropertyRooms(token, propertyId, { status, page: number = 1, pageSize = 100 } = {}) {
      await delay();
      property(token, propertyId);
      const list = db.rooms.filter((room) => room.propertyId === String(propertyId) && (!status || room.operationalStatus === status));
      return page(list.toSorted((a, b) => a.roomNumber.localeCompare(b.roomNumber, 'id', { numeric: true })).map(roomView), number, pageSize);
    },
    async createRoom(token, propertyId, body) {
      property(token, propertyId);
      if (db.rooms.some((room) => room.propertyId === String(propertyId) && room.roomNumber.toLowerCase() === body.roomNumber.toLowerCase())) {
        fail(409, 'ROOM_NUMBER_TAKEN', 'Nomor kamar sudah dipakai di properti ini.');
      }
      const type = roomTypes.find(({ id }) => id === String(body.roomTypeId)) ?? fail(400, 'VALIDATION_ERROR', 'Tipe kamar tidak dikenal.');
      const room = { id: nextId(), propertyId: String(propertyId), roomNumber: body.roomNumber, floor: body.floor ?? null,
        capacity: body.capacity ?? 1, monthlyRent: body.monthlyRent, operationalStatus: body.operationalStatus ?? 'available',
        roomType: { id: type.id, name: type.name } };
      db.rooms.push(room);
      return roomView(room);
    },
    async updateRoom(token, roomId, body) {
      const room = roomOf(token, roomId);
      const { roomTypeId, reason, ...rest } = body;
      if (rest.roomNumber && db.rooms.some((item) => item !== room && item.propertyId === room.propertyId && item.roomNumber.toLowerCase() === rest.roomNumber.toLowerCase())) {
        fail(409, 'ROOM_NUMBER_TAKEN', 'Nomor kamar sudah dipakai di properti ini.');
      }
      Object.assign(room, rest);
      if (roomTypeId) room.roomType = { id: roomTypeId, name: roomTypes.find(({ id }) => id === roomTypeId).name };
      return roomView(room);
    },
    async getPropertyBookings(token, propertyId, { status, page: number = 1 } = {}) {
      await delay();
      property(token, propertyId);
      expire();
      const ids = inPropertyRooms(propertyId);
      return page(db.bookings.filter((item) => ids.has(item.roomId) && (!status || item.status === status))
        .toSorted(byNewest('requestedAt')).map(bookingView), number);
    },
    async approveBooking(token, bookingId) {
      const booking = bookingFor(token, bookingId);
      if (booking.status !== 'pending') fail(409, 'INVALID_STATUS_TRANSITION', `Booking berstatus '${booking.status}' tidak dapat disetujui.`);
      Object.assign(booking, { status: 'approved', decisionAt: iso(0), holdExpiresAt: iso(2) });
      return bookingView(booking);
    },
    async rejectBooking(token, bookingId, reason) {
      const booking = bookingFor(token, bookingId);
      if (booking.status !== 'pending') fail(409, 'INVALID_STATUS_TRANSITION', `Booking berstatus '${booking.status}' tidak dapat ditolak.`);
      Object.assign(booking, { status: 'rejected', decisionAt: iso(0), cancellationReason: reason || null });
      return bookingView(booking);
    },
    async createContract(token, bookingId, depositAmount) {
      const booking = bookingFor(token, bookingId);
      if (db.contracts.some((item) => item.bookingId === booking.id)) fail(409, 'CONTRACT_ALREADY_EXISTS', 'Booking ini sudah punya kontrak.');
      if (booking.status !== 'approved') fail(409, 'BOOKING_NOT_APPROVED', 'Kontrak hanya bisa dibuat dari booking yang disetujui dan hold-nya masih berlaku.');
      const room = db.rooms.find(({ id }) => id === booking.roomId);
      const contract = { id: nextId(), bookingId: booking.id, roomId: room.id, tenantId: booking.tenantId, status: 'draft',
        startDate: booking.requestedStartDate, endDate: booking.requestedEndDate, monthlyRent: room.monthlyRent,
        depositAmount: depositAmount ?? 0, signedAt: null, createdAt: iso(0) };
      db.contracts.push(contract);
      booking.status = 'confirmed';
      return contractView(contract);
    },
    async getPropertyContracts(token, propertyId, { status, page: number = 1 } = {}) {
      await delay();
      property(token, propertyId);
      const ids = inPropertyRooms(propertyId);
      return page(db.contracts.filter((item) => ids.has(item.roomId) && (!status || item.status === status))
        .toSorted(byNewest('createdAt')).map(contractView), number);
    },
    async setContractStatus(token, contractId, status) {
      const contract = db.contracts.find(({ id }) => id === String(contractId)) ?? fail(404, 'CONTRACT_NOT_FOUND', 'Kontrak tidak ditemukan.');
      roomOf(token, contract.roomId);
      if (!(CONTRACT_TRANSITIONS[contract.status] ?? []).includes(status)) {
        fail(409, 'INVALID_STATUS_TRANSITION', `Kontrak berstatus '${contract.status}' tidak dapat diubah menjadi '${status}'.`);
      }
      if (status === 'active' && contract.startDate > today()) fail(409, 'CONTRACT_NOT_STARTED', 'Kontrak belum bisa diaktifkan sebelum tanggal mulai.');
      contract.status = status;
      if (status === 'scheduled') contract.signedAt = iso(0);
      return contractView(contract);
    },
    async getInventory(token, propertyId, { conditionStatus, roomId, page: number = 1 } = {}) {
      await delay();
      property(token, propertyId);
      const ids = inPropertyRooms(propertyId);
      const list = db.inventory.filter((item) => ids.has(item.roomId) && (!conditionStatus || item.conditionStatus === conditionStatus) &&
        (!roomId || item.roomId === String(roomId))).map((item) => {
        const room = db.rooms.find(({ id }) => id === item.roomId);
        const [name, category] = facilityNames[item.facilityId];
        return { room: { id: room.id, roomNumber: room.roomNumber }, item: { id: item.facilityId, name, category },
          quantity: item.quantity, conditionStatus: item.conditionStatus, notes: item.notes, lastCheckedAt: item.lastCheckedAt };
      });
      return page(list, number);
    },
    async updateInventory(token, roomId, facilityId, body) {
      roomOf(token, roomId);
      const item = db.inventory.find((entry) => entry.roomId === String(roomId) && entry.facilityId === String(facilityId)) ??
        fail(404, 'INVENTORY_NOT_FOUND', 'Barang tidak tercatat di kamar ini.');
      Object.assign(item, body, { lastCheckedAt: iso(0) });
      return clone(item);
    },
    async getPropertyComplaints(token, propertyId, { status, page: number = 1 } = {}) {
      await delay();
      property(token, propertyId);
      const ids = inPropertyRooms(propertyId);
      return page(db.complaints.filter((item) => ids.has(item.roomId) && (!status || item.status === status))
        .toSorted(byNewest('createdAt')).map((item) => complaintView(item)), number);
    },
    async getComplaint(token, complaintId) {
      await delay();
      const complaint = db.complaints.find(({ id }) => id === String(complaintId)) ?? fail(404, 'COMPLAINT_NOT_FOUND', 'Keluhan tidak ditemukan.');
      const account = user(token);
      if (account.role !== 'tenant') roomOf(token, complaint.roomId);
      else if (complaint.tenantId !== account.id) fail(404, 'COMPLAINT_NOT_FOUND', 'Keluhan tidak ditemukan.');
      return complaintView(complaint, true);
    },
    async addComplaintUpdate(token, complaintId, { status, note }) {
      const complaint = db.complaints.find(({ id }) => id === String(complaintId)) ?? fail(404, 'COMPLAINT_NOT_FOUND', 'Keluhan tidak ditemukan.');
      roomOf(token, complaint.roomId);
      const terminal = ['closed', 'rejected'].includes(complaint.status);
      if (terminal || (status !== complaint.status && !(COMPLAINT_TRANSITIONS[complaint.status] ?? []).includes(status))) {
        fail(409, 'INVALID_STATUS_TRANSITION', `Keluhan berstatus '${complaint.status}' tidak dapat diubah menjadi '${status}'.`);
      }
      complaint.status = status;
      complaint.resolvedAt = status === 'resolved' ? iso(0) : status === 'in_progress' ? null : complaint.resolvedAt;
      complaint.updates.push({ id: nextId(), status, note: note || null, createdAt: iso(0), updatedBy: user(token).name, attachments: [] });
      return complaintView(complaint, true);
    }
  };
  return Object.fromEntries(Object.entries(methods).map(([name, method]) => [name, async (...args) => {
    load();
    const result = await method(...args);
    save();
    return result;
  }]));
}

// Satu salinan data untuk semua halaman, supaya booking dan keluhan penyewa terlihat di panel operasional dan sebaliknya.
export const demoApi = createDemoApi();
