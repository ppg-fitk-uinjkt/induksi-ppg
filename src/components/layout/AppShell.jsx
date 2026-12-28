import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Menu,
  X,
  LogOut,
  ShieldCheck,
  GraduationCap,
  Users,
  Search,
  Bell,
  ChevronDown,
  Eye,
  ArrowLeft,
  RefreshCw,
  Mail,
  CheckCircle2,
  CheckCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { getGasUrl } from '../../utils/gasClient.js';
import { getInitials } from '../../utils/geo.js';
import { buildUserNotifications } from '../../utils/notifications.js';

const ROLE_META = {
  admin: { label: 'Admin', icon: ShieldCheck, badge: 'bg-brand-700 text-white' },
  monitoring: { label: 'Monitoring', icon: Eye, badge: 'bg-amber-600 text-white' },
  fasilitator: { label: 'Dosen', icon: Users, badge: 'bg-sky-700 text-white' },
  peserta: { label: 'Peserta', icon: GraduationCap, badge: 'bg-brand-600 text-white' },
};

export function AppShell({ navItems, activeTab, onTabChange, pageTitle, pageSubtitle, children }) {
  const {
    data,
    currentUser,
    isReadOnlyInspect,
    syncingDb,
    syncFromDatabase,
    saveUserAccount,
    pushToast,
    switchDemoUser,
    exitAdminInspect,
    logout,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);
  const [readNotifIds, setReadNotifIds] = useState([]);

  const notifStorageKey = currentUser?.id
    ? `web_induksi_notif_read_v1_${currentUser.id}`
    : '';

  useEffect(() => {
    if (!notifStorageKey) {
      setReadNotifIds([]);
      return;
    }
    try {
      const raw = localStorage.getItem(notifStorageKey);
      setReadNotifIds(raw ? JSON.parse(raw) : []);
    } catch {
      setReadNotifIds([]);
    }
  }, [notifStorageKey]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const notifications = useMemo(
    () => buildUserNotifications(data, currentUser),
    [data, currentUser]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readNotifIds.includes(n.id)).length,
    [notifications, readNotifIds]
  );

  const persistReadIds = (ids) => {
    const trimmed = ids.slice(-100);
    setReadNotifIds(trimmed);
    if (notifStorageKey) {
      try {
        localStorage.setItem(notifStorageKey, JSON.stringify(trimmed));
      } catch {
        // ignore
      }
    }
  };

  const handleMarkAllRead = () => {
    const merged = Array.from(new Set([...readNotifIds, ...notifications.map((n) => n.id)]));
    persistReadIds(merged);
  };

  const handleNotifClick = (item) => {
    if (!readNotifIds.includes(item.id)) {
      persistReadIds([...readNotifIds, item.id]);
    }
    setNotifOpen(false);
    if (item.targetTab) {
      onTabChange(item.targetTab);
    }
  };
  const [facilitatorEmailInput, setFacilitatorEmailInput] = useState('');
  const [emailError, setEmailError] = useState('');
  const [openGroups, setOpenGroups] = useState({
    'peserta-group': true,
    'absensi-group': true,
    tugas: true,
    'berita-acara-group': true,
  });

  const currentEmail = String(currentUser?.email || '').trim();
  const requiresFacilitatorEmail =
    currentUser?.role === 'fasilitator' &&
    !isReadOnlyInspect &&
    (!currentEmail || currentEmail === '-');

  const handleSaveFacilitatorEmail = (e) => {
    e.preventDefault();
    const cleaned = facilitatorEmailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setEmailError('Masukkan alamat email aktif yang valid (contoh: nama@uinjkt.ac.id).');
      return;
    }
    setEmailError('');
    const ok = saveUserAccount({
      ...currentUser,
      email: cleaned,
    });
    if (ok) {
      setFacilitatorEmailInput('');
      pushToast('Email aktif tersimpan & siap menerima notifikasi Berita Acara.', 'success');
    }
  };

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const roleInfo = ROLE_META[currentUser?.role] || ROLE_META.peserta;
  const settings = data.siteSettings || {};

  const firstAccountByRole = {
    admin: data.users.find((u) => u.role === 'admin' && u.isActive !== false)?.id || null,
    fasilitator: data.users.find((u) => u.role === 'fasilitator' && u.isActive !== false)?.id || null,
    peserta: data.users.find((u) => u.role === 'peserta' && u.isActive !== false)?.id || null,
  };

  const renderBrandMark = () => {
    if (settings.faviconUrl) {
      return (
        <img
          src={settings.faviconUrl}
          alt={settings.appName || 'Logo'}
          className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-white shadow-card"
        />
      );
    }
    return (
      <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-card shrink-0">
        <GraduationCap className="w-5 h-5" />
      </div>
    );
  };

  const renderMobileDrawerContent = (onItemClick) => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
        {renderBrandMark()}
        <div className="min-w-0">
          <p className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
            {settings.appName || 'Web Induksi PPG'}
          </p>
          <p className="text-[11px] font-medium text-slate-500 truncate">
            {settings.appSubtitle || 'FITK UIN Jakarta • 2026'}
          </p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          if (item.children && item.children.length > 0) {
            const isOpen = openGroups[item.id] !== false;
            const hasActiveChild = item.children.some((c) => c.id === activeTab);
            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    hasActiveChild
                      ? 'text-brand-700 bg-brand-50/60'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen ? (
                  <div className="pl-5 space-y-1">
                    {item.children.map((sub) => {
                      const subActive = activeTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            onTabChange(sub.id);
                            onItemClick?.();
                          }}
                          className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                            subActive
                              ? 'bg-brand-50 text-brand-700 border border-brand-200/70'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <span className="truncate flex-1 text-left">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          }

          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                onItemClick?.();
              }}
              className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                active
                  ? 'bg-brand-50 text-brand-700 border border-brand-200/70'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-100 space-y-1.5">
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50"
        >
          <LogOut className="w-4 h-4" />
          Keluar Portal
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas p-0 lg:p-4 gap-4">
      {/* Floating White Left Sidebar with Text Labels */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-soft border border-white/80 py-5 px-3.5 justify-between shrink-0 z-30 no-print">
        {/* Top Brand / Favicon */}
        <button
          type="button"
          onClick={() => onTabChange('dashboard')}
          className="flex items-center gap-3 px-1.5 pb-4 border-b border-slate-100 text-left group"
        >
          <div className="group-hover:scale-105 transition-transform shrink-0">
            {renderBrandMark()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
              {settings.appName || 'Web Induksi PPG'}
            </p>
            <p className="text-[11px] font-medium text-slate-500 truncate">
              {settings.appSubtitle || 'FITK UIN Jakarta • 2026'}
            </p>
          </div>
        </button>

        {/* Center Nav with Icon + Label */}
        <nav className="flex-1 flex flex-col gap-1.5 py-4 overflow-y-auto">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 mb-1">
            Menu {roleInfo.label}
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.children && item.children.length > 0) {
              const isOpen = openGroups[item.id] !== false;
              const hasActiveChild = item.children.some((c) => c.id === activeTab);
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all text-left ${
                      hasActiveChild
                        ? 'text-brand-700 bg-brand-50/60'
                        : 'text-slate-600 hover:text-brand-700 hover:bg-brand-50/60'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        hasActiveChild ? 'text-brand-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate flex-1">{item.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="pl-5 space-y-1 overflow-hidden"
                      >
                        {item.children.map((sub) => {
                          const subActive = activeTab === sub.id;
                          return (
                            <div key={sub.id} className="relative">
                              {subActive ? (
                                <motion.span
                                  layoutId="rail-active-bar"
                                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                  className="absolute -left-[34px] top-1/2 -translate-y-1/2 w-1.5 h-7 bg-brand-600 rounded-r-lg"
                                />
                              ) : null}
                              <button
                                type="button"
                                onClick={() => onTabChange(sub.id)}
                                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all text-left ${
                                  subActive
                                    ? 'bg-brand-50 text-brand-700 shadow-card'
                                    : 'text-slate-500 hover:text-brand-700 hover:bg-brand-50/50'
                                }`}
                              >
                                <span className="truncate flex-1">{sub.label}</span>
                              </button>
                            </div>
                          );
                        })}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              );
            }

            const active = activeTab === item.id;
            return (
              <div key={item.id} className="relative">
                {active ? (
                  <motion.span
                    layoutId="rail-active-bar"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-1.5 h-8 bg-brand-600 rounded-r-lg"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all text-left ${
                    active
                      ? 'bg-brand-50 text-brand-700 shadow-card'
                      : 'text-slate-600 hover:text-brand-700 hover:bg-brand-50/60'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-brand-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                </button>
              </div>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="pt-3 border-t border-slate-100 space-y-1">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="truncate">Keluar Portal</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden no-print">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative w-72 max-w-[85vw] h-full bg-white shadow-elevated"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
              {renderMobileDrawerContent(() => setMobileOpen(false))}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Right Main Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Floating Top Header (matching reference search + right controls) */}
        <header className="sticky top-0 lg:top-4 z-20 px-4 pt-3 pb-2 lg:px-2 lg:pt-0 lg:pb-4 bg-canvas/90 backdrop-blur-md no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[200px] max-w-xl">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2.5 rounded-xl bg-white shadow-soft text-slate-600"
                aria-label="Buka menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Search Bar Pill like reference */}
              <div className="hidden sm:flex items-center gap-2.5 flex-1 h-11 px-4 rounded-2xl bg-white border border-slate-200/70 shadow-soft">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Cari di ${settings.appName || 'Web Induksi'}...`}
                  className="w-full text-xs sm:text-sm bg-transparent text-slate-800 placeholder:text-slate-400"
                />
              </div>

              <div className="sm:hidden min-w-0">
                <h1 className="text-sm font-extrabold text-slate-900 truncate">{pageTitle}</h1>
              </div>
            </div>

            {/* Right Controls: Sync Database + Bell + User Avatar */}
            <div className="flex items-center gap-2.5 shrink-0">
              {getGasUrl() ? (
                <button
                  type="button"
                  disabled={syncingDb}
                  onClick={() => syncFromDatabase(false)}
                  title="Tarik data terbaru dari Google Sheets"
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-white border border-slate-200/70 shadow-soft text-xs font-bold text-slate-700 hover:text-brand-700 hover:border-brand-300 disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingDb ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">
                    {syncingDb ? 'Menyinkronkan...' : 'Sinkron Database'}
                  </span>
                </button>
              ) : null}

              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  title="Notifikasi Sistem"
                  onClick={() => setNotifOpen((v) => !v)}
                  className={`relative w-10 h-10 rounded-xl border shadow-soft flex items-center justify-center transition-colors ${
                    notifOpen
                      ? 'bg-brand-50 border-brand-300 text-brand-700'
                      : 'bg-white border-slate-200/70 text-slate-600 hover:text-brand-700'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 ? (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  ) : null}
                </button>

                <AnimatePresence>
                  {notifOpen ? (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-elevated overflow-hidden z-40"
                    >
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            Notifikasi Terbaru
                          </span>
                          {unreadCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded-lg bg-rose-100 text-rose-700 text-[10px] font-extrabold tabular-nums">
                              {unreadCount} baru
                            </span>
                          ) : null}
                        </div>
                        {notifications.length > 0 && unreadCount > 0 ? (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:text-brand-800"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            Tandai dibaca
                          </button>
                        ) : null}
                      </div>

                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                          <div className="px-4 py-8 text-center text-xs text-slate-500">
                            Belum ada notifikasi terbaru untuk akun Anda.
                          </div>
                        ) : (
                          notifications.map((item) => {
                            const isUnread = !readNotifIds.includes(item.id);
                            const dotCls =
                              item.tone === 'danger'
                                ? 'bg-rose-500'
                                : item.tone === 'warning'
                                ? 'bg-amber-500'
                                : item.tone === 'brand'
                                ? 'bg-brand-600'
                                : item.tone === 'info'
                                ? 'bg-sky-500'
                                : 'bg-slate-400';
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleNotifClick(item)}
                                className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                                  isUnread ? 'bg-brand-50/35' : 'bg-white'
                                }`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                    isUnread ? dotCls : 'bg-slate-200'
                                  }`}
                                />
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p
                                    className={`text-xs leading-snug ${
                                      isUnread
                                        ? 'font-extrabold text-slate-900'
                                        : 'font-semibold text-slate-700'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 line-clamp-2">
                                    {item.description}
                                  </p>
                                  {item.time ? (
                                    <p className="text-[10px] font-medium text-slate-400 pt-0.5">
                                      {item.time}
                                    </p>
                                  ) : null}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-2.5 bg-white pl-1.5 pr-3 py-1.5 rounded-2xl border border-slate-200/70 shadow-soft">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${roleInfo.badge}`}
                >
                  {getInitials(currentUser?.fullName)}
                </div>
                <div className="hidden xl:block min-w-0">
                  <p className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[140px]">
                    {currentUser?.fullName}
                  </p>
                  <p className="text-[10px] font-medium text-slate-400 leading-tight">
                    {roleInfo.label}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Subtle Contextual Subheading (Desktop) */}
        {activeTab !== 'dashboard' ? (
          <div className="hidden sm:flex items-center justify-between px-4 lg:px-2 pb-4 no-print">
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">{pageTitle}</h1>
              {pageSubtitle ? <p className="text-xs text-slate-500 mt-0.5">{pageSubtitle}</p> : null}
            </div>
          </div>
        ) : null}

        {/* Page Body */}
        <main className="flex-1 px-4 pb-8 lg:px-2 lg:pb-4 max-w-[1480px] w-full space-y-4">
          {isReadOnlyInspect ? (
            <div className="p-3.5 rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-card no-print">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="w-8 h-8 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
                <div>
                  <p className="font-extrabold">
                    Mode Kunjungan Admin (Hanya Lihat — Tidak Bisa Mengisi / Mengedit)
                  </p>
                  <p className="text-amber-800">
                    Sedang melihat progres akun <strong>{currentUser?.fullName}</strong> (
                    {roleInfo.label}).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={exitAdminInspect}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 shrink-0 self-start sm:self-center"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali ke Admin
              </button>
            </div>
          ) : null}

          <motion.div
            key={`${currentUser?.role}-${activeTab}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Wajib isi Email Aktif untuk Fasilitator yang emailnya masih kosong (tidak bisa di-skip) */}
      <AnimatePresence>
        {requiresFacilitatorEmail ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28 }}
              className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-elevated overflow-hidden"
            >
              <div className="px-6 py-5 border-b border-slate-100 bg-brand-50/60 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Lengkapi Email Aktif Dosen
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Email aktif wajib diisi sebelum masuk portal agar sistem dapat mengirim
                    notifikasi &amp; salinan Berita Acara ke email Anda.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveFacilitatorEmail} className="p-6 space-y-4">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Nama Dosen</span>
                    <span className="font-bold text-slate-900">{currentUser?.fullName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Nomor Akun</span>
                    <span className="font-mono font-bold text-slate-800">{currentUser?.accountNo}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Alamat Email Aktif <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={facilitatorEmailInput}
                    onChange={(e) => {
                      setFacilitatorEmailInput(e.target.value);
                      if (emailError) setEmailError('');
                    }}
                    placeholder="contoh: dosen@uinjkt.ac.id"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  />
                  {emailError ? (
                    <p className="text-xs font-semibold text-rose-600 mt-1.5">{emailError}</p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Email ini akan otomatis tersimpan ke akun &amp; database Google Sheets.
                    </p>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Keluar
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 shadow-card"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Simpan Email &amp; Lanjutkan
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
