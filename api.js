export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function createApi(baseUrl, fetcher = fetch) {
  const base = baseUrl.replace(/\/+$/, '');

  async function request(path, { signal, token, body, key } = {}) {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;
    const response = await fetcher(base + path, {
      method: body ? 'POST' : 'GET',
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: signal ?? AbortSignal.timeout(12000),
      cache: 'no-store',
      redirect: 'error'
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== 'object' || !('data' in payload)) {
      throw new ApiError(response.status, payload?.error?.code ?? 'INVALID_API_RESPONSE');
    }
    return payload;
  }

  const get = (path, signal) => request(path, { signal });

  function propertySummary(property) {
    return {
      id: String(property.id),
      name: property.name,
      district: property.location.district,
      city: property.location.city,
      province: property.location.province,
      fullAddress: property.fullAddress,
      facilities: property.facilities.map((item) => item.name)
    };
  }

  return {
    async getFacilities(signal) {
      return (await get('/reference/facilities', signal)).data;
    },
    async findProperties({ location, maxPrice, facility }, signal) {
      const query = new URLSearchParams({ pageSize: '100' });
      if (Number.isFinite(maxPrice)) query.set('maxBudget', String(maxPrice));
      if (facility) query.set('facilityIds', facility);
      const words = location.toLocaleLowerCase('id-ID').split(/\s+/).filter(Boolean);
      const results = [];

      // API belum menyediakan pencarian teks nama. Pertahankan pencarian V2
      // dengan menyaring nama/lokasi setelah filter harga dan fasilitas di API.
      let totalPages = 1;
      for (let page = 1; page <= totalPages; page += 1) {
        query.set('page', String(page));
        const { data, meta } = await get('/properties?' + query, signal);
        totalPages = meta.totalPages;
        for (const item of data) {
          const property = propertySummary(item);
          const searchable = [property.name, property.district, property.city, property.province]
            .join(' ').toLocaleLowerCase('id-ID');
          if (words.every((word) => searchable.includes(word))) {
            results.push({
              ...property,
              minPrice: item.minMonthlyRent,
              matchingRoomCount: item.matchingRoomCount
            });
          }
        }
      }
      return results;
    },
    async getProperty(id, signal) {
      const { data } = await get('/properties/' + encodeURIComponent(id), signal);
      return {
        ...propertySummary(data),
        description: data.description,
        rooms: data.rooms.map((room) => ({
          id: String(room.id),
          name: 'Kamar ' + room.roomNumber,
          price: room.monthlyRent,
          type: room.roomType.name,
          capacity: room.capacity,
          facilities: room.facilities.map((item) => item.name),
          available: true
        }))
      };
    },
    async checkAvailability(roomId, from, to, signal) {
      const query = new URLSearchParams({ from, to });
      return (await get('/rooms/' + encodeURIComponent(roomId) + '/availability?' + query, signal)).data;
    },
    async login(email, password) {
      return (await request('/auth/login', { body: { email, password } })).data;
    },
    async createBooking(token, body, key) {
      return (await request('/bookings', { token, body, key })).data;
    },
    getMyBookings(token, page, signal) {
      return request('/me/bookings?' + new URLSearchParams({ page, pageSize: 20 }), { token, signal });
    }
  };
}

// Jaga hari yang sama bila memungkinkan, atau gunakan hari terakhir di bulan tujuan.
export function addRentalMonths(start, months) {
  const [year, month, day] = start.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}
