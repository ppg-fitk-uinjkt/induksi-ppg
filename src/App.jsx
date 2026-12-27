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
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { ToastContainer } from './components/ui/Toast.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { LoginView } from './views/LoginView.jsx';
import { VerificationView } from './views/VerificationView.jsx';
import { getEffectiveBAConfig } from './utils/templateParser.js';

// Admin Views
import { AdminDashboard } from './views/admin/AdminDashboard.jsx';
import { FacilitatorManager } from './views/admin/FacilitatorManager.jsx';
import { WosSyncManager } from './views/admin/WosSyncManager.jsx';
import { ParticipantManager } from './views/admin/ParticipantManager.jsx';
import { ParticipantAccountsManager } from './views/admin/ParticipantAccountsManager.jsx';
import { InduksiManager } from './views/admin/InduksiManager.jsx';
import { PlottingManager } from './views/admin/PlottingManager.jsx';
import { AssignmentBuilder } from './views/admin/AssignmentBuilder.jsx';
import { AdminTaskMonitoring } from './views/admin/AdminTaskMonitoring.jsx';
import { StudiKasusBankManager } from './views/admin/StudiKasusBankManager.jsx';
import { BATemplateManager } from './views/admin/BATemplateManager.jsx';
import { AdminBAMonitoring } from './views/admin/AdminBAMonitoring.jsx';
import { AdminAttendanceMonitor } from './views/admin/AdminAttendanceMonitor.jsx';
import { AdminAttendanceMatrix } from './views/admin/AdminAttendanceMatrix.jsx';
import { AdminFoldersView } from './views/admin/AdminFoldersView.jsx';
import { AdminSettings } from './views/admin/AdminSettings.jsx';

// Fasilitator Views
import { FasilitatorDashboard } from './views/fasilitator/FasilitatorDashboard.jsx';
import { FasilitatorAttendance } from './views/fasilitator/FasilitatorAttendance.jsx';
import { FasilitatorGrading } from './views/fasilitator/FasilitatorGrading.jsx';
import { FasilitatorStudiKasusSetup } from './views/fasilitator/FasilitatorStudiKasusSetup.jsx';
import { FasilitatorBeritaAcara } from './views/fasilitator/FasilitatorBeritaAcara.jsx';

// Peserta Views
import { PesertaDashboard } from './views/peserta/PesertaDashboard.jsx';
import { PesertaAttendance } from './views/peserta/PesertaAttendance.jsx';
import { PesertaAssignments } from './views/peserta/PesertaAssignments.jsx';

function AuthenticatedApp() {
  const { currentUser, data } = useApp();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [verifyParam, setVerifyParam] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('verify') || '';
  });

  useEffect(() => {
    setActiveTab('dashboard');
  }, [currentUser?.id, currentUser?.role]);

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

  if (!currentUser) {
    return <LoginView />;
  }

  let navItems = [];
  let content = null;
  let pageTitle = 'Dashboard';
  let pageSubtitle = 'Portal Web Induksi PPG';

  if (currentUser.role === 'admin') {
    navItems = [
      { id: 'dashboard', label: 'Dashboard Admin', icon: Home },
      { id: 'facilitators', label: 'Akun Fasilitator', icon: UserCheck },
      { id: 'wos', label: 'Web Of Services (WOS)', icon: KeyRound },
      {
        id: 'peserta-group',
        label: 'Peserta',
        icon: Users,
        children: [
          { id: 'participants', label: 'Data Peserta' },
          { id: 'participant-accounts', label: 'Akun Peserta' },
        ],
      },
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
          { id: 'ba-monitoring', label: 'Monitoring Berita Acara' },
          { id: 'ba-template', label: 'Template Berita Acara' },
        ],
      },
      { id: 'folders', label: 'Folder Google Drive', icon: FolderTree },
      { id: 'settings', label: 'Pengaturan Tema & Favicon', icon: Settings },
    ];
    const titles = {
      dashboard: ['Dashboard Admin', 'Kendali penuh sesi, plotting, warna tema & favicon (WIB)'],
      facilitators: ['Akun Fasilitator', 'Buat manual atau import/export Excel (.xlsx)'],
      wos: ['Web Of Services (WOS)', 'Hubungkan token SHA-256 & tarik data mahasiswa dari Web Induk ke Staging WOS'],
      participants: ['Data Peserta Sistem Induksi', 'Impor peserta dari Staging WOS ke Sistem Induksi & kelola profil'],
      'participant-accounts': ['Akun Peserta', 'Kelola kredensial Nomor Akun & NIK sebagai password login'],
      induksi: ['Manajemen Sesi Induksi', 'Aktif/non-aktifkan sesi dan atur mode presensi Mandiri vs Fasilitator'],
      plotting: ['Plotting Fasilitator & Peserta', 'Pemetaan bimbingan, Ketua Kelas & template Excel plotting'],
      'attendance-monitoring': ['Monitor Presensi', 'Pantau kehadiran peserta real-time lintas sesi & fasilitator (WIB)'],
      'attendance-matrix': ['Data Presensi Lengkap', 'Matriks rekap kehadiran per pertemuan untuk setiap peserta'],
      'task-monitoring': ['Monitoring Tugas (Semua Fasilitator)', 'Pantau seluruh pengumpulan & nilai lintas fasilitator'],
      assignments: ['Form Builder Penugasan', 'Buat formulir dinamis, batas edit & timer tutup otomatis (WIB)'],
      'bank-studi-kasus': ['Bank Soal Studi Kasus', 'Siapkan paket soal 4 kategori (LKPD, Media, Strategi, Penilaian)'],
      'ba-monitoring': ['Monitoring Berita Acara', 'Rekap seluruh BA per kelas & fasilitator beserta status email'],
      'ba-template': ['Template Berita Acara', 'Master & per-sesi template {{variabel}} + TTD Behind Text'],
      folders: ['Arsip Folder Google Drive', 'Tampilan menyeluruh struktur folder seluruh kegiatan'],
      settings: ['Pengaturan Tampilan & Favicon', 'Custom warna tema bebas, skema BA, dan upload/link favicon'],
    };
    [pageTitle, pageSubtitle] = titles[activeTab] || titles.dashboard;

    switch (activeTab) {
      case 'facilitators':
        content = <FacilitatorManager />;
        break;
      case 'wos':
        content = <WosSyncManager onNavigate={setActiveTab} />;
        break;
      case 'participants':
        content = <ParticipantManager onNavigate={setActiveTab} />;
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
      case 'ba-monitoring':
        content = <AdminBAMonitoring />;
        break;
      case 'ba-template':
        content = <BATemplateManager />;
        break;
      case 'folders':
        content = <AdminFoldersView />;
        break;
      case 'settings':
        content = <AdminSettings />;
        break;
      default:
        content = <AdminDashboard onNavigate={setActiveTab} />;
    }
  } else if (currentUser.role === 'fasilitator') {
    navItems = [
      { id: 'dashboard', label: 'Progres Bimbingan', icon: Home },
      { id: 'attendance', label: 'Presensi Peserta', icon: UserCheck },
      {
        id: 'tugas',
        label: 'Tugas',
        icon: ClipboardCheck,
        children: [
          {
            id: 'grading',
            label: 'Monitoring & Nilai Tugas',
          },
          {
            id: 'studi-kasus-setup',
            label: 'Paket & Timer Studi Kasus',
          },
        ],
      },
      {
        id: 'berita-acara-group',
        label: 'Berita Acara',
        icon: FileText,
        children: [{ id: 'berita-acara', label: 'Buat & Rekap BA' }],
      },
    ];
    const titles = {
      dashboard: ['Dashboard Fasilitator', 'Pantau progres peserta yang diplotting Admin kepada Anda'],
      attendance: ['Presensi Peserta', 'Jalankan instruksi presensi sesuai sesi aktif dari Admin'],
      grading: ['Penilaian Tugas', 'Tinjau jawaban form, lampiran Drive, dan berikan umpan balik'],
      'studi-kasus-setup': ['Paket & Timer Studi Kasus', 'Pilih paket soal dari Bank Soal Admin & atur durasi WIB'],
      'berita-acara': ['Berita Acara Otomatis', 'Generate & cetak Berita Acara resmi dari template Admin'],
    };
    [pageTitle, pageSubtitle] = titles[activeTab] || titles.dashboard;

    switch (activeTab) {
      case 'attendance':
        content = <FasilitatorAttendance />;
        break;
      case 'grading':
        content = <FasilitatorGrading />;
        break;
      case 'studi-kasus-setup':
        content = <FasilitatorStudiKasusSetup />;
        break;
      case 'berita-acara':
        content = <FasilitatorBeritaAcara />;
        break;
      default:
        content = <FasilitatorDashboard onNavigate={setActiveTab} />;
    }
  } else {
    const canKetuaCreateBA = data.induksiList.some((ind) => {
      if (ind.status !== 'open') return false;
      const isKetua = data.ketuaKelasByInduksi?.[ind.id] === currentUser.id;
      if (!isKetua) return false;
      const { reporterScheme } = getEffectiveBAConfig(data, ind.id);
      return reporterScheme === 'ketua_kelas' || reporterScheme === 'both';
    });

    navItems = [
      { id: 'dashboard', label: 'Beranda Saya', icon: Home },
      { id: 'attendance', label: 'Presensi', icon: MapPin },
      { id: 'assignments', label: 'Penugasan', icon: ClipboardCheck },
      ...(canKetuaCreateBA
        ? [{ id: 'berita-acara', label: 'Berita Acara (Ketua)', icon: FileText }]
        : []),
    ];
    const titles = {
      dashboard: ['Beranda Peserta', 'Jalankan presensi & penugasan sesuai sesi aktif dari Admin'],
      attendance: ['Presensi Kehadiran', 'Presensi mandiri berdasarkan lokasi atau cek status dari fasilitator'],
      assignments: ['Penugasan Peserta', 'Isi form dinamis & kumpulkan tugas tepat waktu'],
      'berita-acara': ['Berita Acara (Ketua Kelas)', 'Buat & arsipkan Berita Acara dari template Admin'],
    };
    [pageTitle, pageSubtitle] = titles[activeTab] || titles.dashboard;

    switch (activeTab) {
      case 'attendance':
        content = <PesertaAttendance />;
        break;
      case 'assignments':
        content = <PesertaAssignments />;
        break;
      case 'berita-acara':
        content = <FasilitatorBeritaAcara />;
        break;
      default:
        content = <PesertaDashboard onNavigate={setActiveTab} />;
    }
  }

  return (
    <AppShell
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
    >
      {content}
    </AppShell>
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
