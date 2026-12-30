import React, { useState } from 'react';
import {
  Palette,
  Image as ImageIcon,
  UploadCloud,
  Link2,
  RotateCcw,
  Save,
  Check,
  GraduationCap,
  UserCheck,
  Users,
  FileText,
  Download,
  DatabaseBackup,
  AlertTriangle,
  Lock,
  Power,
  Wrench,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { THEME_PRESETS } from '../../utils/theme.js';
import { formatDateTimeID } from '../../utils/geo.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Modal } from '../../components/ui/Modal.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function AdminSettings() {
  const {
    data,
    updateSiteSettings,
    lastBackupAt,
    exportBackupJson,
    restoreBackupJson,
    resetDemoData,
    pushToast,
  } = useApp();
  const current = data.siteSettings || {};
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const [appName, setAppName] = useState(current.appName || 'Web Induksi PPG');
  const [appSubtitle, setAppSubtitle] = useState(
    current.appSubtitle || 'FITK UIN Jakarta • 2026'
  );
  const [primaryColor, setPrimaryColor] = useState(current.primaryColor || '#7C3AED');
  const [faviconMode, setFaviconMode] = useState(current.faviconMode || 'link');
  const [faviconUrl, setFaviconUrl] = useState(current.faviconUrl || '');
  const [baReporterScheme, setBaReporterScheme] = useState(
    current.baReporterScheme || 'facilitator'
  );
  const [baNumberFormat, setBaNumberFormat] = useState(
    current.baNumberFormat || '{{Nomor}}/BA/PPG-FITK/UINJKT/2026'
  );
  const [verificationBaseUrl, setVerificationBaseUrl] = useState(
    current.verificationBaseUrl || ''
  );
  const [siteActive, setSiteActive] = useState(current.siteActive !== false);
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    current.maintenanceMessage ||
      'Sistem sedang dalam pemeliharaan & uji coba pembaruan. Silakan kembali beberapa saat lagi.'
  );

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      pushToast('Ukuran favicon maksimal 500 KB agar penyimpanan tetap ringan.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setFaviconUrl(dataUrl);
      updateSiteSettings(
        { faviconUrl: dataUrl, faviconMode: 'upload' },
        'Favicon berhasil diunggah & langsung diterapkan ke tab browser.'
      );
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplyColor = (hex) => {
    setPrimaryColor(hex);
    updateSiteSettings({ primaryColor: hex }, `Warna tema diubah ke ${hex}.`);
  };

  const handleSaveAll = () => {
    updateSiteSettings(
      {
        appName: appName.trim() || 'Web Induksi PPG',
        appSubtitle: appSubtitle.trim() || 'FITK UIN Jakarta • 2026',
        primaryColor,
        faviconUrl: faviconUrl.trim(),
        faviconMode,
        baReporterScheme,
        baNumberFormat: baNumberFormat.trim() || '{{Nomor}}/BA/PPG-FITK/UINJKT/2026',
        verificationBaseUrl: verificationBaseUrl.trim(),
        siteActive,
        maintenanceMessage: maintenanceMessage.trim(),
      },
      'Seluruh pengaturan tampilan, status website & favicon berhasil disimpan!'
    );
  };

  const handleSaveMaintenance = (nextActive) => {
    setSiteActive(nextActive);
    updateSiteSettings(
      {
        siteActive: nextActive,
        maintenanceMessage: maintenanceMessage.trim(),
      },
      nextActive
        ? 'Website berhasil DIAKTIFKAN kembali untuk seluruh pengguna.'
        : 'Website DINONAKTIFKAN (Mode Maintenance). Akses uji coba tersedia di /dev.'
    );
  };

  const handleResetFavicon = () => {
    setFaviconUrl('');
    updateSiteSettings({ faviconUrl: '', faviconMode: 'link' }, 'Favicon dikembalikan ke default.');
  };

  const handleRestoreFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.data || !Array.isArray(parsed.data.users)) {
        pushToast('File tidak valid. Pastikan memilih file Backup_Web_Induksi_*.json.', 'warning');
      } else {
        setRestorePreview(parsed);
        setRestoreFileName(file.name);
      }
    } catch {
      pushToast('Gagal membaca file JSON backup.', 'warning');
    }
    e.target.value = '';
  };

  const handleConfirmReset = () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    const ok = resetDemoData();
    if (ok) {
      setResetModalOpen(false);
      setResetConfirmText('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Pengaturan Tampilan &amp; Branding</h2>
          <p className="text-sm text-slate-500">
            Sesuaikan warna utama aplikasi (custom hex) serta atur favicon melalui upload file atau link URL.
          </p>
        </div>
        <Button icon={Save} onClick={handleSaveAll}>
          Simpan Pengaturan
        </Button>
      </div>

      {/* Status Aktif / Non-Aktif Website & Akses /dev */}
      <Card
        className={`space-y-4 border-2 ${
          siteActive ? 'border-brand-200/80' : 'border-amber-300 bg-amber-50/30'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                siteActive
                  ? 'bg-brand-100 text-brand-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <Power className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Status Website (Aktif / Non-Aktif)
                </h3>
                <Badge tone={siteActive ? 'brand' : 'warning'}>
                  {siteActive ? 'WEBSITE AKTIF (PUBLIK)' : 'NON-AKTIF (MODE MAINTENANCE)'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Saat dinonaktifkan, pengguna umum (Dosen &amp; Mahasiswa) melihat halaman keterangan
                maintenance. Anda tetap dapat mengakses &amp; menguji database yang sama melalui{' '}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-slate-800">
                  /dev
                </code>
                .
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/dev"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" />
              Buka /dev
              <ExternalLink className="w-3 h-3" />
            </a>
            {siteActive ? (
              <Button
                size="sm"
                variant="danger"
                icon={Power}
                onClick={() => handleSaveMaintenance(false)}
              >
                Non-Aktifkan Website
              </Button>
            ) : (
              <Button
                size="sm"
                icon={Power}
                onClick={() => handleSaveMaintenance(true)}
              >
                Aktifkan Website
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-700">
            Keterangan / Pesan yang Ditampilkan Saat Website Non-Aktif
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              rows={2}
              placeholder="Contoh: Sistem sedang dalam pemeliharaan & uji coba. Silakan kembali pukul 22.00 WIB."
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              className={`${inputCls} flex-1`}
            />
            <Button
              size="sm"
              variant="secondary"
              icon={Save}
              className="sm:self-end shrink-0"
              onClick={() => handleSaveMaintenance(siteActive)}
            >
              Simpan Keterangan
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Color Customizer & Identity */}
        <div className="xl:col-span-7 space-y-6">
          <Card className="space-y-5">
            <CardHeader
              title="Custom Warna Tema Aplikasi"
              description="Perubahan warna langsung diterapkan ke sidebar, hero banner, tombol, badge, grafik, dan canvas."
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {THEME_PRESETS.map((preset) => {
                const active = primaryColor.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => handleApplyColor(preset.hex)}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                      active
                        ? 'border-brand-600 bg-brand-50/70 shadow-card'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-white shadow-card"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {active ? <Check className="w-4 h-4" /> : null}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{preset.name}</p>
                      <p className="text-[11px] font-mono text-slate-400">{preset.hex}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-12 h-12 rounded-xl border border-slate-200 cursor-pointer bg-white p-1"
                  aria-label="Pilih warna bebas"
                />
                <div>
                  <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-brand-600" />
                    Warna Bebas (Custom Hex)
                  </p>
                  <p className="text-[11px] text-slate-500">Pilih warna apa saja sesuai identitas institusi.</p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:ml-auto">
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-28 h-10 px-3 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold uppercase"
                />
                <Button size="sm" onClick={() => handleApplyColor(primaryColor)}>
                  Terapkan
                </Button>
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <CardHeader
              title="Skema Penugasan Berita Acara"
              description="Tentukan peran yang bertanggung jawab mengisi & menerbitkan Berita Acara setiap sesi Induksi."
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  key: 'facilitator',
                  title: 'Oleh Fasilitator',
                  desc: 'Fasilitator pendamping membuat BA dari data plotting.',
                  icon: UserCheck,
                },
                {
                  key: 'ketua_kelas',
                  title: 'Oleh Ketua Kelas',
                  desc: 'Peserta yang ditunjuk sebagai Ketua Kelas membuat BA.',
                  icon: GraduationCap,
                },
                {
                  key: 'both',
                  title: 'Keduanya',
                  desc: 'Baik Dosen maupun Ketua Kelas dapat membuat BA.',
                  icon: Users,
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = baReporterScheme === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setBaReporterScheme(opt.key);
                      updateSiteSettings(
                        { baReporterScheme: opt.key },
                        `Skema Berita Acara ditetapkan: ${opt.title}.`
                      );
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all space-y-2 ${
                      active
                        ? 'border-brand-600 bg-brand-50/70 shadow-card'
                        : 'border-slate-200 bg-white hover:border-brand-300'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">{opt.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-600 shrink-0" />
              Untuk menunjuk <strong>Ketua Kelas</strong> pada suatu sesi, buka menu{' '}
              <strong>Plotting Peserta</strong> dan klik tombol <strong>Jadikan Ketua Kelas</strong>.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600">
                  Format Nomor Surat (<code className="font-mono">{'{{Nomor}}'}</code>)
                </label>
                <input
                  type="text"
                  value={baNumberFormat}
                  onChange={(e) => setBaNumberFormat(e.target.value)}
                  placeholder="{{Nomor}}/BA/PPG-FITK/UINJKT/2026"
                  className={`${inputCls} font-mono text-xs`}
                />
                <p className="text-[11px] text-slate-500">
                  Contoh hasil urutan ke-1:{' '}
                  <span className="font-mono font-bold text-brand-700">
                    {baNumberFormat.replace(/\{\{\s*nomor\s*\}\}/gi, '001')}
                  </span>
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600">
                  URL Laman Keabsahan Dokumen (QR Code)
                </label>
                <input
                  type="url"
                  value={verificationBaseUrl}
                  onChange={(e) => setVerificationBaseUrl(e.target.value)}
                  placeholder="Kosongkan untuk gunakan URL portal ini (?verify=...)"
                  className={`${inputCls} font-mono text-xs`}
                />
                <p className="text-[11px] text-slate-500">
                  Tujuan QR Code saat dipindai (otomatis terlampir parameter nomor surat).
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <CardHeader
              title="Identitas Portal"
              description="Tampil pada judul tab browser, halaman login, dan logo sidebar."
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600">Nama Aplikasi</label>
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600">Sub-judul / Instansi</label>
                <input
                  type="text"
                  value={appSubtitle}
                  onChange={(e) => setAppSubtitle(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </Card>
        </div>

        {/* Right: Favicon Upload / Link */}
        <Card className="xl:col-span-5 space-y-5">
          <CardHeader
            title="Pengaturan Favicon & Logo"
            description="Upload file gambar atau tempel link URL untuk ikon tab browser dan logo sidebar."
            action={
              faviconUrl ? (
                <Button variant="ghost" size="sm" icon={RotateCcw} onClick={handleResetFavicon}>
                  Default
                </Button>
              ) : null
            }
          />

          {/* Simulated Browser Tab Preview */}
          <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200/80 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Preview Tab Browser &amp; Logo Sidebar
            </p>
            <div className="bg-white rounded-xl border border-slate-200 shadow-card px-3.5 py-2.5 flex items-center gap-2.5 max-w-[260px]">
              {faviconUrl ? (
                <img
                  src={faviconUrl}
                  alt="Preview Favicon"
                  className="w-5 h-5 rounded-lg object-cover border border-slate-100 shrink-0"
                />
              ) : (
                <span className="w-5 h-5 rounded-lg bg-brand-600 text-white flex items-center justify-center shrink-0">
                  <GraduationCap className="w-3.5 h-3.5" />
                </span>
              )}
              <span className="text-xs font-bold text-slate-800 truncate">
                {appName || 'Web Induksi PPG'}
              </span>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="inline-flex w-full p-1 rounded-xl bg-slate-100 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setFaviconMode('upload')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                faviconMode === 'upload'
                  ? 'bg-white text-brand-700 shadow-card'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setFaviconMode('link')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                faviconMode === 'link'
                  ? 'bg-white text-brand-700 shadow-card'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Link URL
            </button>
          </div>

          {faviconMode === 'upload' ? (
            <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 hover:bg-brand-50/40 hover:border-brand-400 transition-colors cursor-pointer text-center">
              <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-brand-600 shadow-card">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">Pilih file gambar favicon</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  PNG, SVG, ICO, atau WEBP • Maks. 500 KB
                </p>
              </div>
              <input
                type="file"
                accept=".png,.svg,.ico,.webp,.jpg,.jpeg,image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          ) : (
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-600">URL Gambar Favicon</label>
              <input
                type="url"
                value={faviconUrl.startsWith('data:') ? '' : faviconUrl}
                onChange={(e) => setFaviconUrl(e.target.value)}
                placeholder="https://contoh.ac.id/logo-uin.png"
                className={inputCls}
              />
              <p className="text-[11px] text-slate-500">
                Tempel tautan langsung ke file gambar `.png`, `.svg`, atau `.ico`. Klik{' '}
                <strong>Simpan Pengaturan</strong> untuk menerapkan.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <Badge tone={faviconUrl ? 'brand' : 'neutral'}>
              {faviconUrl ? 'Favicon Kustom Aktif' : 'Menggunakan Default'}
            </Badge>
            <Button size="sm" variant="soft" onClick={handleSaveAll}>
              Terapkan
            </Button>
          </div>
        </Card>
      </div>

      {/* Backup, Restore & Reset Data */}
      <Card className="space-y-5 border-slate-200">
        <CardHeader
          title="Backup, Restore & Reset Data Sistem"
          subtitle="Amankan seluruh data portal ke file JSON sebelum melakukan perubahan besar atau reset."
          icon={DatabaseBackup}
          action={
            lastBackupAt ? (
              <Badge tone="brand">
                Backup Terakhir: {formatDateTimeID(lastBackupAt)}
              </Badge>
            ) : (
              <Badge tone="warning">Belum Ada Backup</Badge>
            )
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Backup */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-sm font-extrabold text-slate-900">1. Backup Data (.json)</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Unduh salinan lengkap data Fasilitator, Peserta, Sesi Induksi, Plotting, Presensi,
                Tugas, Nilai, dan Berita Acara.
              </p>
            </div>
            <Button icon={Download} onClick={exportBackupJson} className="w-full">
              Unduh Backup Sekarang
            </Button>
          </div>

          {/* Restore */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-sm font-extrabold text-slate-900">2. Restore Data (.json)</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pulihkan data portal dari file <code className="text-[11px]">Backup_Web_Induksi_*.json</code>{' '}
                yang pernah Anda unduh sebelumnya.
              </p>
            </div>
            <label className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-brand-200 bg-white text-brand-700 text-xs font-bold hover:bg-brand-50 cursor-pointer transition-colors w-full">
              <UploadCloud className="w-4 h-4" />
              Pilih File Backup (.json)
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFileChange}
                className="hidden"
              />
            </label>
          </div>

          {/* Reset (Terkunci sebelum backup) */}
          <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/40 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-rose-900">3. Reset Data</p>
                {!lastBackupAt ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800">
                    <Lock className="w-3 h-3" />
                    Terkunci
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-rose-800/90 leading-relaxed">
                Mengosongkan seluruh data transaksi &amp; akun (tersisa akun Admin).{' '}
                <strong>Tidak dapat dilakukan sebelum Backup Data diunduh.</strong>
              </p>
            </div>
            <Button
              variant="danger"
              icon={lastBackupAt ? RotateCcw : Lock}
              disabled={!lastBackupAt}
              onClick={() => {
                setResetConfirmText('');
                setResetModalOpen(true);
              }}
              className="w-full"
            >
              {lastBackupAt ? 'Reset Semua Data...' : 'Wajib Backup Dulu'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Modal Konfirmasi Restore */}
      <Modal
        open={Boolean(restorePreview)}
        onClose={() => setRestorePreview(null)}
        title={`Konfirmasi Restore Backup (${restoreFileName})`}
        description="Data saat ini akan digantikan oleh isi file backup berikut."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRestorePreview(null)}>
              Batal
            </Button>
            <Button
              icon={UploadCloud}
              onClick={() => {
                const ok = restoreBackupJson(restorePreview);
                if (ok) setRestorePreview(null);
              }}
            >
              Ya, Restore Data Ini
            </Button>
          </>
        }
      >
        {restorePreview ? (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Tanggal Backup</span>
                <span className="font-bold text-slate-900">
                  {restorePreview.exportedAt ? formatDateTimeID(restorePreview.exportedAt) : '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Akun (Admin/Fasilitator/Peserta)</span>
                <span className="font-bold text-slate-900">
                  {restorePreview.data?.users?.length || 0} akun
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Sesi Induksi</span>
                <span className="font-bold text-slate-900">
                  {restorePreview.data?.induksiList?.length || 0} sesi
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Penugasan &amp; Pengumpulan</span>
                <span className="font-bold text-slate-900">
                  {restorePreview.data?.assignments?.length || 0} tugas /{' '}
                  {restorePreview.data?.submissions?.length || 0} submission
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Berita Acara Terbit</span>
                <span className="font-bold text-slate-900">
                  {restorePreview.data?.beritaAcara?.length || 0} dokumen
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Modal Konfirmasi Reset */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Konfirmasi Reset Data Portal"
        description="Tindakan ini akan menghapus seluruh data di sesi lokal (tersisa akun Admin)."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              icon={RotateCcw}
              disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
              onClick={handleConfirmReset}
            >
              Reset Data Permanen
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Pastikan file backup sudah tersimpan aman di perangkat Anda.</p>
              <p className="mt-0.5 text-rose-800">
                Backup terakhir tercatat pada:{' '}
                <strong>{lastBackupAt ? formatDateTimeID(lastBackupAt) : '-'}</strong>
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Ketik <span className="font-mono text-rose-600">RESET</span> untuk melanjutkan:
            </label>
            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="Ketik RESET"
              className={inputCls}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
