export class ApiError extends Error {
  constructor(status, code, message = '', details = []) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.serverMessage = message;
    this.details = details;
  }
}

export function createApi(baseUrl, fetcher = fetch) {
  const base = baseUrl.replace(/\/+$/, '');

  async function request(path, { method, signal, token, body, key } = {}) {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;
    const response = await fetcher(base + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: signal ?? AbortSignal.timeout(12000),
      cache: 'no-store',
      redirect: 'error'
    });
    if (response.status === 204) return { data: null };
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== 'object' || !('data' in payload)) {
      throw new ApiError(response.status, payload?.error?.code ?? 'INVALID_API_RESPONSE', payload?.error?.message ?? '', payload?.error?.details);
    }
    return payload;
  }

  const listQuery = (params) => {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') query.set(name, String(value));
    }
    return query.size ? '?' + query : '';
  };
  const id = (value) => encodeURIComponent(value);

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
    async findProperties({ location, maxPrice, facility, sort }, signal) {
      const query = new URLSearchParams({ pageSize: '100', sort });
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
    async register(body) {
      return (await request('/auth/register', { body })).data;
    },
    getMyBookings(token, { status, page = 1 } = {}, signal) {
      return request('/me/bookings' + listQuery({ status, page, pageSize: 20 }), { token, signal });
    },
    async getBooking(token, bookingId, signal) {
      return (await request(`/bookings/${id(bookingId)}`, { token, signal })).data;
    },
    async cancelBooking(token, bookingId, reason) {
      return (await request(`/bookings/${id(bookingId)}/cancel`, { token, body: reason ? { reason } : {} })).data;
    },
    async getComplaintCategories(signal) {
      return (await get('/reference/complaint-categories', signal)).data;
    },
    getMyComplaints(token, { status, page = 1 } = {}, signal) {
      return request('/me/complaints' + listQuery({ status, page, pageSize: 20 }), { token, signal });
    },
    async createComplaint(token, body) {
      return (await request('/complaints', { token, body })).data;
    },

    // Panel operasional (owner / property_admin). Daftar mengembalikan { data, meta }.
    async getRoomTypes(signal) {
      return (await get('/reference/room-types', signal)).data;
    },
    getOwnerProperties(token, signal) {
      return request('/owner/properties?pageSize=100', { token, signal });
    },
    async getRegions(signal) {
      return (await get('/reference/regions', signal)).data;
    },
    // Data lengkap satu properti. Pengelola hanya bisa membaca properti yang sedang tayang (404 untuk lainnya),
    // karena backend tidak punya endpoint detail properti untuk property_admin.
    async getStaffProperty(token, role, propertyId, signal) {
      if (role !== 'owner') return (await get('/properties/' + id(propertyId), signal)).data;
      const { data } = await request('/owner/properties?pageSize=100', { token, signal });
      const property = data.find((item) => item.id === propertyId);
      if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND');
      return property;
    },
    async createProperty(token, body) {
      return (await request('/owner/properties', { token, body })).data;
    },
    async updateProperty(token, propertyId, body) {
      return (await request(`/properties/${id(propertyId)}`, { method: 'PATCH', token, body })).data;
    },
    async setPropertyFacilities(token, propertyId, facilities) {
      return (await request(`/properties/${id(propertyId)}/facilities`, { method: 'PUT', token, body: { facilities } })).data;
    },
    async setRoomFacilities(token, roomId, facilities) {
      return (await request(`/rooms/${id(roomId)}/facilities`, { method: 'PUT', token, body: { facilities } })).data;
    },
    getPropertyRooms(token, propertyId, { status, page = 1, pageSize = 100 } = {}, signal) {
      return request(`/properties/${id(propertyId)}/rooms` + listQuery({ operationalStatus: status, page, pageSize }), { token, signal });
    },
    async createRoom(token, propertyId, body) {
      return (await request(`/properties/${id(propertyId)}/rooms`, { token, body })).data;
    },
    async updateRoom(token, roomId, body) {
      return (await request(`/rooms/${id(roomId)}`, { method: 'PATCH', token, body })).data;
    },
    getPropertyBookings(token, propertyId, { status, page = 1 } = {}, signal) {
      return request(`/properties/${id(propertyId)}/bookings` + listQuery({ status, page, pageSize: 20 }), { token, signal });
    },
    async approveBooking(token, bookingId) {
      return (await request(`/bookings/${id(bookingId)}/approve`, { method: 'POST', token, body: {} })).data;
    },
    async rejectBooking(token, bookingId, reason) {
      return (await request(`/bookings/${id(bookingId)}/reject`, { token, body: reason ? { reason } : {} })).data;
    },
    async createContract(token, bookingId, depositAmount) {
      return (await request(`/bookings/${id(bookingId)}/contracts`, { token, body: { depositAmount } })).data;
    },
    getPropertyContracts(token, propertyId, { status, page = 1 } = {}, signal) {
      return request(`/properties/${id(propertyId)}/contracts` + listQuery({ status, page, pageSize: 20 }), { token, signal });
    },
    async setContractStatus(token, contractId, status) {
      return (await request(`/contracts/${id(contractId)}/status`, { method: 'PATCH', token, body: { status } })).data;
    },
    getInventory(token, propertyId, { conditionStatus, roomId, page = 1 } = {}, signal) {
      return request(`/properties/${id(propertyId)}/inventory` + listQuery({ conditionStatus, roomId, page, pageSize: 20 }), { token, signal });
    },
    async updateInventory(token, roomId, facilityId, body) {
      return (await request(`/rooms/${id(roomId)}/inventory/${id(facilityId)}`, { method: 'PATCH', token, body })).data;
    },
    getPropertyComplaints(token, propertyId, { status, page = 1 } = {}, signal) {
      return request(`/properties/${id(propertyId)}/complaints` + listQuery({ status, page, pageSize: 20 }), { token, signal });
    },
    async getComplaint(token, complaintId, signal) {
      return (await request(`/complaints/${id(complaintId)}`, { token, signal })).data;
    },
    async addComplaintUpdate(token, complaintId, body) {
      return (await request(`/complaints/${id(complaintId)}/updates`, { token, body })).data;
    },

    // platform_admin
    getUsers(token, { q, role, accountStatus, page = 1, pageSize = 20 } = {}, signal) {
      return request('/admin/users' + listQuery({ q, role, accountStatus, page, pageSize }), { token, signal });
    },
    async setUserRole(token, userId, role) {
      return (await request(`/admin/users/${id(userId)}/role`, { method: 'PUT', token, body: { role } })).data;
    },
    async setUserStatus(token, userId, status) {
      return (await request(`/admin/users/${id(userId)}/status`, { method: 'PATCH', token, body: { status } })).data;
    },
    async setPropertyAdmin(token, propertyId, adminUserId) {
      return (await request(`/admin/properties/${id(propertyId)}/admin`, { method: 'PUT', token, body: { adminUserId } })).data;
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
