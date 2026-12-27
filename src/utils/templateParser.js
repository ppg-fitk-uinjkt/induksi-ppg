import { parseWibDate } from './geo.js';

/**
 * Ekstraksi & klasifikasi tag placeholder {{variabel}} dari teks/file template Berita Acara.
 * Mendukung tag resmi berspasi/koma seperti {{Nomor Surat}}, {{Hari, Tanggal}}, {{Data Presensi}}, dll.
 */
export const AUTOFILL_VARIABLE_META = {
  'Nomor Surat': 'Nomor surat otomatis mengikuti format Admin & urutan {{Nomor}}',
  Hari: 'Nama hari dari Jadwal Pelaksanaan yang diset Admin',
  Tanggal: 'Tanggal (angka) dari Jadwal Pelaksanaan',
  Bulan: 'Nama bulan dari Jadwal Pelaksanaan',
  Tahun: 'Tahun dari Jadwal Pelaksanaan',
  'Bidang Studi': 'Diambil otomatis dari bidang studi peserta pada plotting',
  'Hari, Tanggal': 'Tanggal lengkap (DD MMMM YYYY) dari Jadwal Pelaksanaan',
  Fasilitator: 'Nama Fasilitator dari data plotting',
  'Link Folder Tugas': 'Link folder tugas yang otomatis terbuat saat sesi diaktifkan',
  'Link Rekaman': 'Link folder rekaman yang otomatis terbuat saat sesi diaktifkan',
  'Catatan Khusus': 'Diisi manual di Berita Acara oleh Fasilitator',
  'Rekomendasi Tindak Lanjut': 'Diisi manual di Berita Acara oleh Fasilitator',
  'Data Presensi': 'Tabel otomatis (No | Nomor Akun | NIM | Nama Lengkap | Keterangan)',
  'Data Tugas': 'Tabel otomatis (No | Nomor Akun | NIM | Nama Lengkap | Bidang Studi | Status | Nilai Akhir)',
  'Rekapitulasi Nilai': 'Lembar rekapitulasi nilai per tugas & Hasil Akhir rata-rata',
  'Nama Fasilitator': 'Nama lengkap Fasilitator dari sistem',
  'NIP Fasilitator': 'Diisi manual di Berita Acara oleh Fasilitator',
  'QR Code': 'QR Code otomatis menuju Laman Keabsahan Dokumen',
};

const AUTOFILL_LOWER_MAP = new Map(
  Object.entries(AUTOFILL_VARIABLE_META).map(([k, v]) => [k.toLowerCase(), { key: k, desc: v }])
);

export function extractPlaceholders(rawText = '') {
  if (!rawText) return [];
  const regex = /\{\{\s*([^}]+?)\s*\}\}/g;
  const seen = new Set();
  const list = [];
  let match = regex.exec(rawText);
  while (match !== null) {
    const key = match[1].trim();
    const norm = key.toLowerCase();
    if (key && !seen.has(norm)) {
      seen.add(norm);
      const found = AUTOFILL_LOWER_MAP.get(norm);
      list.push({
        key,
        tag: `{{${key}}}`,
        isAutoFill: Boolean(found),
        description: found?.desc || 'Variabel kustom (input manual di form BA)',
      });
    }
    match = regex.exec(rawText);
  }
  return list;
}

export function extractGoogleDocId(url = '') {
  if (!url) return '';
  const match = String(url).match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  const driveMatch = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return driveMatch ? driveMatch[1] : '';
}

/**
 * Mengekstrak teks mentah dari file .docx (ZIP berisi word/document.xml) di browser
 * menggunakan DecompressionStream bawaan browser tanpa library tambahan.
 */
export async function extractTextFromDocx(file) {
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const dec = new TextDecoder('utf-8');
  let offset = 0;

  while (offset + 30 < bytes.length) {
    // Local file header signature 0x04034b50
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const fileName = dec.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;

    if (fileName === 'word/document.xml') {
      const slice = bytes.subarray(dataStart, dataEnd);
      let xmlText = '';
      if (method === 0) {
        xmlText = dec.decode(slice);
      } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([slice]).stream().pipeThrough(ds);
        xmlText = await new Response(stream).text();
      }
      if (xmlText) {
        // Pisahkan paragraf dengan newline dan buang tag XML
        return xmlText
          .replace(/<\/w:p>/g, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .trim();
      }
    }
    if (compSize === 0 && method === 8) break;
    offset = dataEnd;
  }
  return '';
}

export function keyToLabel(key = '') {
  return key
    .replace(/[_.-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Menghasilkan komponen tanggal resmi dalam WIB berdasarkan tanggal real-time
 * saat Fasilitator/Ketua Kelas menerbitkan Berita Acara (karena induksi berjalan 2 hari).
 */
export function getInduksiScheduleParts(dateInput) {
  const d = parseWibDate(dateInput);
  if (!d) {
    return {
      hari: '-',
      tanggal: '-',
      bulan: '-',
      tahun: '-',
      hariTanggal: '-',
    };
  }
  const hari = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long' });
  const tanggal = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit' });
  const bulan = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', month: 'long' });
  const tahun = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', year: 'numeric' });
  return {
    hari,
    tanggal,
    bulan,
    tahun,
    hariTanggal: `${hari}, ${tanggal} ${bulan} ${tahun}`,
  };
}

export function formatNomorSurat(formatTemplate = '{{Nomor}}/BA/PPG-FITK/2026', seqNum = 1) {
  const padded = String(seqNum).padStart(3, '0');
  const tpl = String(formatTemplate || '{{Nomor}}/BA/PPG-FITK/2026');
  if (/\{\{\s*nomor\s*\}\}/i.test(tpl)) {
    return tpl.replace(/\{\{\s*nomor\s*\}\}/gi, padded);
  }
  return `${padded}/${tpl}`;
}

export function renderTemplateString(templateText = '', valueMap = {}) {
  const lowerMap = new Map(
    Object.entries(valueMap || {}).map(([k, v]) => [k.trim().toLowerCase(), v])
  );
  return String(templateText || '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, rawKey) => {
    const val = lowerMap.get(rawKey.trim().toLowerCase());
    return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '-';
  });
}

export function getEffectiveBAConfig(data, induksiId) {
  const master = data?.baTemplate || {};
  const perSession = induksiId ? data?.baTemplatesByInduksi?.[induksiId] : null;
  const induksi = induksiId ? data?.induksiList?.find((i) => i.id === induksiId) : null;

  const isCustomTemplate = Boolean(perSession && perSession.followMaster !== true);
  const template = isCustomTemplate ? { ...master, ...perSession } : master;

  const globalScheme = data?.siteSettings?.baReporterScheme || 'facilitator';
  const sessionScheme =
    perSession?.baReporterScheme && perSession.baReporterScheme !== 'inherit'
      ? perSession.baReporterScheme
      : induksi?.baReporterScheme && induksi.baReporterScheme !== 'inherit'
      ? induksi.baReporterScheme
      : globalScheme;

  return {
    template,
    isCustomTemplate,
    reporterScheme: sessionScheme,
  };
}
