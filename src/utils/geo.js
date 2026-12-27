/**
 * Utilitas Zona Waktu WIB (Asia/Jakarta, UTC+07:00) & Geolokasi
 * Memastikan seluruh timestamp di web maupun database Google Sheets sinkron menggunakan WIB.
 */

export function nowWibIso() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (t) => parts.find((p) => p.type === t)?.value || '00';
  const h = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${h}:${get('minute')}:${get('second')}+07:00`;
}

export function parseWibDate(iso) {
  if (!iso) return null;
  const str = String(iso).trim();
  // Jika berasal dari datetime-local tanpa offset ("YYYY-MM-DDTHH:mm"), paksa +07:00 (WIB)
  const normalized =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(str) ? `${str}+07:00` : str;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getCountdownWib(dueAt) {
  const target = parseWibDate(dueAt);
  if (!target) return { expired: false, label: 'Tanpa batas waktu' };
  const diffMs = target.getTime() - Date.now();
  if (diffMs <= 0) return { expired: true, label: 'Waktu habis (Tutup Otomatis)' };

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return { expired: false, label: `${days}h ${hours}j ${mins}m lagi` };
  if (hours > 0) return { expired: false, label: `${hours}j ${mins}m ${secs}d lagi` };
  return { expired: false, label: `${mins}m ${secs}d lagi` };
}

/**
 * Menghitung jarak antara dua titik GPS menggunakan rumus Haversine (dalam meter)
 */
export function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDateTimeID(iso) {
  const d = parseWibDate(iso);
  if (!d) return iso || '-';
  const formatted = d.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${formatted} WIB`;
}

export function formatDateID(iso) {
  const d = parseWibDate(iso);
  if (!d) return iso || '-';
  return d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortDate(iso) {
  const d = parseWibDate(iso);
  if (!d) return iso || '-';
  return d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toDatetimeLocal(iso) {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(iso))) return String(iso);
  const d = parseWibDate(iso);
  if (!d) return '';
  const wib = new Date(d.getTime() + 7 * 3600000);
  return wib.toISOString().slice(0, 16);
}

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getInitials(name = '') {
  return name
    .replace(/^(Dr\.|Prof\.|H\.|Hj\.)\s*/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function slugify(text = '') {
  return text
    .toString()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
}
