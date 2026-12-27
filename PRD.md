# Product Requirements Document (PRD)
## Web Induksi PPG — Sistem Manajemen Induksi, Absensi, Penugasan & Berita Acara

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | Web Induksi (Portal Induksi PPG Batch 1 2026 — FITK UIN Jakarta) |
| **Versi Dokumen** | 1.0.0 |
| **Tanggal** | 26 Desember 2026 |
| **Status** | Draft MVP + Interactive Local Preview |
| **Frontend Stack** | React.js (`.jsx`, tanpa TypeScript), Vite, Tailwind CSS v3, Framer Motion, Lucide React |
| **Backend & API** | Google Apps Script (Web App — `doGet` / `doPost`) |
| **Database & Storage** | Google Sheets (basis data relasional tabular) & Google Drive (penyimpanan file berstruktur folder otomatis) |
| **Repositori & Deployment** | GitHub → Cloudflare Pages / Workers Static Assets |
| **Arah Desain** | Clean, profesional, modern, responsif, komponen reusable, maksimal `rounded-2xl` |

---

## 1. Latar Belakang & Tujuan Produk

Pelaksanaan program **Induksi** melibatkan banyak peserta, fasilitator pendamping, dan admin penyelenggara. Pada proses manual, sering terjadi kendala seperti:
- Pencatatan kehadiran yang tersebar (daftar hadir kertas, formulir terpisah, atau rekap chat).
- Pengumpulan tugas peserta tidak seragam dan file menumpuk tanpa pengelompokan folder per sesi maupun per peserta.
- Pembuatan **Berita Acara** memakan waktu karena fasilitator harus menyalin ulang data sesi, daftar hadir, dan rekap tugas secara manual.
- Admin kesulitan mengatur skema absensi yang fleksibel (mandiri berbasis lokasi GPS vs. presensi langsung oleh fasilitator sesuai plotting).

**Tujuan Utama Produk:**
1. Menyediakan satu portal web terpadu yang rapi untuk **3 peran** (**Admin**, **Fasilitator**, **Peserta**).
2. Mengotomatiskan **struktur folder Google Drive** untuk setiap sesi Induksi, pengumpulan tugas per peserta, dan arsip Berita Acara.
3. Memberikan fleksibilitas kepada Admin untuk membuat **form penugasan dinamis** ala Google Form serta **template form Berita Acara** dengan *auto-fill* data operasional.
4. Menyediakan sistem **absensi dual-mode** (Mandiri dengan GPS & radius lokasi, atau Oleh Fasilitator berdasarkan plotting peserta).
5. Menggunakan infrastruktur berbiaya rendah dan mudah dipelihara (**Google Sheets + Google Drive + Apps Script + Cloudflare**).

---

## 2. Arsitektur Sistem & Tech Stack

### 2.1 Komponen Teknologi

| Lapisan | Teknologi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **UI Library** | React.js (`.jsx`) + Vite | Cepat, ekosistem matang, mudah dipelihara tanpa kompleksitas kompilasi TypeScript. |
| **Styling** | Tailwind CSS **v3** | Utilitas konsisten, responsif, kustomisasi tema mudah, batas sudut konsisten maksimal `rounded-2xl`. |
| **Animasi** | `framer-motion` | Transisi halaman, modal, tab `layoutId`, dan *micro-interactions* yang halus dan profesional. |
| **Ikonografi** | `lucide-react` | Set ikon vektor minimalis, tajam, dan seragam. |
| **Arsitektur UI** | Reusable Components | Komponen dasar terpusat (`Button`, `Card`, `Badge`, `Modal`, `DataTable`, `DynamicFormRenderer`, `FolderExplorer`, `StatCard`, dll.). |
| **Backend API** | Google Apps Script (GAS) | Serverless gratis, integrasi *native* dengan Google Sheets & Google Drive melalui `SpreadsheetApp` dan `DriveApp`. |
| **Database** | Google Sheets | Mudah diaudit, difilter, dan diekspor oleh staf administrasi akademik. |
| **File Storage** | Google Drive | Mendukung struktur folder bertingkat otomatis dan kontrol hak akses. |
| **Version Control** | GitHub | Kolaborasi kode, *branching*, dan pemicu CI/CD otomatis. |
| **Deployment** | Cloudflare (Pages / Workers Static Assets) | Distribusi CDN global super cepat, HTTPS otomatis, dan *zero-config* dari repositori GitHub. |

### 2.2 Diagram Arsitektur

```mermaid
flowchart LR
    User["Browser Pengguna (Admin / Fasilitator / Peserta)"]
    CF["Cloudflare CDN (React JSX + Tailwind v3)"]
    GAS["Google Apps Script Web App (API Router)"]
    Sheet["Google Sheets (Database Tabular)"]
    Drive["Google Drive (Folder Berstruktur Otomatis)"]
    GH["GitHub Repository (CI/CD)"]

    GH -->|"Auto Deploy Build"| CF
    User -->|"HTTPS Request"| CF
    CF -->|"REST-like JSON POST/GET"| GAS
    GAS -->|"Read / Write Rows"| Sheet
    GAS -->|"Create Folders & Upload Base64 Files"| Drive
```

### 2.3 Catatan Teknis Kritis Integrasi Frontend ↔ Apps Script
- Request `POST` dari React ke Google Apps Script menggunakan `Content-Type: text/plain;charset=utf-8` (dengan body string JSON) agar menghindari *CORS preflight (`OPTIONS`)* yang tidak didukung secara langsung oleh `doPost` GAS.
- Upload file dienkode menjadi **Base64** di sisi klien (dengan validasi tipe & ukuran maksimal per field, mis. 5–10 MB per file sebelum dikirim ke GAS). Untuk file yang sangat besar (>15 MB), di Fase 2 dapat ditambahkan mekanisme *resumable upload URL*.
- Konfigurasi endpoint disimpan di environment variable Vite: `VITE_GAS_WEBAPP_URL` dan flag `VITE_USE_MOCK=true` untuk pengembangan lokal tanpa koneksi GAS.

---

## 3. Peran Pengguna (Roles) & Matriks Hak Akses (RBAC)

| Kemampuan / Modul | Admin | Fasilitator | Peserta |
| :--- | :---: | :---: | :---: |
| Login dengan Nomor Akun & NIK | Opsional (Akun Admin) | Opsional (Akun Fasilitator) | **Wajib** |
| Membuat, membuka, menutup sesi Induksi | Ya | Tidak | Tidak |
| Memplotting Fasilitator ↔ Peserta | Ya | Lihat daftar bimbingan | Lihat fasilitatornya |
| Mengatur mode absensi (GPS vs Fasilitator) | Ya | Tidak | Tidak |
| Absensi mandiri via GPS | Tidak | Tidak | Ya (saat mode GPS) |
| Mengisi absensi peserta bimbingan | Ya (override) | Ya (saat mode Fasilitator) | Tidak |
| Membuat & mengedit form penugasan (ala Google Form) | Ya | Tidak | Tidak |
| Mengerjakan & mengunggah tugas | Tidak | Tidak | Ya |
| Melihat progres & menilai tugas peserta bimbingan | Ya (semua) | Ya (sesuai plotting) | Lihat nilai sendiri |
| Membuat template form Berita Acara | Ya | Tidak | Tidak |
| Mengisi & menerbitkan Berita Acara (auto-fill) | Ya | Ya | Tidak |
| Mengakses struktur folder administrasi Drive | Ya (root penuh) | Ya (sesi & bimbingan) | Folder tugas pribadi |

---

## 4. Kebutuhan Fungsional Detail

### 4.1 Autentikasi & Manajemen Akun
- **Login Peserta**:
  - Input: **Nomor Akun** (contoh: `2026010001`) dan **Password** berupa **NIK** (16 digit).
  - Validasi kecocokan terhadap sheet `Users` di Google Sheets (pada produksi, NIK disimpan dalam bentuk hash SHA-256 + salt atau diverifikasi di server GAS).
  - Tombol tampil/sembunyikan NIK dan pesan error yang jelas tanpa membocorkan apakah Nomor Akun atau NIK yang salah.
- **Login Fasilitator & Admin**:
  - Menggunakan Nomor Akun / Email institusi dan kata sandi / kode akses yang dikelola Admin.
- **Manajemen Sesi**:
  - GAS mengeluarkan token sesi sementara (disimpan di `CacheService` / sheet `Sessions`) dengan masa berlaku (mis. 8 jam).
  - Di mode preview lokal, tersedia *Role Switcher* cepat (Admin / Fasilitator / Peserta) dan form login simulasi untuk memudahkan uji alur kerja.

### 4.2 Modul Admin

#### A. Manajemen Akun Fasilitator
- Admin membuat akun Fasilitator dari nol (state awal sistem hanya memiliki 1 akun Admin utama).
- Atribut: Nomor Akun (mis. `FAS001`), Nama Lengkap & Gelar, Bidang/Program Studi, Email institusi, Password akses, dan status `AKTIF` / `NON-AKTIF`.
- Mendukung edit, nonaktifkan/aktifkan, hapus, dan tombol **Uji Login** langsung.

#### B. Integrasi Web Of Services (WOS) & Tarik Data Mahasiswa
Mengacu pada mekanisme **Web Of Services** di **Portal PPG Terintegrasi (Web Induk)**:
- Admin menerima **Service Token** berformat `WOS-<hex16>-<hex16>` yang hanya ditampilkan **1 kali** pada modal pembuatan token di Web Induk.
- **Keamanan Token**: Web Induksi **hanya menyimpan hash SHA-256** dan preview termasking (`WOS-b557••••••••4f34`) — token utuh tidak pernah disimpan di database/localStorage. Pada produksi GAS, token mentah disimpan di `Script Properties` (`WOS_SERVICE_TOKEN`) dan dipanggil melalui proxy server-side (`UrlFetchApp.fetch`) agar bebas CORS.
- Mendukung 2 mode operasional:
  1. **Mode Simulasi Web Induk** (untuk pengujian lokal end-to-end dengan modal 1-kali tampil token & respons JSON simulasi).
  2. **Mode Live API (Fetch / Proxy GAS)** untuk menarik data langsung dari endpoint `${BASE_URL}${ENDPOINT_PATH}`.
- Admin melihat **pratinjau tabel & JSON mentah**, mencentang mahasiswa yang akan diimpor, lalu menyimpannya ke database Peserta (`role: peserta`, `source: wos`).
- Seluruh aktivitas pembuatan/rotasi token, penonaktifan, dan permintaan tarik data tercatat di **Log Akses API** (`timestamp`, `method`, `endpoint`, `statusCode`, `recordsCount`, `message`).

#### C. Manajemen Sesi Induksi (CRUD & Status)
- Membuat sesi Induksi baru (mis. `Induksi 1 — Orientasi Pembelajaran PPG`, `Induksi 2 — Analisis Kasus`).
- Informasi sesi: kode, nama, deskripsi, tanggal & jam mulai/selesai, lokasi kegiatan, koordinat titik tengah GPS (`lat`, `lng`), radius toleransi (meter), status (`Draft`, `Dibuka`, `Ditutup`, `Selesai`).
- Saat sesi baru dibuat, sistem secara **otomatis memicu pembuatan folder berstruktur** di Google Drive dan menyimpan `drive_folder_id` ke Google Sheets.

#### B. Plotting Peserta & Fasilitator
- Admin dapat memasangkan satu **Fasilitator** dengan banyak **Peserta** untuk setiap sesi Induksi.
- Mendukung:
  - Pencarian cepat & filter peserta (belum terplotting / sudah terplotting / berdasarkan fasilitator).
  - Penugasan massal (pilih banyak peserta → plot ke fasilitator tujuan).
  - Pindah fasilitator (*reassign*) dengan riwayat audit.
  - Saat peserta diplotting ke sesi Induksi, folder pribadi peserta di dalam `Tugas Mahasiswa` otomatis dibuat (atau disiapkan saat upload pertama).

#### C. Pengaturan Mode Absensi (Per Sesi Induksi)
- Admin memilih salah satu mode aktif untuk setiap sesi:
  1. **Mandiri (GPS)**: Peserta menekan tombol absen sendiri dari perangkat masing-masing. Sistem mengambil geolokasi, menghitung jarak menggunakan rumus **Haversine**, mengecek apakah berada di dalam radius yang ditetapkan Admin, mencatat akurasi GPS, timestamp, dan catatan opsional.
  2. **Oleh Fasilitator**: Tombol absen mandiri dikunci bagi peserta (menampilkan info bahwa presensi dilakukan oleh fasilitator pendamping). Fasilitator membuka daftar peserta yang diplotting kepadanya dan menandai status kehadiran: `Hadir`, `Izin`, `Sakit`, atau `Alpha`.
- Pengaturan tambahan: batas waktu keterlambatan, wajib catatan saat Izin/Sakit, izinkan absen di luar radius dengan status *"Perlu Verifikasi"*.

#### D. Form Builder Penugasan (Ala Google Form)
Admin dapat membuat satu atau beberapa penugasan di dalam sebuah sesi Induksi dengan **pengaturan field yang kaya dan detail**:
- **Metadata Tugas**: Judul tugas, deskripsi/petunjuk, sesi induksi, batas waktu (*deadline*), bobot/skor maksimal (mis. 100), status (`Draft` / `Publikasikan` / `Tutup`), izinkan revisi/kirim ulang.
- **Tipe Pertanyaan / Field yang Didukung**:
  1. `short_text` — Jawaban singkat (teks satu baris, opsi min/max karakter).
  2. `paragraph` — Paragraf / uraian panjang (opsional batasan jumlah kata/karakter).
  3. `number` — Angka (min, max, satuan/unit, izinkan desimal).
  4. `radio` — Pilihan ganda (tambah/hapus/urutkan opsi).
  5. `checkbox` — Kotak centang multi-pilihan (min/max pilihan).
  6. `select` — Dropdown pilihan tunggal.
  7. `date` — Pemilih tanggal (dan opsi waktu).
  8. `url` — Tautan / URL (validasi format `https://`, mis. link video/Portofolio).
  9. `scale` — Skala linier (mis. 1–5 atau 1–10 dengan label kiri & kanan).
  10. `file_upload` — Unggah file ke Google Drive (pengaturan ekstensi yang diizinkan: `pdf`, `docx`, `xlsx`, `jpg/png`, `mp4`, dll.; batas ukuran MB; jumlah maksimal file).
- **Pengaturan Per Field**: Label, deskripsi bantuan (*helper text*), placeholder, wajib diisi (`required`), pindah urutan (naik/turun), duplikasi field, hapus field.
- **Live Preview**: Admin dapat langsung melihat tampilan form persis seperti yang dilihat peserta sebelum dipublikasikan.

#### E. Template & Pengaturan Form Berita Acara
- Admin **tidak perlu mengetik Berita Acara satu per satu**. Admin hanya menyiapkan **template & struktur form Berita Acara** berisi:
  - Kop/Header dokumen (nama institusi, fakultas, program, judul dokumen).
  - Daftar **variable auto-fill** yang otomatis terisi saat fasilitator membuka form:
    - `{{nama_induksi}}`
    - `{{tanggal_pelaksanaan}}`
    - `{{waktu_mulai}}` – `{{waktu_selesai}}`
    - `{{nama_fasilitator}}`
    - `{{total_peserta}}`
    - `{{jumlah_hadir}}`, `{{jumlah_izin}}`, `{{jumlah_sakit}}`, `{{jumlah_alpha}}`
    - `{{daftar_peserta_hadir}}`
    - `{{rekap_tugas_terkumpul}}`
  - Field tambahan yang diisi manual oleh Fasilitator (contoh: ringkasan materi, kendala teknis/akademik, rekomendasi tindak lanjut, tautan dokumentasi, tanda tangan/persetujuan digital).
  - Kalimat penutup / klausul pengesahan dokumen.

#### F. Explorer Folder Administrasi
- Tampilan pohon/breadcrumb folder yang mencerminkan langsung isi Google Drive:
  - Navigasi antar sesi Induksi → sub-folder (`01_Administrasi_&_Plotting`, `02_Absensi`, `03_Tugas_Mahasiswa`, `04_Berita_Acara`, `05_Lampiran_&_Dokumentasi`) → folder per nama peserta → daftar file dengan metadata ukuran, waktu unggah, dan tautan Drive.

---

### 4.3 Modul Fasilitator

#### A. Dashboard & Monitoring Progres Bimbingan
- Ringkasan KPI khusus peserta yang **diplotting** kepadanya: Total Peserta, % Kehadiran, Tugas Terkumpul, Tugas Belum Dinilai, Status Berita Acara.
- Tabel progres peserta dengan bilah progres (*progress bar*): menampilkan status absensi, jumlah tugas terkumpul dari total tugas (mis. `2/2`), rata-rata nilai sementara, dan akses cepat ke folder Drive peserta tersebut.

#### B. Presensi Peserta Bimbingan
- Jika Admin mengatur mode **Oleh Fasilitator**: Fasilitator dapat mencentang/mengubah status kehadiran per peserta (`Hadir`, `Izin`, `Sakit`, `Alpha`), tombol cepat *"Tandai Semua Hadir"*, tambah catatan per peserta, lalu simpan.
- Jika Admin mengatur mode **Mandiri (GPS)**: Fasilitator melihat rekap hasil absen GPS peserta bimbingannya (status, jam, jarak meter dari titik lokasi, indikator dalam/luar radius, dan link peta koordinat).

#### C. Pemeriksaan & Penilaian Tugas
- Daftar pengumpulan tugas difilter berdasarkan sesi Induksi, jenis penugasan, dan status (`Belum Dinilai`, `Sudah Dinilai`, `Perlu Revisi`, `Belum Mengumpulkan`).
- Panel detail pengumpulan menampilkan:
  - Seluruh jawaban peserta dari form dinamis.
  - Daftar file lampiran yang tersimpan di folder Drive peserta (`[Induksi] / 03_Tugas_Mahasiswa / [Nama Peserta]`) beserta tombol buka/pratinjau.
  - Form penilaian: input skor (0–skor maksimal), status penilaian (`Dinilai` / `Perlu Revisi`), catatan umpan balik (*feedback*) konstruktif.

#### D. Generator Berita Acara (Auto-Fill)
- Fasilitator mengklik tombol **"Buat Berita Acara"** pada sesi Induksi.
- Sistem langsung membuka form sesuai **template Admin** di mana seluruh data operasional (sesi, tanggal, nama fasilitator, jumlah hadir/izin/sakit/alpha, daftar nama peserta, dan ringkasan progres tugas) **sudah terisi otomatis**.
- Fasilitator hanya melengkapi bagian naratif (ringkasan pelaksanaan, kendala, tindak lanjut) dan melakukan konfirmasi tanda tangan/pengesahan.
- Setelah disimpan:
  - Rekaman masuk ke sheet `BeritaAcara`.
  - Dokumen siap **dicetak / disimpan sebagai PDF** (dengan tampilan cetak surat resmi yang rapi) dan diarsipkan otomatis ke folder `04_Berita_Acara` di Google Drive.

---

### 4.4 Modul Peserta

#### A. Beranda Peserta
- Sapaan personal (Nama, Nomor Akun, Kelompok Fasilitator Pendamping).
- Ringkasan progres pribadi: Status kehadiran tiap sesi, jumlah tugas selesai, dan rata-rata nilai yang sudah dipublikasikan.
- Akses cepat ke folder arsip tugas pribadi.

#### B. Absensi Mandiri (GPS)
- Saat Admin mengaktifkan mode **Mandiri (GPS)**:
  - Tombol **"Ambil Lokasi & Check-In"** yang memanggil Geolocation API browser (dengan fallback simulasi lokasi di mode preview lokal untuk pengujian).
  - Menampilkan koordinat (`lat`, `lng`), akurasi meter, jarak ke lokasi sesi (dihitung dengan Haversine), status (`Dalam Radius` / `Di Luar Radius`), dan kolom catatan opsional.
  - Setelah absen, tampil kartu bukti kehadiran beserta waktu & koordinat yang tercatat.
- Saat Admin mengaktifkan mode **Oleh Fasilitator**:
  - Menampilkan informasi jelas bahwa presensi pada sesi ini dilakukan oleh fasilitator pendamping beserta status kehadiran terbaru peserta (apabila sudah diisi fasilitator).

#### C. Pengerjaan & Pengumpulan Penugasan
- Daftar tugas aktif untuk sesi Induksi yang diikuti peserta beserta tenggat waktu, bobot, dan badge status (`Belum Dikerjakan`, `Terkumpul`, `Perlu Revisi`, `Dinilai`).
- Form pengumpulan dirender secara dinamis dari skema JSON buatan Admin (teks, paragraf, angka, pilihan ganda, checkbox, dropdown, tanggal, URL, skala, upload file).
- Validasi sisi klien sebelum pengiriman: field wajib, format angka/URL, serta tipe & ukuran file.
- Indikator jelas lokasi penyimpanan otomatis: `Induksi X / 03_Tugas_Mahasiswa / [Nomor Akun - Nama Peserta]`.
- Setelah dinilai fasilitator, peserta dapat melihat **nilai dan catatan feedback** serta mengunggah ulang jika berstatus `Perlu Revisi`.

---

## 5. Struktur Folder Administrasi Google Drive (Otomatis)

Setiap kegiatan dan file administrasi dikelompokkan secara otomatis dan konsisten:

```text
Web Induksi PPG FITK 2026/                    (Root Folder ID disimpan di Script Properties)
├── Induksi 1 - Orientasi & Kurikulum/        (Otomatis dibuat saat Admin buat sesi)
│   ├── 01_Administrasi_&_Plotting/           (Data plotting, jadwal, SK/undangan)
│   ├── 02_Absensi/                           (Rekap PDF/CSV presensi per sesi)
│   ├── 03_Tugas_Mahasiswa/
│   │   ├── 2026010001 - Aulia Rahmawati/     (Otomatis dibuat per peserta)
│   │   │   ├── TGS1_Refleksi_Orientasi.pdf
│   │   │   └── TGS2_Rencana_Belajar.docx
│   │   ├── 2026010002 - Budi Santoso/
│   │   └── 2026010003 - Citra Dewi Lestari/
│   ├── 04_Berita_Acara/
│   │   └── BA_Induksi1_Dr_Hendra_2026-12-26.pdf
│   └── 05_Lampiran_&_Dokumentasi/
└── Induksi 2 - Studi Kasus Pembelajaran/
    ├── 01_Administrasi_&_Plotting/
    ├── 02_Absensi/
    ├── 03_Tugas_Mahasiswa/
    ├── 04_Berita_Acara/
    └── 05_Lampiran_&_Dokumentasi/
```

**Konvensi Penamaan File Otomatis:**
- Tugas peserta: `[KodeTugas]_[NomorAkun]_[SlugNamaPeserta]_[Timestamp].[ext]`
- Berita Acara: `BA_[KodeInduksi]_[SlugFasilitator]_[YYYY-MM-DD].pdf`
- Rekap Absensi: `ABS_[KodeInduksi]_[YYYY-MM-DD].csv`

---

## 6. Skema Database Google Sheets

Satu Spreadsheet utama (`DB_Web_Induksi_PPG_2026`) berisi 8 tab (*sheet*):

| Nama Sheet | Kolom Utama | Keterangan |
| :--- | :--- | :--- |
| `WosConfig` | `id`, `service_name`, `base_url`, `endpoint_path`, `token_hash`, `token_preview`, `token_status`, `last_sync_at`, `last_sync_count` | Konfigurasi integrasi Web Of Services Web Induk (hanya menyimpan hash SHA-256). |
| `WosLogs` | `id`, `timestamp`, `method`, `endpoint`, `status_code`, `records_count`, `message` | Log audit akses & sinkronisasi API Web Of Services. |
| `Users` | `id`, `account_no`, `password_hash`, `nik_last4`, `full_name`, `role`, `email`, `phone`, `prodi`, `source`, `is_active`, `created_at` | Data Admin, Fasilitator, dan Peserta (sumber `wos` atau `manual`). `password_hash` menyimpan hash NIK (untuk peserta). |
| `Induksi` | `id`, `code`, `title`, `description`, `start_at`, `end_at`, `location_name`, `lat`, `lng`, `radius_m`, `attendance_mode`, `status`, `drive_folder_id`, `tasks_folder_id`, `ba_folder_id`, `created_by` | Master sesi Induksi & pengaturan mode absensi (`gps` atau `facilitator`). |
| `Plotting` | `id`, `induksi_id`, `facilitator_id`, `participant_id`, `participant_folder_id`, `assigned_at`, `assigned_by` | Relasi penugasan peserta ke fasilitator pada masing-masing sesi. |
| `Attendance` | `id`, `induksi_id`, `participant_id`, `mode`, `status`, `recorded_by`, `lat`, `lng`, `accuracy_m`, `distance_m`, `is_within_radius`, `note`, `recorded_at` | Log absensi GPS mandiri maupun absensi oleh fasilitator. |
| `Assignments` | `id`, `induksi_id`, `code`, `title`, `description`, `due_at`, `max_score`, `allow_revision`, `status`, `fields_json`, `created_at`, `updated_at` | Definisi penugasan dan skema JSON field dinamis (ala Google Form). |
| `Submissions` | `id`, `assignment_id`, `induksi_id`, `participant_id`, `answers_json`, `files_json`, `status`, `score`, `feedback`, `graded_by`, `graded_at`, `submitted_at`, `version` | Jawaban peserta, metadata tautan file Drive, status, nilai & feedback. |
| `BATemplates` | `id`, `title`, `header_instansi`, `header_fakultas`, `doc_prefix`, `closing_text`, `extra_fields_json`, `updated_by`, `updated_at` | Template tunggal/multi form Berita Acara yang disusun Admin. |
| `BeritaAcara` | `id`, `template_id`, `induksi_id`, `facilitator_id`, `doc_number`, `autofill_snapshot_json`, `manual_fields_json`, `status`, `drive_file_id`, `drive_url`, `signed_at` | Arsip Berita Acara yang telah diterbitkan oleh Fasilitator. |

---

## 7. Kontrak API Google Apps Script (`Code.gs`)

Semua komunikasi menggunakan HTTP `POST` ke URL Web App GAS dengan payload JSON `{ action, token, payload }`:

| Action | Role | Fungsi |
| :--- | :--- | :--- |
| `auth.login` | Public | Verifikasi Nomor Akun + NIK/Password, kembalikan profil & token sesi. |
| `induksi.list` | All | Ambil daftar sesi sesuai hak akses peran. |
| `induksi.save` | Admin | Buat/update sesi Induksi dan otomatis buat struktur folder Drive. |
| `plotting.save` | Admin | Tambah/ubah plotting fasilitator ↔ peserta & buat folder peserta. |
| `attendance.checkinGps` | Peserta | Validasi koordinat Haversine & simpan absen GPS. |
| `attendance.markBatch` | Fasilitator/Admin | Simpan absensi banyak peserta sekaligus oleh fasilitator. |
| `assignment.save` | Admin | Simpan/publikasikan tugas beserta `fields_json`. |
| `submission.submit` | Peserta | Simpan jawaban form + unggah file Base64 ke folder peserta di Drive. |
| `submission.grade` | Fasilitator/Admin | Simpan skor, status revisi, dan umpan balik penilaian. |
| `ba.saveTemplate` | Admin | Simpan konfigurasi template & field tambahan Berita Acara. |
| `ba.generate` | Fasilitator/Admin | Simpan Berita Acara + *snapshot auto-fill* & render PDF ke folder `04_Berita_Acara`. |
| `drive.listTree` | All (Scoped) | Ambil metadata struktur folder sesuai izin peran. |

**Format Respons Standar:**
```json
{
  "ok": true,
  "message": "Data berhasil disimpan",
  "data": { ... },
  "timestamp": "2026-12-26T10:30:00.000Z"
}
```

---

## 8. Standar Desain & UI/UX

- **Gaya Visual**: Clean, profesional, modern, institusional akademik (nuansa *emerald* terukur + netral *slate*).
- **Batas Sudut (Strict Rule)**: Maksimal `rounded-2xl` untuk kartu besar, modal, dan kontainer utama; `rounded-xl` untuk tombol, input, badge container, dan item navigasi; `rounded-lg` untuk elemen kompak. Tidak menggunakan `rounded-3xl`.
- **Tipografi**: `Plus Jakarta Sans` atau `Inter` untuk keterbacaan tabel dan formulir data yang tinggi, `tabular-nums` untuk angka skor, jarak GPS, dan metrik.
- **Responsif**:
  - Desktop (`>= 1024px`): Sidebar tetap di kiri + header kontekstual + grid kartu & tabel lega.
  - Tablet & Mobile (`< 1024px`): Drawer navigasi geser, tabel dapat digulir horizontal, tombol aksi ramah sentuhan (min. tinggi `40px`).
- **Animasi (`framer-motion`)**:
  - Transisi halaman & perpindahan tab menggunakan `AnimatePresence` + `layoutId`.
  - Kartu metrik masuk bertahap (*staggered fade-up* ringan, durasi `< 0.35s`).
  - Modal dan toast muncul dengan kurva *spring* halus tanpa terasa berlebihan.
- **Komponen Reusable Utama**:
  - `Button`, `Card`, `Badge`, `Modal`, `StatCard`, `EmptyState`, `ToastProvider`, `RoleBadge`, `ProgressBar`, `FolderTreeExplorer`, `DynamicFormRenderer`, `BeritaAcaraPrintable`.

---

## 9. Deployment (GitHub → Cloudflare)

1. **Inisialisasi Repositori GitHub**:
   - Push seluruh source code React (`.jsx`) ke repositori GitHub.
   - Jangan pernah commit file `.env` yang berisi secret; sertakan `.env.example`.
2. **Setup Google Sheets, Drive & Apps Script**:
   - Buat Spreadsheet baru & folder root Drive.
   - Paste kode dari `gas/Code.gs` ke editor Apps Script (`Extensions → Apps Script`).
   - Atur `Script Properties`: `SPREADSHEET_ID` dan `ROOT_FOLDER_ID`.
   - Deploy sebagai **Web App** (*Execute as: Me*, *Who has access: Anyone*), lalu salin URL Web App.
3. **Deploy ke Cloudflare Pages / Workers Static Assets**:
   - Hubungkan repositori GitHub ke dashboard Cloudflare.
   - Build command: `npm run build`
   - Output directory: `dist`
   - Tambahkan environment variable:
     - `VITE_GAS_WEBAPP_URL` = URL Web App Apps Script
     - `VITE_USE_MOCK` = `false` (atau `true` untuk demo statis)
   - Tambahkan `public/_redirects` berisi `/* /index.html 200` (jika menggunakan routing SPA) atau konfigurasi *single-page-application* di Cloudflare.

---

## 10. Kebutuhan Non-Fungsional & Mitigasi Risiko

| Aspek | Target / Mitigasi |
| :--- | :--- |
| **Performa Frontend** | Bundle awal ringan, *lazy rendering* pada modal/panel berat, skor Lighthouse Performance >= 90. |
| **Batas Kuota Apps Script** | Caching daftar user/sesi dengan `CacheService` (5–10 menit) dan batch read/write `getValues()` / `setValues()` (hindari loop per baris). |
| **Keamanan Data Pribadi (NIK)** | Jangan pernah mengembalikan nilai NIK mentah dari API ke frontend; simpan hash SHA-256 + salt di sheet `Users` pada produksi. |
| **Integritas Upload File** | Validasi ekstensi dan ukuran maksimal file di frontend maupun backend GAS; cek kuota penyimpanan Google Drive secara berkala. |
| **Akurasi GPS** | Tangani kasus izin lokasi ditolak, GPS tidak akurat (>100m), atau akses non-HTTPS; sediakan opsi catatan + review fasilitator. |

---

## 11. Roadmap Pengembangan

- **Tahap 1 — MVP & Local Preview (Saat Ini)**:
  - Autentikasi simulasi + 3 peran penuh (Admin, Fasilitator, Peserta).
  - Manajemen sesi Induksi, Plotting, Dual-Mode Absensi (GPS & Fasilitator).
  - Dynamic Form Builder Penugasan (10 tipe field) & Form Renderer.
  - Penilaian tugas + progres peserta bimbingan.
  - Template Berita Acara + Generator Auto-Fill + Preview/Cetak PDF.
  - Visualisasi Explorer Struktur Folder Drive otomatis.
- **Tahap 2 — Koneksi Live Google Ecosystem**:
  - Aktifkan integrasi penuh `gas/Code.gs` ke Google Sheets & Drive sungguhan.
  - Export otomatis rekap nilai & absensi ke CSV/PDF ke folder Drive masing-masing sesi.
  - Pembuatan PDF Berita Acara langsung di server GAS (`DocumentApp` / HTML-to-PDF).
- **Tahap 3 — Peningkatan Lanjutan**:
  - Import massal data peserta & plotting dari file Excel/CSV.
  - Notifikasi otomatis email / pengingat tenggat tugas.
  - QR Code check-in pelengkap GPS & log audit aktivitas Admin.
  - Sertifikat / rekap akhir otomatis untuk peserta yang lulus seluruh rangkaian Induksi.

---

## 12. Kriteria Penerimaan (Acceptance Criteria)

- [x] Aplikasi menggunakan **React.js format `.jsx`** (tanpa `.tsx`), **Tailwind CSS v3**, **Framer Motion**, dan **Lucide React**.
- [x] Seluruh sudut komponen UI maksimal `rounded-2xl` dan responsif di desktop maupun mobile.
- [x] Peserta dapat masuk dengan **Nomor Akun & NIK** (di preview tersedia kredensial contoh & quick role switch).
- [x] Admin dapat membuat/membuka sesi Induksi, mengatur mode absensi (**Mandiri GPS** vs **Oleh Fasilitator**), serta memplotting peserta ke fasilitator.
- [x] Admin dapat membuat/mengedit **form penugasan dinamis** (teks, paragraf, angka, upload, radio, checkbox, dropdown, tanggal, URL, skala).
- [x] Peserta dapat melakukan absen GPS (dengan kalkulasi jarak Haversine) dan mengumpulkan penugasan sesuai form dinamis Admin.
- [x] Fasilitator dapat melihat peserta plottingannya, melakukan absensi (saat mode fasilitator aktif), memantau progres, dan menilai tugas peserta.
- [x] Admin dapat mengatur **template form Berita Acara** dan Fasilitator dapat mengklik untuk membuka form yang **otomatis terisi** serta mencetaknya.
- [x] Semua data & pengumpulan tugas divisualisasikan rapi dalam hierarki folder (`Induksi / 03_Tugas_Mahasiswa / [Nama Peserta]`).
