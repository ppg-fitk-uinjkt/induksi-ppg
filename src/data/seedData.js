export const FIELD_TYPES = [
  { value: 'short_text', label: 'Teks Singkat' },
  { value: 'paragraph', label: 'Paragraf / Uraian' },
  { value: 'number', label: 'Angka' },
  { value: 'file_upload', label: 'Upload File' },
  { value: 'radio', label: 'Pilihan Ganda' },
  { value: 'checkbox', label: 'Kotak Centang' },
  { value: 'select', label: 'Dropdown' },
  { value: 'date', label: 'Tanggal' },
  { value: 'url', label: 'Tautan / URL' },
  { value: 'scale', label: 'Skala Linier (1–5)' },
  { value: 'studi_kasus', label: 'Studi Kasus (Bank Soal + Timer)' },
];

export const STUDI_KASUS_CATEGORIES = [
  {
    key: 'LKPD',
    title: 'LKPD (Lembar Kerja Peserta Didik)',
    hint: 'Kesesuaian bahasa, alur aktivitas, dan tingkat kesulitan tugas dengan karakteristik siswa.',
  },
  {
    key: 'Media',
    title: 'Media Pembelajaran',
    hint: 'Keterbatasan alat/fasilitas, variasi gaya belajar (visual, audio, kinestetik), serta keterlibatan siswa.',
  },
  {
    key: 'Strategi',
    title: 'Strategi Pembelajaran',
    hint: 'Perbedaan kemampuan awal, keaktifan diskusi kelompok, manajemen kelas, atau pembelajaran berdiferensiasi.',
  },
  {
    key: 'Penilaian',
    title: 'Penilaian (Asesmen)',
    hint: 'Kesesuaian instrumen dengan tujuan pembelajaran, rubrik yang jelas, serta tindak lanjut hasil asesmen.',
  },
];

export const STUDI_KASUS_PROMPTS = [
  {
    id: 'sk_permasalahan',
    label: 'Permasalahan',
    description: 'Apa kendala riil yang muncul di kelas (sertakan data singkat/indikatornya)?',
    placeholder: 'Uraikan kendala riil dan indikatornya (tanpa tombol Enter)...',
  },
  {
    id: 'sk_upaya',
    label: 'Upaya / Solusi',
    description: 'Langkah apa yang dirancang dan diterapkan (model, media, LKPD, atau asesmen)?',
    placeholder: 'Uraikan langkah solusi yang diterapkan (tanpa tombol Enter)...',
  },
  {
    id: 'sk_hasil',
    label: 'Hasil',
    description: 'Perubahan perilaku, partisipasi, atau capaian belajar setelah tindakan?',
    placeholder: 'Uraikan hasil perubahan yang teramati (tanpa tombol Enter)...',
  },
  {
    id: 'sk_refleksi',
    label: 'Pengalaman Berharga / Refleksi',
    description: 'Pelajaran penting dan rencana perbaikan ke depan.',
    placeholder: 'Uraikan refleksi dan rencana perbaikan (tanpa tombol Enter)...',
  },
];

/**
 * Payload contoh respons API dari Web Induk (Portal PPG Terintegrasi - Web Of Services).
 * HANYA dipakai saat Admin secara eksplisit memilih "Mode Simulasi Web Induk" di halaman WOS.
 * Data ini TIDAK dimuat ke state aplikasi sampai Admin benar-benar menarik & mengimpornya.
 */
export const WOS_SIMULATED_RESPONSE = [
  {
    accountNo: '2026010001',
    nim: '2601100001',
    nik: '3274011205980001',
    fullName: 'Aulia Rahmawati',
    email: 'aulia.rahmawati@ppg.example.id',
    prodi: 'Pendidikan Bahasa Inggris',
    kelas: 'PPG-B1-A',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010002',
    nim: '2601100002',
    nik: '3274012308970002',
    fullName: 'Budi Santoso',
    email: 'budi.santoso@ppg.example.id',
    prodi: 'Pendidikan Matematika',
    kelas: 'PPG-B1-A',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010003',
    nim: '2601100003',
    nik: '3274010402990003',
    fullName: 'Citra Dewi Lestari',
    email: 'citra.dewi@ppg.example.id',
    prodi: 'PGMI',
    kelas: 'PPG-B1-A',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010004',
    nim: '2601100004',
    nik: '3274011911960004',
    fullName: 'Dimas Pratama Putra',
    email: 'dimas.pratama@ppg.example.id',
    prodi: 'Pendidikan Biologi',
    kelas: 'PPG-B1-B',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010005',
    nim: '2601100005',
    nik: '3274010706980005',
    fullName: 'Fadhila Nurul Izzah',
    email: 'fadhila.izzah@ppg.example.id',
    prodi: 'Pendidikan Agama Islam',
    kelas: 'PPG-B1-B',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010006',
    nim: '2601100006',
    nik: '3274011509950006',
    fullName: 'Rizky Maulana',
    email: 'rizky.maulana@ppg.example.id',
    prodi: 'Pendidikan Fisika',
    kelas: 'PPG-B1-B',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010007',
    nim: '2601100007',
    nik: '3274012803970007',
    fullName: 'Siti Rahmah Fauziah',
    email: 'siti.rahmah@ppg.example.id',
    prodi: 'Pendidikan Kimia',
    kelas: 'PPG-B1-C',
    statusLaporDiri: 'Terverifikasi',
  },
  {
    accountNo: '2026010008',
    nim: '2601100008',
    nik: '3274010912960008',
    fullName: 'Muhammad Farhan Hakim',
    email: 'farhan.hakim@ppg.example.id',
    prodi: 'Pendidikan IPS',
    kelas: 'PPG-B1-C',
    statusLaporDiri: 'Terverifikasi',
  },
];

/**
 * State awal BERSIH (kosong) — tanpa akun demo hardcoded di source code.
 * Akun Admin disimpan aman di Google Apps Script (Script Properties) atau .env.local untuk dev lokal.
 */
export const SEED_DATA = {
  users: [],

  induksiList: [],
  plotting: [],
  attendance: [],
  assignments: [],
  submissions: [],
  studiKasusBank: [],
  studiKasusSchedules: [],
  beritaAcara: [],
  emailOutbox: [],

  baTemplate: {
    id: 'tpl-ba-1',
    sourceMode: 'link', // 'upload' | 'link'
    sourceUrl: '',
    sourceDocId: '',
    sourceFileName: '',
    rawContent:
      'Nomor : {{Nomor Surat}}\n\nPada hari {{Hari}} tanggal {{Tanggal}} Bulan {{Bulan}} Tahun {{Tahun}} telah diselenggarakan Induksi UKMPPG pada mahasiswa Pendidikan Profesi Guru Batch 1 Tahun 2026 {{Bidang Studi}} dengan rincian kehadiran, capaian penugasan, dan dokumentasi terlampir dibawah ini:\n\nHari, Tanggal : {{Hari, Tanggal}}\nFasilitator : {{Fasilitator}}\nLink Folder Tugas : {{Link Folder Tugas}}\nLink Rekaman : {{Link Rekaman}}\nKendala/Catatan Khusus : {{Catatan Khusus}}\nRekomendasi Tindak Lanjut : {{Rekomendasi Tindak Lanjut}}\n\n{{Data Presensi}}\n\n{{Data Tugas}}\n\nFasilitator: {{Nama Fasilitator}} (NIP. {{NIP Fasilitator}})\n{{QR Code}}',
    detectedTags: [
      'Nomor Surat',
      'Hari',
      'Tanggal',
      'Bulan',
      'Tahun',
      'Bidang Studi',
      'Hari, Tanggal',
      'Fasilitator',
      'Link Folder Tugas',
      'Link Rekaman',
      'Catatan Khusus',
      'Rekomendasi Tindak Lanjut',
      'Data Presensi',
      'Data Tugas',
      'Nama Fasilitator',
      'NIP Fasilitator',
      'QR Code',
    ],
    title: 'BERITA ACARA PELAKSANAAN KEGIATAN INDUKSI',
    headerInstansi: 'KEMENTERIAN AGAMA • UIN SYARIF HIDAYATULLAH JAKARTA',
    headerFakultas: 'FAKULTAS ILMU TARBIYAH DAN KEGURUAN • LPTK PPG BATCH 1 TAHUN 2026',
    docPrefix: 'BA/PPG-FITK/2026',
    openingText:
      'telah diselenggarakan Induksi UKMPPG pada mahasiswa Pendidikan Profesi Guru Batch 1 Tahun 2026 sesuai rincian kehadiran, capaian penugasan, dan dokumentasi terlampir di bawah ini:',
    closingText:
      'Demikian Berita Acara ini dibuat dengan sebenar-benarnya sebagai dokumen administrasi resmi pelaksanaan kegiatan Induksi PPG Batch 1 2026 untuk dipergunakan sebagaimana mestinya.',
    extraFields: [
      {
        id: 'ba-f-catatan',
        tagKey: 'Catatan Khusus',
        type: 'paragraph',
        label: 'Kendala / Catatan Khusus',
        placeholder: 'Tuliskan kendala teknis, kehadiran, atau catatan khusus (isi "-" jika tidak ada).',
        required: true,
      },
      {
        id: 'ba-f-rekomendasi',
        tagKey: 'Rekomendasi Tindak Lanjut',
        type: 'paragraph',
        label: 'Rekomendasi Tindak Lanjut',
        placeholder: 'Langkah pendampingan peserta pada sesi berikutnya...',
        required: true,
      },
      {
        id: 'ba-f-nip',
        tagKey: 'NIP Fasilitator',
        type: 'short_text',
        label: 'NIP Fasilitator',
        placeholder: 'Masukkan NIP Anda (mis. 198501012010011001)',
        required: true,
      },
    ],
    signatureConfig: {
      widthPx: 160,
      heightPx: 72,
      boxWidthPx: 260,
      boxHeightPx: 124,
      behindText: true,
      opacity: 92,
      offsetY: 4,
    },
  },

  siteSettings: {
    appName: 'Web Induksi PPG',
    appSubtitle: 'FITK UIN Jakarta • 2026',
    primaryColor: '#7C3AED',
    faviconUrl: '',
    faviconMode: 'link', // 'link' | 'upload'
    baReporterScheme: 'facilitator', // 'facilitator' | 'ketua_kelas' | 'both'
    baNumberFormat: '{{Nomor}}/BA/PPG-FITK/UINJKT/2026',
    verificationBaseUrl: '',
  },

  /** Map induksiId -> template kustom Berita Acara (jika followMaster === false) */
  baTemplatesByInduksi: {},

  /** Map induksiId -> participantId yang ditunjuk Admin sebagai Ketua Kelas */
  ketuaKelasByInduksi: {},

  wosConfig: {
    serviceName: 'Induksi PPG',
    baseUrl: 'https://portal-ppg.fitk-uinjkt.ac.id',
    endpointPath: '/api/wos/peserta?status=terverifikasi',
    mode: 'simulation', // 'simulation' | 'live'
    tokenHash: '',
    tokenPreview: '',
    tokenStatus: 'unconfigured', // 'unconfigured' | 'active' | 'revoked'
    tokenUpdatedAt: null,
    lastSyncAt: null,
    lastSyncCount: 0,
    totalRequests: 0,
    logs: [],
    stagingRows: [],
  },
};
