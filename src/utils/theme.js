export const THEME_PRESETS = [
  { name: 'Violet Modern', hex: '#7C3AED', desc: 'Default sesuai referensi' },
  { name: 'Emerald UIN', hex: '#047857', desc: 'Nuansa hijau akademik' },
  { name: 'Royal Blue', hex: '#2563EB', desc: 'Biru institusi modern' },
  { name: 'Teal Clean', hex: '#0D9488', desc: 'Segar & profesional' },
  { name: 'Rose Accent', hex: '#E11D48', desc: 'Kontras & energik' },
  { name: 'Indigo Deep', hex: '#4F46E5', desc: 'Tegas & elegan' },
];

function hexToRgb(hex) {
  const clean = String(hex || '#7C3AED').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 124, g: 58, b: 237 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function mixRgb(a, b, ratio) {
  const r = Math.round(a.r + (b.r - a.r) * ratio);
  const g = Math.round(a.g + (b.g - a.g) * ratio);
  const bl = Math.round(a.b + (b.b - a.b) * ratio);
  return `${r} ${g} ${bl}`;
}

export function applyThemeColor(hex = '#7C3AED') {
  if (typeof document === 'undefined') return;
  const base = hexToRgb(hex);
  const white = { r: 255, g: 255, b: 255 };
  const dark = { r: 15, g: 12, b: 36 };
  const root = document.documentElement;

  root.style.setProperty('--brand-50', mixRgb(base, white, 0.93));
  root.style.setProperty('--brand-100', mixRgb(base, white, 0.85));
  root.style.setProperty('--brand-200', mixRgb(base, white, 0.72));
  root.style.setProperty('--brand-300', mixRgb(base, white, 0.52));
  root.style.setProperty('--brand-400', mixRgb(base, white, 0.28));
  root.style.setProperty('--brand-500', mixRgb(base, white, 0.12));
  root.style.setProperty('--brand-600', `${base.r} ${base.g} ${base.b}`);
  root.style.setProperty('--brand-700', mixRgb(base, dark, 0.16));
  root.style.setProperty('--brand-800', mixRgb(base, dark, 0.30));
  root.style.setProperty('--brand-900', mixRgb(base, dark, 0.44));
  // Soft tinted canvas matching the reference layout
  root.style.setProperty('--canvas-bg', mixRgb(base, { r: 245, g: 246, b: 250 }, 0.92));
}

export function applyFaviconAndTitle({ appName, faviconUrl, primaryColor }) {
  if (typeof document === 'undefined') return;
  document.title = appName || 'Web Induksi PPG';

  let link = document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }

  if (faviconUrl && faviconUrl.trim()) {
    link.href = faviconUrl.trim();
  } else {
    const color = encodeURIComponent(primaryColor || '#7C3AED');
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='${color}'/><path d='M18 22h28v6H24v6h18v6H24v6h22v6H18z' fill='white'/></svg>`;
    link.href = `data:image/svg+xml,${svg}`;
  }
}
