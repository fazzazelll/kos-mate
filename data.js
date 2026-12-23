const properties = [
  {
    id: 'rumah-meranti', name: 'Rumah Meranti', district: 'Lowokwaru', city: 'Malang', province: 'Jawa Timur',
    image: 'meranti', facilities: ['Wi-Fi', 'AC', 'Kamar mandi dalam'],
    description: 'Kos di lingkungan permukiman Lowokwaru. Setiap kamar memiliki meja belajar dan akses ke dapur bersama.',
    rooms: [
      { id: 'm101', name: 'Kamar 101', price: 1250000, area: 12, available: true },
      { id: 'm102', name: 'Kamar 102', price: 1450000, area: 15, available: true }
    ]
  },
  {
    id: 'nara-house', name: 'Nara House', district: 'Sukun', city: 'Malang', province: 'Jawa Timur',
    image: 'nara', facilities: ['Wi-Fi', 'Parkir motor', 'Kamar mandi dalam'],
    description: 'Kos di Sukun dengan parkir motor dan area jemur bersama. Kamar dilengkapi kasur, lemari, dan meja.',
    rooms: [
      { id: 'n202', name: 'Kamar 202', price: 950000, area: 10, available: true },
      { id: 'n203', name: 'Kamar 203', price: 1100000, area: 12, available: false }
    ]
  },
  {
    id: 'ruang-teduh', name: 'Ruang Teduh', district: 'Dau', city: 'Kabupaten Malang', province: 'Jawa Timur',
    image: 'ruang-teduh', facilities: ['Wi-Fi', 'AC', 'Parkir motor'],
    description: 'Pilihan kos di Dau dengan dapur bersama dan parkir motor. Cocok untuk aktivitas sehari-hari di sekitar Dau.',
    rooms: [{ id: 't105', name: 'Kamar 105', price: 1600000, area: 16, available: true }]
  }
];

export const facilities = [...new Set(properties.flatMap((property) => property.facilities))];

export function getProperty(id) {
  return properties.find((property) => property.id === id);
}

export function availableRooms(property, maxPrice = Infinity) {
  return property.rooms.filter((room) => room.available && room.price <= maxPrice);
}

export function findProperties({ location, maxPrice, facility, sort }) {
  const words = location.toLocaleLowerCase('id-ID').trim().split(/\s+/);
  const list = properties.filter((property) => {
    const searchable = [property.name, property.district, property.city, property.province].join(' ').toLocaleLowerCase('id-ID');
    return words.every((word) => searchable.includes(word)) &&
      (!facility || property.facilities.includes(facility)) &&
      availableRooms(property, maxPrice).length > 0;
  });
  if (sort === 'newest') return list;
  const lowest = (property) => Math.min(...availableRooms(property, maxPrice).map((room) => room.price));
  return list.sort((a, b) => (lowest(a) - lowest(b)) * (sort === 'price_desc' ? -1 : 1));
}

export function simulateBooking(propertyId, roomId, start, months) {
  const property = getProperty(propertyId);
  const room = property && availableRooms(property).find((item) => item.id === roomId);
  const date = new Date(start + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!room || !Number.isInteger(months) || months < 1 || months > 12 || !Number.isFinite(date.valueOf()) || date < today) {
    return null;
  }
  return { room, property, start: date, months, total: room.price * months };
}
