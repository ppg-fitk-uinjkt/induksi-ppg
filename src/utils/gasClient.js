/**
 * Klien API Google Apps Script Web App.
 * Menggunakan Content-Type text/plain;charset=utf-8 untuk menghindari CORS preflight OPTIONS.
 */
export function getGasUrl() {
  return (import.meta.env.VITE_GAS_WEBAPP_URL || '').trim();
}

export async function callGasApi(action, payload = {}) {
  const url = getGasUrl();
  if (!url) {
    throw new Error('VITE_GAS_WEBAPP_URL belum dikonfigurasi.');
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({ action, payload }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} dari Google Apps Script`);
  }
  return res.json();
}
