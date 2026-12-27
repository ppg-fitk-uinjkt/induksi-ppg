/**
 * Helper keamanan sisi klien untuk token Web Of Services (WOS).
 * Token utuh tidak disimpan di state/localStorage — hanya hash SHA-256 & versi termasking.
 */
export async function hashSha256(text = '') {
  if (!text) return '';
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(text);
    const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministik ringan untuk konteks non-HTTPS lokal
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return `fallback-${Math.abs(hash).toString(16).padStart(8, '0')}`;
}

export function maskToken(token = '') {
  const clean = token.trim();
  if (!clean) return '';
  if (clean.length <= 12) return `${clean.slice(0, 4)}••••`;
  return `${clean.slice(0, 8)}••••••••${clean.slice(-4)}`;
}

export function generateSampleWosToken() {
  const hex = (len) =>
    Array.from({ length: len }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `WOS-${hex(16)}-${hex(16)}`;
}

export function maskNik(nik = '') {
  const str = String(nik || '');
  if (str.length <= 6) return str;
  return `${str.slice(0, 4)}••••••••${str.slice(-4)}`;
}
