import * as XLSX from 'xlsx';
import { DEFAULT_SYSTEM_SCALE, resolveQuantitativeFromInput } from './gradingHelper.js';

const FACILITATOR_HEADERS = [
  'Nomor Akun',
  'Nama Lengkap',
  'Password Akses',
  'Email Institusi',
  'Status',
];

export function downloadFacilitatorTemplateXlsx() {
  const sampleRows = [
    {
      'Nomor Akun': 'FAS001',
      'Nama Lengkap': 'Dr. Hendra Kurniawan, M.Pd.',
      'Password Akses': 'fas001',
      'Email Institusi': 'hendra.kurniawan@fitk-uinjkt.ac.id',
      Status: 'AKTIF',
    },
    {
      'Nomor Akun': 'FAS002',
      'Nama Lengkap': 'Siti Aminah, M.Si.',
      'Password Akses': 'fas002',
      'Email Institusi': 'siti.aminah@fitk-uinjkt.ac.id',
      Status: 'AKTIF',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows, { header: FACILITATOR_HEADERS });
  ws['!cols'] = [{ wch: 15 }, { wch: 32 }, { wch: 18 }, { wch: 34 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Fasilitator');
  XLSX.writeFile(wb, 'Template_Import_Fasilitator.xlsx');
}

export function exportFacilitatorsToXlsx(facilitators = []) {
  const rows = facilitators.map((f) => ({
    'Nomor Akun': f.accountNo,
    'Nama Lengkap': f.fullName,
    'Password Akses': f.nik,
    'Email Institusi': f.email || '-',
    Status: f.isActive === false ? 'NON-AKTIF' : 'AKTIF',
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: FACILITATOR_HEADERS });
  ws['!cols'] = [{ wch: 15 }, { wch: 32 }, { wch: 18 }, { wch: 34 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Fasilitator');
  XLSX.writeFile(wb, 'Data_Fasilitator_PPG.xlsx');
}

export async function parseFacilitatorXlsx(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '', raw: false });

  return rawRows
    .map((row) => {
      const getVal = (...keys) => {
        for (const k of keys) {
          const foundKey = Object.keys(row).find(
            (rk) => rk.trim().toLowerCase() === k.toLowerCase()
          );
          if (foundKey !== undefined && String(row[foundKey]).trim() !== '') {
            return String(row[foundKey]).trim();
          }
        }
        return '';
      };

      const accountNo = getVal('Nomor Akun', 'accountNo', 'account_no', 'No Akun', 'Kode');
      const fullName = getVal('Nama Lengkap', 'Nama', 'fullName', 'full_name');
      const nik = getVal('Password Akses', 'Password', 'nik', 'password') || accountNo.toLowerCase();
      const prodi = getVal('Program Studi', 'Prodi', 'Bidang', 'prodi');
      const rawEmail = getVal('Email Institusi', 'Email', 'email');
      const email = rawEmail === '-' ? '' : rawEmail;
      const statusStr = getVal('Status', 'status').toUpperCase();

      return {
        accountNo: accountNo.toUpperCase(),
        fullName,
        nik,
        prodi,
        email,
        isActive: statusStr !== 'NON-AKTIF' && statusStr !== 'NONAKTIF' && statusStr !== 'FALSE',
      };
    })
    .filter((r) => r.accountNo && r.fullName);
}

// --- PLOTTING EXCEL TEMPLATE, EXPORT & SMART TRIGGER PARSER ---

const PLOTTING_HEADERS = [
  'Kode Induksi',
  'Nama Induksi',
  'Nomor Akun Peserta',
  'Nama Peserta',
  'Kode Fasilitator',
  'Nama Fasilitator (Opsional)',
  'Peran Kelas (Opsional)',
  'Nama Kelas (Opsional)',
  'Link Zoom (Opsional)',
  'ID Zoom (Opsional)',
  'Password Zoom (Opsional)',
  'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
  'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
];

const INDO_DAYS_ = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const INDO_MONTHS_ = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatIndoDateLabel(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ''))) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return '';
  return `${INDO_DAYS_[dt.getUTCDay()]}, ${d} ${INDO_MONTHS_[m - 1]} ${y}`;
}

function listSessionDates(ind) {
  const s = String(ind?.startAt || '').slice(0, 10);
  const e = String(ind?.endAt || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return [];
  const endStr = /^\d{4}-\d{2}-\d{2}$/.test(e) ? e : s;
  const startDt = new Date(`${s}T00:00:00Z`);
  const endDt = new Date(`${endStr}T00:00:00Z`);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) return [];
  const out = [];
  for (let t = startDt.getTime(); t <= endDt.getTime() && out.length < 31; t += 86400000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    out.push({ ymd: iso, label: formatIndoDateLabel(iso) });
  }
  return out;
}

function normalizeDateYmd(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

function normalizeTime24(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '-') return '';
  const hm = s.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  if (hm) {
    return `${hm[1].padStart(2, '0')}:${hm[2]}`;
  }
  return s;
}

function forceTextColumns(ws, headers, textHeaders = []) {
  if (!ws || !ws['!ref']) return;
  const range = XLSX.utils.decode_range(ws['!ref']);
  textHeaders.forEach((th) => {
    const colIdx = headers.indexOf(th);
    if (colIdx < 0) return;
    for (let r = range.s.r + 1; r <= range.e.r; r++) {
      const addr = XLSX.utils.encode_cell({ r, c: colIdx });
      if (ws[addr]) {
        ws[addr].t = 's';
        ws[addr].z = '@';
        ws[addr].v = String(ws[addr].v ?? '');
      }
    }
  });
}

/**
 * Mengunduh Template Excel Plotting yang sudah tertanam trigger sistem:
 * - Sheet 1 (Plotting_Peserta): terisi Kode & Nama Induksi terpilih serta daftar peserta
 * - Sheet 2 (Referensi_Sistem): daftar resmi Kode Induksi & Kode/Nama Fasilitator dari sistem
 */
export function downloadPlottingTemplateXlsx({
  selectedInduksi,
  induksiList = [],
  facilitators = [],
  participants = [],
  existingPlotting = [],
  ketuaKelasByInduksi = {},
}) {
  const fasMap = new Map(facilitators.map((f) => [f.id, f]));
  const plotMap = new Map(
    existingPlotting
      .filter((p) => !selectedInduksi || p.induksiId === selectedInduksi.id)
      .map((p) => [p.participantId, p])
  );

  const targetInduksi = selectedInduksi || induksiList[0];
  const rows =
    participants.length > 0
      ? participants.map((p) => {
          const plotObj = plotMap.get(p.id);
          const fasId = plotObj?.facilitatorId;
          const fas = fasId ? fasMap.get(fasId) : null;
          const isKetua =
            targetInduksi && ketuaKelasByInduksi?.[targetInduksi.id] === p.id;
          return {
            'Kode Induksi': targetInduksi?.code || 'Induksi 1',
            'Nama Induksi': targetInduksi?.title || '',
            'Nomor Akun Peserta': p.accountNo,
            'Nama Peserta': p.fullName,
            'Kode Fasilitator': fas?.accountNo || facilitators[0]?.accountNo || 'FAS001',
            'Nama Fasilitator (Opsional)': fas?.fullName || facilitators[0]?.fullName || '',
            'Peran Kelas (Opsional)': isKetua ? 'Ketua Kelas' : '',
            'Nama Kelas (Opsional)': plotObj?.namaKelas || p.kelas || '',
            'Link Zoom (Opsional)': plotObj?.linkZoom || '',
            'ID Zoom (Opsional)': plotObj?.idZoom || '',
            'Password Zoom (Opsional)': plotObj?.passwordZoom || '',
            'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)': plotObj?.execStartAt
              ? String(plotObj.execStartAt).slice(0, 16).replace('T', ' ')
              : '',
            'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)': plotObj?.execEndAt
              ? String(plotObj.execEndAt).slice(0, 16).replace('T', ' ')
              : '',
          };
        })
      : [
          {
            'Kode Induksi': targetInduksi?.code || 'Induksi 1',
            'Nama Induksi': targetInduksi?.title || '',
            'Nomor Akun Peserta': '2026010001',
            'Nama Peserta': 'Contoh Nama Peserta',
            'Kode Fasilitator': facilitators[0]?.accountNo || 'FAS001',
            'Nama Fasilitator (Opsional)': facilitators[0]?.fullName || '',
            'Peran Kelas (Opsional)': 'Ketua Kelas',
            'Nama Kelas (Opsional)': 'Kelas A',
            'Link Zoom (Opsional)': 'https://zoom.us/j/1234567890',
            'ID Zoom (Opsional)': '123 456 7890',
            'Password Zoom (Opsional)': 'ppg2026',
            'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)': targetInduksi?.startAt
              ? `${String(targetInduksi.startAt).slice(0, 10)} 08:00`
              : '',
            'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)': targetInduksi?.endAt
              ? `${String(targetInduksi.endAt).slice(0, 10)} 16:00`
              : '',
          },
        ];

  const wsMain = XLSX.utils.json_to_sheet(rows, { header: PLOTTING_HEADERS });
  forceTextColumns(wsMain, PLOTTING_HEADERS, [
    'Nomor Akun Peserta',
    'Kode Fasilitator',
    'ID Zoom (Opsional)',
    'Password Zoom (Opsional)',
    'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
    'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
  ]);
  wsMain['!cols'] = [
    { wch: 16 },
    { wch: 32 },
    { wch: 22 },
    { wch: 28 },
    { wch: 18 },
    { wch: 28 },
    { wch: 22 },
    { wch: 22 },
    { wch: 36 },
    { wch: 18 },
    { wch: 20 },
    { wch: 36 },
    { wch: 38 },
  ];

  // Sheet 2: Referensi_Sistem (Trigger Kode Induksi, Kode Fasilitator & Tanggal Aktif Sesi)
  const sessionDateRows = [];
  induksiList.forEach((ind) => {
    const dates = listSessionDates(ind);
    if (dates.length === 0) {
      sessionDateRows.push({
        code: ind.code,
        ymd: '',
        label: '-',
      });
    } else {
      dates.forEach((d) => {
        sessionDateRows.push({
          code: ind.code,
          ymd: d.ymd,
          label: d.label,
        });
      });
    }
  });
  const maxLen = Math.max(induksiList.length, facilitators.length, sessionDateRows.length, 1);
  const refRows = Array.from({ length: maxLen }, (_, idx) => {
    const ind = induksiList[idx];
    const fas = facilitators[idx];
    const sd = sessionDateRows[idx];
    return {
      'Kode Induksi (Trigger)': ind?.code || '',
      'Nama Induksi': ind?.title || '',
      'Status Induksi': ind ? (ind.status === 'open' ? 'AKTIF' : 'NON-AKTIF') : '',
      'Kode Fasilitator (Trigger)': fas?.accountNo || '',
      'Nama Fasilitator': fas?.fullName || '',
      'Sesi (Trigger Tanggal)': sd?.code || '',
      'Tanggal Aktif (YYYY-MM-DD)': sd?.ymd || '',
      'Hari, Tanggal (Trigger)': sd?.label || '',
    };
  });

  const wsRef = XLSX.utils.json_to_sheet(refRows);
  wsRef['!cols'] = [
    { wch: 22 },
    { wch: 34 },
    { wch: 16 },
    { wch: 24 },
    { wch: 30 },
    { wch: 20 },
    { wch: 24 },
    { wch: 28 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMain, 'Plotting_Peserta');
  XLSX.utils.book_append_sheet(wb, wsRef, 'Referensi_Sistem');
  const codeSlug = (targetInduksi?.code || 'Semua').replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Template_Plotting_${codeSlug}.xlsx`);
}

export function exportPlottingToXlsx({
  selectedInduksi,
  plotting = [],
  users = [],
  ketuaKelasByInduksi = {},
}) {
  const userMap = new Map(users.map((u) => [u.id, u]));
  const scoped = selectedInduksi
    ? plotting.filter((p) => p.induksiId === selectedInduksi.id)
    : plotting;

  const rows = scoped.map((p) => {
    const pes = userMap.get(p.participantId);
    const fas = userMap.get(p.facilitatorId);
    const isKetua = ketuaKelasByInduksi?.[p.induksiId] === p.participantId;
    return {
      'Kode Induksi': selectedInduksi?.code || p.induksiId,
      'Nama Induksi': selectedInduksi?.title || '',
      'Nomor Akun Peserta': pes?.accountNo || '-',
      'Nama Peserta': pes?.fullName || '-',
      'Kode Fasilitator': fas?.accountNo || '-',
      'Nama Fasilitator (Opsional)': fas?.fullName || '-',
      'Peran Kelas (Opsional)': isKetua ? 'Ketua Kelas' : 'Peserta',
      'Nama Kelas (Opsional)': p.namaKelas || pes?.kelas || '-',
      'Link Zoom (Opsional)': p.linkZoom || '-',
      'ID Zoom (Opsional)': p.idZoom || '-',
      'Password Zoom (Opsional)': p.passwordZoom || '-',
      'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)': p.execStartAt
        ? String(p.execStartAt).slice(0, 16).replace('T', ' ')
        : '-',
      'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)': p.execEndAt
        ? String(p.execEndAt).slice(0, 16).replace('T', ' ')
        : '-',
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows, { header: PLOTTING_HEADERS });
  forceTextColumns(ws, PLOTTING_HEADERS, [
    'Nomor Akun Peserta',
    'Kode Fasilitator',
    'ID Zoom (Opsional)',
    'Password Zoom (Opsional)',
    'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
    'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
  ]);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 32 },
    { wch: 22 },
    { wch: 28 },
    { wch: 18 },
    { wch: 28 },
    { wch: 22 },
    { wch: 22 },
    { wch: 36 },
    { wch: 18 },
    { wch: 20 },
    { wch: 36 },
    { wch: 38 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Plotting');
  const codeSlug = (selectedInduksi?.code || 'Semua').replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Data_Plotting_${codeSlug}.xlsx`);
}

/**
 * Membaca file Excel plotting dan memvalidasi setiap baris terhadap:
 * - Trigger Kode/Nama Induksi di sistem
 * - Trigger Kode/Nama Fasilitator di sistem
 * - Nomor Akun Peserta di sistem
 */
export async function parsePlottingXlsx(
  file,
  { induksiList = [], facilitators = [], participants = [], fallbackInduksiId = '' }
) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('plotting')) || wb.SheetNames[0];
  const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '', raw: false });

  return rawRows
    .map((row, index) => {
      const getVal = (...keys) => {
        for (const k of keys) {
          const foundKey = Object.keys(row).find(
            (rk) => rk.trim().toLowerCase() === k.toLowerCase()
          );
          if (foundKey !== undefined && String(row[foundKey]).trim() !== '') {
            return String(row[foundKey]).trim();
          }
        }
        return '';
      };

      const induksiKey = getVal('Kode Induksi', 'Nama Induksi', 'Induksi', 'induksi');
      const pesertaAcc = getVal(
        'Nomor Akun Peserta',
        'Nomor Akun',
        'No Akun',
        'accountNo',
        'account_no'
      );
      const fasKey = getVal(
        'Kode Fasilitator',
        'Nomor Akun Fasilitator',
        'Nama Fasilitator (Opsional)',
        'Nama Fasilitator',
        'Fasilitator'
      );
      const fasNameOptional = getVal('Nama Fasilitator (Opsional)', 'Nama Fasilitator');
      const roleClass = getVal('Peran Kelas (Opsional)', 'Peran Kelas', 'Peran').toLowerCase();
      const cleanOpt = (v) => (v === '-' ? '' : v);
      const namaKelas = cleanOpt(
        getVal('Nama Kelas (Opsional)', 'Nama Kelas', 'Kelas', 'nama_kelas', 'namaKelas')
      );
      const linkZoom = cleanOpt(
        getVal('Link Zoom (Opsional)', 'Link Zoom', 'Zoom Link', 'link_zoom', 'linkZoom')
      );
      const idZoom = cleanOpt(
        getVal('ID Zoom (Opsional)', 'ID Zoom', 'Zoom ID', 'id_zoom', 'idZoom')
      );
      const passwordZoom = cleanOpt(
        getVal(
          'Password Zoom (Opsional)',
          'Password Zoom',
          'Passcode Zoom',
          'Zoom Password',
          'password_zoom',
          'passwordZoom'
        )
      );
      const rawStartAt = cleanOpt(
        getVal(
          'Mulai Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
          'Mulai Pelaksanaan',
          'exec_start_at',
          'execStartAt'
        )
      );
      const rawEndAt = cleanOpt(
        getVal(
          'Berakhir Pelaksanaan (YYYY-MM-DD HH:mm, Opsional)',
          'Berakhir Pelaksanaan',
          'exec_end_at',
          'execEndAt'
        )
      );
      const normDt = (val) => {
        if (!val) return '';
        const m = String(val)
          .trim()
          .match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{1,2})[:.](\d{2})/);
        if (m) return `${m[1]}T${m[2].padStart(2, '0')}:${m[3]}`;
        return String(val).trim();
      };
      const execStartAt = normDt(rawStartAt);
      const execEndAt = normDt(rawEndAt);
      const execDate = normalizeDateYmd(
        getVal(
          'Tanggal Pelaksanaan (YYYY-MM-DD, Opsional)',
          'Tanggal Pelaksanaan',
          'Tanggal',
          'exec_date',
          'execDate'
        )
      );
      const execStartTime = normalizeTime24(
        getVal(
          'Waktu Mulai 24H (Opsional)',
          'Waktu Mulai',
          'Jam Mulai',
          'exec_start_time',
          'execStartTime'
        )
      );
      const execEndTime = normalizeTime24(
        getVal(
          'Waktu Selesai 24H (Opsional)',
          'Waktu Selesai',
          'Jam Selesai',
          'exec_end_time',
          'execEndTime'
        )
      );

      // Match Induksi trigger
      let matchedInduksi = null;
      if (induksiKey) {
        const lk = induksiKey.toLowerCase();
        matchedInduksi = induksiList.find(
          (i) => i.code.toLowerCase() === lk || i.title.toLowerCase() === lk
        );
      } else if (fallbackInduksiId) {
        matchedInduksi = induksiList.find((i) => i.id === fallbackInduksiId) || null;
      }

      // Match Peserta
      const matchedPeserta = pesertaAcc
        ? participants.find((p) => p.accountNo.toUpperCase() === pesertaAcc.toUpperCase())
        : null;

      // Match Fasilitator (by Kode/accountNo first, then by Nama Fasilitator)
      let matchedFas = null;
      const fasLookup = fasKey || fasNameOptional;
      if (fasLookup) {
        const fl = fasLookup.toLowerCase();
        matchedFas = facilitators.find(
          (f) => f.accountNo.toLowerCase() === fl || f.fullName.toLowerCase() === fl
        );
      }

      const errors = [];
      if (!matchedInduksi) errors.push(`Induksi "${induksiKey || '-'}" tidak ditemukan`);
      if (!matchedPeserta) errors.push(`Peserta "${pesertaAcc || '-'}" tidak ditemukan`);
      if (!matchedFas)
        errors.push(`Fasilitator "${fasLookup || '-'}" belum dibuat di menu Akun Fasilitator`);
      if (execDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(execDate)) {
          errors.push(`Format Tanggal Pelaksanaan "${execDate}" harus YYYY-MM-DD`);
        } else if (matchedInduksi) {
          const sYmd = String(matchedInduksi.startAt || '').slice(0, 10);
          const eYmd = String(matchedInduksi.endAt || '').slice(0, 10);
          if (sYmd && eYmd && (execDate < sYmd || execDate > eYmd)) {
            errors.push(`Tanggal ${execDate} di luar rentang sesi ${matchedInduksi.code} (${sYmd} s/d ${eYmd})`);
          }
        }
      }
      if (execStartTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(execStartTime)) {
        errors.push(`Format Waktu Mulai "${execStartTime}" harus 24H (HH:mm)`);
      }
      if (execEndTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(execEndTime)) {
        errors.push(`Format Waktu Selesai "${execEndTime}" harus 24H (HH:mm)`);
      }

      if (execStartAt && !/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(execStartAt)) {
        errors.push(`Format Mulai Pelaksanaan "${rawStartAt}" harus YYYY-MM-DD HH:mm`);
      }
      if (execEndAt && !/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(execEndAt)) {
        errors.push(`Format Berakhir Pelaksanaan "${rawEndAt}" harus YYYY-MM-DD HH:mm`);
      }

      return {
        rowNumber: index + 2,
        induksiKey: induksiKey || matchedInduksi?.code || '-',
        pesertaAcc,
        fasKey: fasLookup || '-',
        isKetuaKelas: roleClass.includes('ketua'),
        namaKelas,
        linkZoom,
        idZoom,
        passwordZoom,
        execStartAt,
        execEndAt,
        execDate,
        execStartTime,
        execEndTime,
        matchedInduksi,
        matchedPeserta,
        matchedFas,
        valid: errors.length === 0,
        errorText: errors.join('; '),
      };
    })
    .filter((r) => r.pesertaAcc || r.fasKey !== '-');
}

// --- EXPORT ABSENSI (MONITOR & MATRIKS PER PERTEMUAN) ---

export function exportAttendanceMonitorXlsx(rows = []) {
  const dataRows = rows.map((r) => ({
    'Nomor Akun': r.peserta?.accountNo || '-',
    'Nama Peserta': r.peserta?.fullName || '-',
    'Sesi Induksi': r.induksi?.code || '-',
    Fasilitator: r.fasilitator?.fullName || '-',
    Mode: r.induksi?.attendanceMode === 'gps' ? 'Mandiri GPS' : 'Oleh Fasilitator',
    Status: (r.status || 'belum').toUpperCase(),
    'Jarak GPS (m)': r.att?.distanceM ?? '-',
    'Waktu (WIB)': r.att?.recordedAt || '-',
    Catatan: r.att?.note || '-',
  }));

  const ws = XLSX.utils.json_to_sheet(dataRows);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Monitor_Absensi');
  XLSX.writeFile(wb, 'Monitor_Absensi_Induksi.xlsx');
}

export function exportAttendanceMatrixXlsx({ pesertaRows = [], induksiList = [] }) {
  const dataRows = pesertaRows.map((row) => {
    const obj = {
      'Nomor Akun': row.peserta.accountNo,
      'Nama Peserta': row.peserta.fullName,
      'Program Studi': row.peserta.prodi || '-',
    };
    induksiList.forEach((ind) => {
      const cell = row.byInduksi[ind.id];
      obj[ind.code] = cell ? cell.label : 'Tidak Diplotting';
    });
    obj['Total Hadir'] = `${row.hadirCount} / ${row.plottedCount}`;
    obj['Persentase (%)'] = `${row.percent}%`;
    return obj;
  });

  const ws = XLSX.utils.json_to_sheet(dataRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Absensi_Per_Pertemuan');
  XLSX.writeFile(wb, 'Data_Absensi_Lengkap_Per_Pertemuan.xlsx');
}

// --- PESERTA EXCEL TEMPLATE, IMPORT & EXPORT (8 KOLOM) ---

const PESERTA_HEADERS = [
  'Nomor Akun',
  'NIK',
  'NIM',
  'Nama Lengkap',
  'Bidang Studi',
  'Kelas',
  'Nama Wali Kelas',
  'Nomor Wali Kelas',
];

export function downloadPesertaTemplateXlsx() {
  const sampleRows = [
    {
      'Nomor Akun': '2026010001',
      NIK: '3274011205980001',
      NIM: '2601100001',
      'Nama Lengkap': 'Aulia Rahmawati',
      'Bidang Studi': 'Pendidikan Bahasa Inggris',
      Kelas: 'PPG-B1-A',
      'Nama Wali Kelas': 'Dr. Hendra Kurniawan, M.Pd.',
      'Nomor Wali Kelas': '081234567890',
    },
    {
      'Nomor Akun': '2026010002',
      NIK: '3274012308970002',
      NIM: '2601100002',
      'Nama Lengkap': 'Budi Santoso',
      'Bidang Studi': 'Pendidikan Matematika',
      Kelas: 'PPG-B1-A',
      'Nama Wali Kelas': 'Dr. Hendra Kurniawan, M.Pd.',
      'Nomor Wali Kelas': '081234567890',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows, { header: PESERTA_HEADERS });
  // Paksa kolom nomor (Nomor Akun=0, NIK=1, NIM=2, Nomor Wali Kelas=7) bertipe Teks (@) agar angka 0 / 16 digit tidak hilang
  [0, 1, 2, 7].forEach((colIdx) => {
    for (let r = 1; r <= sampleRows.length + 50; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: colIdx });
      if (ws[ref]) {
        ws[ref].t = 's';
        ws[ref].z = '@';
      }
    }
  });
  ws['!cols'] = [
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 28 },
    { wch: 26 },
    { wch: 14 },
    { wch: 28 },
    { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Peserta');
  XLSX.writeFile(wb, 'Template_Import_Peserta.xlsx');
}

export function exportPesertaToXlsx(pesertaList = []) {
  const rows = pesertaList.map((p) => ({
    'Nomor Akun': p.accountNo,
    NIK: p.nik || '-',
    NIM: p.nim || p.accountNo,
    'Nama Lengkap': p.fullName,
    'Bidang Studi': p.prodi || '-',
    Kelas: p.kelas || '-',
    'Nama Wali Kelas': p.namaWaliKelas || '-',
    'Nomor Wali Kelas': p.nomorWaliKelas || '-',
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: PESERTA_HEADERS });
  ws['!cols'] = [
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 28 },
    { wch: 26 },
    { wch: 14 },
    { wch: 28 },
    { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Peserta');
  XLSX.writeFile(wb, 'Data_Peserta_Induksi.xlsx');
}

export async function parsePesertaXlsx(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '', raw: false });

  return rawRows
    .map((row) => {
      const getVal = (...keys) => {
        for (const k of keys) {
          const foundKey = Object.keys(row).find(
            (rk) => rk.trim().toLowerCase() === k.toLowerCase()
          );
          if (foundKey !== undefined && String(row[foundKey]).trim() !== '') {
            return String(row[foundKey]).trim();
          }
        }
        return '';
      };

      const accountNo = getVal('Nomor Akun', 'No Akun', 'accountNo', 'account_no');
      const nik = getVal('NIK', 'nik', 'Password');
      const nim = getVal('NIM', 'nim') || accountNo;
      const fullName = getVal('Nama Lengkap', 'Nama', 'fullName', 'full_name');
      const prodi = getVal('Bidang Studi', 'Program Studi', 'Prodi', 'prodi');
      const kelas = getVal('Kelas', 'kelas');
      const namaWaliKelas = getVal('Nama Wali Kelas', 'Wali Kelas', 'namaWaliKelas');
      const nomorWaliKelas = getVal('Nomor Wali Kelas', 'No Wali Kelas', 'HP Wali Kelas', 'nomorWaliKelas');

      return {
        accountNo: accountNo.toUpperCase(),
        nik,
        nim,
        fullName,
        prodi,
        kelas,
        namaWaliKelas,
        nomorWaliKelas,
      };
    })
    .filter((r) => r.accountNo && r.fullName && r.nik);
}

// --- FASILITATOR GRADING EXCEL EXPORT / TEMPLATE & IMPORT ---

const GRADING_HEADERS = [
  'Nomor Akun',
  'NIM',
  'Nama Lengkap',
  'Bidang Studi',
  'Kode Induksi',
  'Kode Tugas',
  'Judul Tugas',
  'Nilai',
  'Status (graded/revision)',
  'Catatan Fasilitator',
];

export function exportGradingXlsx(rows = [], fileLabel = 'Penilaian_Fasilitator') {
  const sampleAsg = rows.find((r) => r.assignment)?.assignment || null;
  const isPerItem = (sampleAsg?.gradingMode || 'per_item') === 'per_item';
  const fields = isPerItem && Array.isArray(sampleAsg?.fields) ? sampleAsg.fields : [];
  const isSystem = sampleAsg?.gradingEvaluator === 'system';
  const scale =
    Array.isArray(sampleAsg?.systemScale) && sampleAsg.systemScale.length > 0
      ? sampleAsg.systemScale
      : DEFAULT_SYSTEM_SCALE;

  const baseHeaders = [
    'Nomor Akun',
    'NIM',
    'Nama Lengkap',
    'Bidang Studi',
    'Kode Induksi',
    'Kode Tugas',
    'Judul Tugas',
  ];

  const dynamicHeaders = [];
  if (isPerItem && fields.length > 0) {
    fields.forEach((f, idx) => {
      const shortLabel = String(f.label || `Nomor ${idx + 1}`).slice(0, 45);
      dynamicHeaders.push(`${idx + 1}. ${shortLabel} (Nilai)`);
      dynamicHeaders.push(`${idx + 1}. ${shortLabel} (Catatan)`);
    });
  }

  const tailHeaders = [
    isPerItem && fields.length > 0 ? 'Nilai Akhir (Rata-Rata)' : 'Nilai Akhir',
    'Status (graded/revision)',
    'Catatan Umum',
  ];
  const allHeaders = [...baseHeaders, ...dynamicHeaders, ...tailHeaders];

  const sheetRows = rows.map((r) => {
    const sub = r.submission;
    const itemScores = sub?.answers?._itemScores || {};
    const itemNotes = sub?.answers?._itemNotes || {};
    const rowObj = {
      'Nomor Akun': r.peserta?.accountNo || '',
      NIM: r.peserta?.nim || r.peserta?.accountNo || '',
      'Nama Lengkap': r.peserta?.fullName || '',
      'Bidang Studi': r.peserta?.prodi || '-',
      'Kode Induksi': r.induksi?.code || '',
      'Kode Tugas': r.assignment?.code || '',
      'Judul Tugas': r.assignment?.title || '',
    };

    if (isPerItem && fields.length > 0) {
      fields.forEach((f, idx) => {
        const shortLabel = String(f.label || `Nomor ${idx + 1}`).slice(0, 45);
        // Cari nilai/catatan dari fieldId atau file yang terikat ke fieldId
        let matchedScore = itemScores[`field_${f.id}`];
        let matchedNote = itemNotes[`field_${f.id}`];
        if (matchedScore === undefined && Array.isArray(sub?.files)) {
          const fIdx = sub.files.findIndex((sf) => sf.fieldId === f.id);
          if (fIdx >= 0) {
            const k = `file_${fIdx}_${sub.files[fIdx].name}`;
            matchedScore = itemScores[k];
            matchedNote = itemNotes[k];
          }
        }
        rowObj[`${idx + 1}. ${shortLabel} (Nilai)`] = matchedScore ?? '';
        rowObj[`${idx + 1}. ${shortLabel} (Catatan)`] = matchedNote ?? '';
      });
    }

    const finalColName =
      isPerItem && fields.length > 0 ? 'Nilai Akhir (Rata-Rata)' : 'Nilai Akhir';
    rowObj[finalColName] = sub?.score ?? '';
    rowObj['Status (graded/revision)'] =
      sub?.status === 'revision' ? 'revision' : 'graded';
    rowObj['Catatan Umum'] = sub?.feedback || '';
    return rowObj;
  });

  const ws = XLSX.utils.json_to_sheet(sheetRows, { header: allHeaders });

  // Format kolom Nomor Akun & NIM sebagai Teks
  [0, 1].forEach((colIdx) => {
    for (let r = 1; r <= sheetRows.length + 20; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: colIdx });
      if (ws[ref]) {
        ws[ref].t = 's';
        ws[ref].z = '@';
      }
    }
  });

  // Pasang rumus Excel rata-rata otomatis pada kolom "Nilai Akhir (Rata-Rata)"
  if (isPerItem && fields.length > 0) {
    const finalColIdx = allHeaders.indexOf('Nilai Akhir (Rata-Rata)');
    const scoreColLetters = fields.map((_, idx) =>
      XLSX.utils.encode_col(baseHeaders.length + idx * 2)
    );
    for (let r = 1; r <= sheetRows.length; r++) {
      const excelRow = r + 1;
      const cellRefs = scoreColLetters.map((col) => `${col}${excelRow}`).join(',');
      const targetAddr = XLSX.utils.encode_cell({ r, c: finalColIdx });
      const existingVal = sheetRows[r - 1]['Nilai Akhir (Rata-Rata)'];
      ws[targetAddr] = {
        t: 'n',
        f: `IFERROR(ROUND(AVERAGE(${cellRefs}),1),"")`,
        ...(existingVal !== '' && existingVal !== null && existingVal !== undefined
          ? { v: Number(existingVal) }
          : {}),
      };
    }
  }

  ws['!cols'] = allHeaders.map((h) => {
    if (h === 'Nomor Akun' || h === 'NIM') return { wch: 16 };
    if (h === 'Nama Lengkap' || h === 'Judul Tugas') return { wch: 28 };
    if (h.endsWith('(Nilai)')) return { wch: 24 };
    if (h.endsWith('(Catatan)') || h === 'Catatan Umum') return { wch: 30 };
    if (h.startsWith('Nilai Akhir')) return { wch: 22 };
    return { wch: 20 };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Penilaian_Tugas');

  // Sheet 2: Referensi_Penilaian (Trigger dropdown status, skala kualitatif-kuantitatif & rubrik)
  const refRows = [];
  const statuses = ['graded', 'revision'];
  const maxRef = Math.max(statuses.length, isSystem ? scale.length : 0, 1);
  for (let i = 0; i < maxRef; i++) {
    refRows.push({
      'Status Penilaian (Trigger)': statuses[i] || '',
      ...(isSystem
        ? {
            'Nilai Kualitatif (Trigger)': scale[i]?.qualitative || '',
            'Nilai Kuantitatif': scale[i]?.quantitative ?? '',
          }
        : {}),
    });
  }
  const wsRef = XLSX.utils.json_to_sheet(refRows);
  wsRef['!cols'] = [{ wch: 26 }, { wch: 28 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsRef, 'Referensi_Penilaian');

  XLSX.writeFile(wb, `${fileLabel}.xlsx`);
}

export async function parseGradingXlsx(file, { assignments = [] } = {}) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '', raw: false });

  return rawRows
    .map((row) => {
      const getVal = (...keys) => {
        for (const k of keys) {
          const foundKey = Object.keys(row).find(
            (rk) => rk.trim().toLowerCase() === k.toLowerCase()
          );
          if (foundKey !== undefined && String(row[foundKey]).trim() !== '') {
            return String(row[foundKey]).trim();
          }
        }
        return '';
      };

      const accountNo = getVal('Nomor Akun', 'No Akun', 'accountNo', 'account_no').toUpperCase();
      const assignmentCode = getVal('Kode Tugas', 'assignmentCode', 'code');
      const induksiCode = getVal('Kode Induksi', 'induksiCode');
      const matchedAsg = assignments.find(
        (a) => !assignmentCode || a.code?.toLowerCase() === assignmentCode.toLowerCase()
      );
      const scale =
        Array.isArray(matchedAsg?.systemScale) && matchedAsg.systemScale.length > 0
          ? matchedAsg.systemScale
          : DEFAULT_SYSTEM_SCALE;

      // Baca kolom per nomor jika ada: "1. ... (Nilai)" & "1. ... (Catatan)"
      const perItemEntries = [];
      Object.keys(row).forEach((colKey) => {
        const m = colKey.trim().match(/^(\d+)\.\s*(.+?)\s*\(Nilai\)$/i);
        if (!m) return;
        const idxNum = Number(m[1]);
        const prefix = `${m[1]}. ${m[2]}`;
        const rawScore = String(row[colKey] ?? '').trim();
        const parsedScore = resolveQuantitativeFromInput(rawScore, scale);
        const noteKey = Object.keys(row).find(
          (k) => k.trim().toLowerCase() === `${prefix} (catatan)`.toLowerCase()
        );
        const noteVal = noteKey ? String(row[noteKey] ?? '').trim() : '';
        if (parsedScore !== null || noteVal !== '') {
          perItemEntries.push({
            index: idxNum,
            label: m[2].trim(),
            score: parsedScore,
            note: noteVal,
          });
        }
      });

      const scoreRaw = getVal('Nilai Akhir (Rata-Rata)', 'Nilai Akhir', 'Nilai', 'Skor', 'score');
      let finalScore = resolveQuantitativeFromInput(scoreRaw, scale);
      const validItemScores = perItemEntries
        .map((it) => it.score)
        .filter((v) => v !== null && !Number.isNaN(v));
      if (validItemScores.length > 0) {
        finalScore =
          Math.round(
            (validItemScores.reduce((a, b) => a + b, 0) / validItemScores.length) * 10
          ) / 10;
      }

      const statusRaw = getVal('Status (graded/revision)', 'Status Penilaian', 'Status', 'status').toLowerCase();
      const status =
        statusRaw === 'revision' && (finalScore === null || Number.isNaN(finalScore))
          ? 'revision'
          : 'graded';
      const feedback = getVal('Catatan Umum', 'Catatan Fasilitator', 'Catatan', 'feedback');

      return {
        accountNo,
        assignmentCode,
        induksiCode,
        score: finalScore,
        perItemEntries,
        status,
        feedback,
      };
    })
    .filter(
      (r) =>
        r.accountNo &&
        (r.status === 'revision' || (r.score !== null && !Number.isNaN(r.score)))
    );
}

export function exportAdminTaskMonitoringXlsx(items = [], fileLabel = 'Monitoring_Tugas_Admin') {
  const headers = [
    'No',
    'Nomor Akun',
    'NIM',
    'Nama Peserta',
    'Bidang Studi',
    'Kelas',
    'Dosen Pendamping',
    'Sesi Induksi',
    'Kode Tugas',
    'Judul Tugas',
    'Status Pengumpulan',
    'Nilai Akhir',
    'Waktu Kumpul (WIB)',
    'Catatan Dosen',
  ];
  const rows = items.map((it, idx) => ({
    No: idx + 1,
    'Nomor Akun': it.peserta?.accountNo || '-',
    NIM: it.peserta?.nim || it.peserta?.accountNo || '-',
    'Nama Peserta': it.peserta?.fullName || '-',
    'Bidang Studi': it.peserta?.prodi || '-',
    Kelas: it.peserta?.kelas || '-',
    'Dosen Pendamping': it.fasilitator?.fullName || '-',
    'Sesi Induksi': it.induksi?.code || '-',
    'Kode Tugas': it.assignment?.code || '-',
    'Judul Tugas': it.assignment?.title || '-',
    'Status Pengumpulan':
      it.status === 'graded'
        ? 'Sudah Dinilai'
        : it.status === 'revision'
        ? 'Perlu Revisi'
        : 'Sudah Mengumpulkan (Belum Dinilai)',
    'Nilai Akhir': it.score ?? '-',
    'Waktu Kumpul (WIB)': it.submittedAt || '-',
    'Catatan Dosen': it.feedback || '-',
  }));
  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  [1, 2].forEach((colIdx) => {
    for (let r = 1; r <= rows.length + 10; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: colIdx });
      if (ws[ref]) {
        ws[ref].t = 's';
        ws[ref].z = '@';
      }
    }
  });
  ws['!cols'] = [
    { wch: 6 },
    { wch: 15 },
    { wch: 15 },
    { wch: 26 },
    { wch: 22 },
    { wch: 12 },
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 26 },
    { wch: 30 },
    { wch: 12 },
    { wch: 22 },
    { wch: 30 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Monitoring_Tugas');
  XLSX.writeFile(wb, `${fileLabel}.xlsx`);
}
