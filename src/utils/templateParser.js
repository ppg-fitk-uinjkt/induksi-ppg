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
  'Tanda Tangan': 'Tanda Tangan digital otomatis dari Step Tanda Tangan',
  'Tanda Tangan Dosen': 'Tanda Tangan digital otomatis dari Step Tanda Tangan',
  TTD: 'Tanda Tangan digital otomatis dari Step Tanda Tangan',
  'TTD Dosen': 'Tanda Tangan digital otomatis dari Step Tanda Tangan',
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

function escapeHtml_(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseDocxParagraphXml_(pXml) {
  const jcMatch = pXml.match(/<w:jc\b[^>]*w:val="([^"]+)"/);
  const align = jcMatch ? jcMatch[1] : '';
  const alignCss =
    align === 'center'
      ? 'text-align:center;'
      : align === 'right'
      ? 'text-align:right;'
      : align === 'both'
      ? 'text-align:justify;'
      : '';

  const runs = pXml.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
  let innerHtml = '';
  let plain = '';

  runs.forEach((rXml) => {
    const tMatches = rXml.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) || [];
    const rText = tMatches
      .map((t) =>
        t
          .replace(/<w:t\b[^>]*>/, '')
          .replace(/<\/w:t>/, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
      )
      .join('');
    if (!rText) return;
    plain += rText;
    let htmlChunk = escapeHtml_(rText);
    if (/<w:b\b(?![^>]*w:val="0")/.test(rXml)) htmlChunk = `<strong>${htmlChunk}</strong>`;
    if (/<w:i\b(?![^>]*w:val="0")/.test(rXml)) htmlChunk = `<em>${htmlChunk}</em>`;
    if (/<w:u\b(?![^>]*w:val="none")/.test(rXml)) htmlChunk = `<u>${htmlChunk}</u>`;
    innerHtml += htmlChunk;
  });

  if (!innerHtml) return { html: '<p style="margin:4px 0;">&nbsp;</p>', plain: '' };
  return {
    html: `<p style="margin:4px 0;line-height:1.5;${alignCss}">${innerHtml}</p>`,
    plain,
  };
}

function docxXmlToHtmlAndText_(xmlText) {
  const bodyMatch = xmlText.match(/<w:body>([\s\S]*?)<\/w:body>/);
  const body = bodyMatch ? bodyMatch[1] : xmlText;
  const blocks = body.match(/<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g) || [];
  const htmlParts = [];
  const plainParts = [];

  blocks.forEach((blk) => {
    if (blk.startsWith('<w:tbl')) {
      const rows = blk.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
      const rowsHtml = rows
        .map((tr) => {
          const cells = tr.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
          const cellsHtml = cells
            .map((tc) => {
              const ps = tc.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
              const cellOut = ps.map(parseDocxParagraphXml_);
              plainParts.push(cellOut.map((x) => x.plain).join(' '));
              return `<td style="border:1px solid #cbd5e1;padding:6px 8px;vertical-align:top;">${cellOut
                .map((x) => x.html)
                .join('')}</td>`;
            })
            .join('');
          return `<tr>${cellsHtml}</tr>`;
        })
        .join('');
      htmlParts.push(
        `<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:12px;">${rowsHtml}</table>`
      );
    } else {
      const pOut = parseDocxParagraphXml_(blk);
      htmlParts.push(pOut.html);
      if (pOut.plain) plainParts.push(pOut.plain);
    }
  });

  return {
    html: `<div class="docx-preview" style="font-family:inherit;color:#0f172a;">${htmlParts.join(
      ''
    )}</div>`,
    text: plainParts.join('\n').trim(),
  };
}

/**
 * Mengekstrak teks mentah & HTML terformat dari file .docx (ZIP berisi word/document.xml) di browser.
 */
export async function extractDocxContent(file) {
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const dec = new TextDecoder('utf-8');
  let offset = 0;

  while (offset + 30 < bytes.length) {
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
        return docxXmlToHtmlAndText_(xmlText);
      }
    }
    if (compSize === 0 && method === 8) break;
    offset = dataEnd;
  }
  return { html: '', text: '' };
}

export async function extractTextFromDocx(file) {
  const { text } = await extractDocxContent(file);
  return text;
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
  // Bersihkan tag HTML / &nbsp; yang tersisip di dalam {{ ... }} oleh Google Docs
  const normalized = String(templateText || '').replace(
    /\{\{(?:(?!\}\})[\s\S])*?\}\}/g,
    (m) => m.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ')
  );
  return normalized.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, rawKey) => {
    const val = lowerMap.get(rawKey.trim().toLowerCase());
    return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '-';
  });
}

const EXCLUDED_MANUAL_TAGS = new Set([
  'data presensi',
  'data tugas',
  'rekapitulasi nilai',
  'qr code',
  'ttd',
  'tanda tangan',
  'tanda tangan dosen',
  'tanda tangan fasilitator',
  'ttd dosen',
  'ttd fasilitator',
]);

export function getManualFormFields(template = {}) {
  const extraFields = Array.isArray(template.extraFields) ? template.extraFields : [];
  const mappings = template.placeholderMappings || {};
  const mappingLower = new Map(
    Object.entries(mappings).map(([k, v]) => [k.trim().toLowerCase(), v])
  );

  const detectedFromRaw = template.rawContent
    ? extractPlaceholders(template.rawContent).map((t) => t.key)
    : [];
  const savedOrder = Array.isArray(template.detectedTags) ? template.detectedTags : [];
  const orderedKeys =
    savedOrder.length > 0
      ? [...savedOrder, ...detectedFromRaw.filter((k) => !savedOrder.some((s) => s.toLowerCase() === k.toLowerCase()))]
      : detectedFromRaw;

  const result = [];
  const seenTags = new Set();

  orderedKeys.forEach((rawKey) => {
    const norm = String(rawKey || '').trim().toLowerCase();
    if (!norm || seenTags.has(norm) || EXCLUDED_MANUAL_TAGS.has(norm)) return;
    seenTags.add(norm);

    const mapCfg = mappingLower.get(norm);
    const isAuto = AUTOFILL_LOWER_MAP.has(norm);
    const defaultSource =
      norm === 'catatan khusus' || norm === 'rekomendasi tindak lanjut' || norm === 'nip fasilitator' || norm === 'nip dosen'
        ? 'manual'
        : isAuto
        ? 'system'
        : 'manual';
    const source = mapCfg?.source || defaultSource;
    if (source === 'system') return;

    const existing = extraFields.find(
      (f) => (f.tagKey || f.label || '').trim().toLowerCase() === norm
    );
    if (existing) {
      result.push(existing);
    } else {
      const slug = norm.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      result.push({
        id: `ba-auto-${slug || result.length}`,
        tagKey: rawKey,
        label: rawKey,
        type: 'short_text',
        placeholder: `Masukkan ${rawKey}...`,
        required: true,
      });
    }
  });

  extraFields.forEach((f) => {
    const norm = (f.tagKey || f.id || '').trim().toLowerCase();
    if (!norm || seenTags.has(norm) || EXCLUDED_MANUAL_TAGS.has(norm)) return;
    const mapCfg = mappingLower.get(norm);
    if (mapCfg?.source === 'system') return;
    seenTags.add(norm);
    result.push(f);
  });

  return result;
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
