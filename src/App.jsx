import React, { useEffect, useMemo, useState } from 'react';
import {
  Home,
  CalendarDays,
  Users,
  ClipboardCheck,
  FileText,
  FolderTree,
  MapPin,
  UserCheck,
  KeyRound,
  Settings,
  Download,
  Wrench,
  LogOut,
  GraduationCap,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { ToastContainer } from './components/ui/Toast.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { LoginView } from './views/LoginView.jsx';
import { VerificationView } from './views/VerificationView.jsx';

// Admin Views
import { AdminDashboard } from './views/admin/AdminDashboard.jsx';
import { FacilitatorManager } from './views/admin/FacilitatorManager.jsx';
import { ParticipantManager } from './views/admin/ParticipantManager.jsx';
import { ParticipantAccountsManager } from './views/admin/ParticipantAccountsManager.jsx';
import { InduksiManager } from './views/admin/InduksiManager.jsx';
import { PlottingManager } from './views/admin/PlottingManager.jsx';
import { AssignmentBuilder } from './views/admin/AssignmentBuilder.jsx';
import { AdminTaskMonitoring } from './views/admin/AdminTaskMonitoring.jsx';
import { StudiKasusBankManager } from './views/admin/StudiKasusBankManager.jsx';
import { BATemplateManager } from './views/admin/BATemplateManager.jsx';
import { AdminBAMonitoring } from './views/admin/AdminBAMonitoring.jsx';
import { AdminBADownload } from './views/admin/AdminBADownload.jsx';
import { AdminBACreate } from './views/admin/AdminBACreate.jsx';
import { AdminAttendanceMonitor } from './views/admin/AdminAttendanceMonitor.jsx';
import { AdminAttendanceMatrix } from './views/admin/AdminAttendanceMatrix.jsx';
import { AdminFoldersView } from './views/admin/AdminFoldersView.jsx';
import { SpecialAccountsManager } from './views/admin/SpecialAccountsManager.jsx';
import { AdminSettings } from './views/admin/AdminSettings.jsx';

// Fasilitator Views
import { FasilitatorDashboard } from './views/fasilitator/FasilitatorDashboard.jsx';
import { FasilitatorAttendance } from './views/fasilitator/FasilitatorAttendance.jsx';
import { FasilitatorGrading } from './views/fasilitator/FasilitatorGrading.jsx';
import { FasilitatorBeritaAcara } from './views/fasilitator/FasilitatorBeritaAcara.jsx';

// Peserta Views
import { PesertaDashboard } from './views/peserta/PesertaDashboard.jsx';
import { PesertaAttendance } from './views/peserta/PesertaAttendance.jsx';
import { PesertaAssignments } from './views/peserta/PesertaAssignments.jsx';

function AuthenticatedApp() {
  const { currentUser, data, logout } = useApp();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [verifyParam, setVerifyParam] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('verify') || '';
  });

  const isDevPath =
    typeof window !== 'undefined' &&
    /^\/dev(eloper)?(\/|$)/i.test(window.location.pathname);

  const isMonitoringPath =
    typeof window !== 'undefined' &&
    window.location.pathname.toLowerCase().startsWith('/monitoring');

  useEffect(() => {
    if (
      currentUser?.role === 'monitoring' ||
      (currentUser?.role === 'admin' && isMonitoringPath)
    ) {
      setActiveTab('attendance-monitoring');
    } else {
      setActiveTab('dashboard');
    }
  }, [currentUser?.id, currentUser?.role, isMonitoringPath]);

  if (verifyParam) {
    return (
      <VerificationView
        docNumber={verifyParam}
        onBack={() => {
          setVerifyParam('');
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  const pendingGradingCount = useMemo(() => {
    if (currentUser?.role !== 'fasilitator') return 0;
    const myIds = new Set(
      data.plotting
        .filter((p) => p.facilitatorId === currentUser.id)
        .map((p) => p.participantId)
    );
    return data.submissions.filter((s) => myIds.has(s.participantId) && s.status === 'submitted')
      .length;
  }, [data.plotting, data.submissions, currentUser]);

  const isSiteActive = data.siteSettings?.siteActive !== false;
  const maintenanceMsg =
    data.siteSettings?.maintenanceMessage?.trim() ||
    'Sistem sedang dalam pemeliharaan & uji coba. Silakan kembali beberapa saat lagi.';

  if (!isSiteActive && !isDevPath && currentUser?.role !== 'admin') {
    const settings = data.siteSettings || {};
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-elevated p-7 sm:p-9 text-center space-y-5">
          <div className="flex justify-center">
            {settings.faviconUrl ? (
              <img
                src={settings.faviconUrl}
                alt={settings.appName || 'Logo'}
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-white shadow-card"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-card">
                <GraduationCap className="w-8 h-8" />
              </div>
            )}
          </div>
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-extrabold uppercase tracking-wide">
              <Wrench className="w-3.5 h-3.5" />
              Website Sedang Non-Aktif (Maintenance)
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 pt-2">
              {settings.appName || 'Portal Web Induksi PPG'}
            </h1>
            <p className="text-xs font-medium text-slate-500">
              {settings.appSubtitle || 'FITK UIN Jakarta • 2026'}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
            {maintenanceMsg}
          </div>
          {currentUser ? (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Keluar dari Akun ({currentUser.fullName})
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        {isDevPath ? (
          <div className="bg-amber-900 text-amber-50 text-xs font-bold text-center py-2 px-4">
            Mode /dev Aktif — Akses Uji Coba Menggunakan Database Utama
            {!isSiteActive ? ' (Website Publik Sedang Non-Aktif)' : ''}
          </div>
        ) : null}
        <LoginView />
      </>
    );
  }

  let navItems = [];
  let content = null;
  let pageTitle = 'Dashboard';
  let pageSubtitle = 'Portal Web Induksi PPG';

  if (
    currentUser.role === 'monitoring' ||
    (currentUser.role === 'admin' && isMonitoringPath)
  ) {
    navItems = [
      { id: 'attendance-monitoring', label: 'Monitor Presensi', icon: MapPin },
      { id: 'task-monitoring', label: 'Monitor Tugas', icon: ClipboardCheck },
      { id: 'ba-monitoring', label: 'Monitoring Berita Acara', icon: FileText },
      { id: 'ba-download', label: 'Unduh Berita Acara', icon: Download },
    ];
    const monTitles = {
      'attendance-monitoring': [
        'Monitor Presensi',
        'Pantau kehadiran peserta real-time lintas sesi & Dosen (WIB)',
      ],
      'task-monitoring': [
        'Monitor Tugas',
        'Pantau seluruh pengumpulan & nilai tugas peserta lintas Dosen',
      ],
      'ba-monitoring': [
        'Monitoring Berita Acara',
        'Rekap seluruh Berita Acara per kelas & Dosen beserta status email',
      ],
      'ba-download': [
        'Unduh Berita Acara',
        'Unduh massal atau pilihan Berita Acara dalam bentuk PDF',
      ],
    };
    [pageTitle, pageSubtitle] =
      monTitles[activeTab] || monTitles['attendance-monitoring'];

    switch (activeTab) {
      case 'task-monitoring':
        content = <AdminTaskMonitoring />;
        break;
      case 'ba-monitoring':
        content = <AdminBAMonitoring />;
        break;
      case 'ba-download':
        content = <AdminBADownload />;
        break;
      case 'attendance-monitoring':
      default:
        content = <AdminAttendanceMonitor />;
    }
  } else if (currentUser.role === 'admin') {
    navItems = [
      { id: 'dashboard', label: 'Dashboard Admin', icon: Home },
      {
        id: 'peserta-group',
        label: 'Peserta',
        icon: Users,
        children: [
          { id: 'participants', label: 'Data Peserta' },
          { id: 'participant-accounts', label: 'Akun Peserta' },
        ],
      },
      { id: 'facilitators', label: 'Akun Dosen', icon: UserCheck },
      { id: 'induksi', label: 'Sesi & Aktif/Non-aktif', icon: CalendarDays },
      { id: 'plotting', label: 'Plotting Peserta', icon: Users },
      {
        id: 'absensi-group',
        label: 'Presensi',
        icon: MapPin,
        children: [
          { id: 'attendance-monitoring', label: 'Monitor Presensi' },
          { id: 'attendance-matrix', label: 'Data Presensi Lengkap' },
        ],
      },
      {
        id: 'tugas',
        label: 'Tugas',
        icon: ClipboardCheck,
        children: [
          { id: 'task-monitoring', label: 'Monitoring Tugas' },
          { id: 'assignments', label: 'Form Builder Tugas' },
          { id: 'bank-studi-kasus', label: 'Bank Soal Studi Kasus' },
        ],
      },
      {
        id: 'berita-acara-group',
        label: 'Berita Acara',
        icon: FileText,
        children: [
          { id: 'ba-create', label: 'Buat Berita Acara' },
          { id: 'ba-monitoring', label: 'Monitoring Berita Acara' },
          { id: 'ba-template', label: 'Template Berita Acara' },
          { id: 'ba-download', label: 'Unduh Berita Acara' },
        ],
      },
      { id: 'folders', label: 'Folder Google Drive', icon: FolderTree },
      { id: 'special-accounts', label: 'Akun Khusus', icon: KeyRound },
      { id: 'settings', label: 'Pengaturan Tema & Favicon', icon: Settings },
    ];
    const titles = {
      dashboard: ['Dashboard Admin', 'Kendali penuh sesi, plotting, warna tema & favicon (WIB)'],
      facilitators: ['Akun Dosen', 'Buat manual atau import/export Excel (.xlsx)'],
      participants: ['Data Peserta Sistem Induksi', 'Template, import/export Excel (.xlsx) & kelola data peserta'],
      'participant-accounts': ['Akun Peserta', 'Kelola kredensial Nomor Akun & NIK sebagai password login'],
      induksi: ['Manajemen Sesi Induksi', 'Aktif/non-aktifkan sesi dan kelola folder Drive (presensi oleh Dosen)'],
      plotting: ['Plotting Dosen & Peserta', 'Pemetaan bimbingan, Ketua Kelas & template Excel plotting'],
      'attendance-monitoring': ['Monitor Presensi', 'Pantau kehadiran peserta real-time lintas sesi & Dosen (WIB)'],
      'attendance-matrix': ['Data Presensi Lengkap', 'Matriks rekap kehadiran per pertemuan untuk setiap peserta'],
      'task-monitoring': ['Monitoring Tugas (Semua Dosen)', 'Pantau seluruh pengumpulan & nilai lintas Dosen'],
      assignments: ['Form Builder Penugasan', 'Buat formulir dinamis, rubrik penilaian & timer tutup otomatis (WIB)'],
      'bank-studi-kasus': ['Bank Soal Studi Kasus', 'Siapkan paket soal 4 kategori (LKPD, Media, Strategi, Penilaian)'],
      'ba-create': ['Buat Berita Acara (Admin)', 'Terbitkan Berita Acara langsung oleh Admin & kirim ke email Dosen'],
      'ba-monitoring': ['Monitoring Berita Acara', 'Rekap seluruh BA per kelas & Dosen beserta status email'],
      'ba-template': ['Template Berita Acara', 'Master & per-sesi template {{variabel}} + TTD Behind Text'],
      'ba-download': ['Unduh Berita Acara', 'Unduh massal atau pilihan Berita Acara dalam bentuk PDF'],
      folders: ['Arsip Folder Google Drive', 'Tampilan menyeluruh struktur folder seluruh kegiatan'],
      'special-accounts': [
        'Akun Khusus (Admin & Monitoring)',
        'Kelola akun hak akses penuh (Admin) dan hak akses Monitor (/monitoring) pada sheet Users',
      ],
      settings: ['Pengaturan Tampilan & Favicon', 'Custom warna tema bebas, skema BA, dan upload/link favicon'],
    };
    [pageTitle, pageSubtitle] = titles[activeTab] || titles.dashboard;

    switch (activeTab) {
      case 'facilitators':
        content = <FacilitatorManager />;
        break;
      case 'participants':
        content = <ParticipantManager />;
        break;
      case 'participant-accounts':
        content = <ParticipantAccountsManager onNavigate={setActiveTab} />;
        break;
      case 'induksi':
        content = <InduksiManager />;
        break;
      case 'plotting':
        content = <PlottingManager />;
        break;
      case 'attendance-monitoring':
        content = <AdminAttendanceMonitor />;
        break;
      case 'attendance-matrix':
        content = <AdminAttendanceMatrix />;
        break;
      case 'task-monitoring':
        content = <AdminTaskMonitoring />;
        break;
      case 'assignments':
        content = <AssignmentBuilder />;
        break;
      case 'bank-studi-kasus':
        content = <StudiKasusBankManager />;
        break;
      case 'ba-create':
        content = <AdminBACreate />;
        break;
      case 'ba-monitoring':
        content = <AdminBAMonitoring />;
        break;
      case 'ba-template':
        content = <BATemplateManager />;
        break;
      case 'ba-download':
        content = <AdminBADownload />;
        break;
      case 'folders':
        content = <AdminFoldersView />;
        break;
      case 'special-accounts':
        content = <SpecialAccountsManager />;
        break;
      case 'settings':
        content = <AdminSettings />;
        break;
      default:
        content = <AdminDashboard onNavigate={setActiveTab} />;
    }
  } else if (currentUser.role === 'fasilitator') {
    const activeSessions = data.induksiList.filter((i) => i.status === 'open');
    navItems = [
      { id: 'dashboard', label: 'Progres Bimbingan', icon: Home },
      ...activeSessions.map((ind) => ({
        id: `ind-group-${ind.id}`,
        label: ind.code,
        icon: CalendarDays,
        children: [
          { id: `ind::${ind.id}::attendance`, label: 'Presensi' },
          { id: `ind::${ind.id}::grading`, label: 'Tugas' },
          { id: `ind::${ind.id}::berita-acara`, label: 'Berita Acara' },
        ],
      })),
    ];

    if (activeTab.startsWith('ind::')) {
      const [, indId, subKey] = activeTab.split('::');
      const indObj = activeSessions.find((i) => i.id === indId);
      const indTitle = indObj ? `${indObj.code} — ${indObj.title}` : 'Sesi Induksi';
      if (subKey === 'attendance') {
        pageTitle = `Presensi • ${indObj?.code || ''}`;
        pageSubtitle = indTitle;
        content = <FasilitatorAttendance induksiId={indId} />;
      } else if (subKey === 'grading') {
        pageTitle = `Tugas & Studi Kasus • ${indObj?.code || ''}`;
        pageSubtitle = indTitle;
        content = <FasilitatorGrading induksiId={indId} />;
      } else if (subKey === 'berita-acara') {
        pageTitle = `Berita Acara • ${indObj?.code || ''}`;
        pageSubtitle = indTitle;
        content = <FasilitatorBeritaAcara induksiId={indId} />;
      } else {
        pageTitle = 'Dashboard Dosen';
        pageSubtitle = 'Pantau progres peserta yang diplotting Admin kepada Anda';
        content = <FasilitatorDashboard onNavigate={setActiveTab} />;
      }
    } else {
      pageTitle = 'Dashboard Dosen';
      pageSubtitle = 'Pantau progres peserta yang diplotting Admin kepada Anda';
      content = <FasilitatorDashboard onNavigate={setActiveTab} />;
    }
  } else {
    const plottedIds = new Set(
      data.plotting
        .filter((p) => p.participantId === currentUser.id)
        .map((p) => p.induksiId)
    );
    const activeSessions = data.induksiList.filter(
      (i) => i.status === 'open' && (plottedIds.size === 0 || plottedIds.has(i.id))
    );

    navItems = [
      { id: 'dashboard', label: 'Beranda Saya', icon: Home },
      ...activeSessions.map((ind) => ({
        id: `ind-group-${ind.id}`,
        label: ind.code,
        icon: CalendarDays,
        children: [
          { id: `ind::${ind.id}::attendance`, label: 'Presensi' },
          { id: `ind::${ind.id}::assignments`, label: 'Tugas' },
        ],
      })),
    ];

    if (activeTab.startsWith('ind::')) {
      const [, indId, subKey] = activeTab.split('::');
      const indObj = activeSessions.find((i) => i.id === indId);
      const indTitle = indObj ? `${indObj.code} — ${indObj.title}` : 'Sesi Induksi';
      if (subKey === 'attendance') {
        pageTitle = `Presensi • ${indObj?.code || ''}`;
        pageSubtitle = indTitle;
        content = <PesertaAttendance induksiId={indId} />;
      } else if (subKey === 'assignments') {
        pageTitle = `Tugas • ${indObj?.code || ''}`;
        pageSubtitle = indTitle;
        content = <PesertaAssignments induksiId={indId} />;
      } else {
        pageTitle = 'Beranda Peserta';
        pageSubtitle = 'Jalankan presensi & penugasan sesuai sesi aktif dari Admin';
        content = <PesertaDashboard onNavigate={setActiveTab} />;
      }
    } else {
      pageTitle = 'Beranda Peserta';
      pageSubtitle = 'Jalankan presensi & penugasan sesuai sesi aktif dari Admin';
      content = <PesertaDashboard onNavigate={setActiveTab} />;
    }
  }

  return (
    <>
      {isDevPath || (!isSiteActive && currentUser?.role === 'admin') ? (
        <div className="bg-amber-900 text-amber-50 text-xs font-bold text-center py-1.5 px-4 no-print">
          {isDevPath
            ? `Mode /dev Aktif — Menggunakan Database Utama${
                !isSiteActive ? ' (Website Publik Sedang Non-Aktif)' : ''
              }`
            : 'Website Publik Sedang Non-Aktif (Mode Maintenance) — Pengunjung umum melihat halaman pemberitahuan. Gunakan /dev untuk uji coba.'}
        </div>
      ) : null}
      <AppShell
        navItems={navItems}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        pageTitle={pageTitle}
        pageSubtitle={pageSubtitle}
      >
        {content}
      </AppShell>
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AuthenticatedApp />
      <ToastContainer />
    </AppProvider>
  );
}
