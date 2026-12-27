import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  DownloadCloud,
  Activity,
  Database,
  CheckSquare,
  Square,
  Code2,
  Power,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { WOS_SIMULATED_RESPONSE } from '../../data/seedData.js';
import {
  generateSampleWosToken,
  hashSha256,
  maskNik,
  maskToken,
} from '../../utils/security.js';
import { formatDateTimeID } from '../../utils/geo.js';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

/**
 * Halaman khusus Web Of Services (WOS):
 * 1. Konfigurasi & verifikasi Service Token (SHA-256)
 * 2. Tarik data mahasiswa dari Web Induk ke Staging WOS
 * 3. Preview & Impor dari Staging WOS ke Sistem Induksi (menu Data Peserta)
 */
export function WosSyncManager({ onNavigate }) {
  const {
    data,
    updateWosConfig,
    appendWosLog,
    importWosParticipants,
    pushToast,
  } = useApp();

  const wos = data.wosConfig;
  const stagingRows = wos.stagingRows || [];

  const [tab, setTab] = useState('token'); // token | logs
  const [tokenInput, setTokenInput] = useState('');
  const [baseUrlInput, setBaseUrlInput] = useState(wos.baseUrl || '');
  const [endpointInput, setEndpointInput] = useState(wos.endpointPath || '');
  const [busy, setBusy] = useState(false);

  const [oneTimeToken, setOneTimeToken] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);

  const [selectedAccounts, setSelectedAccounts] = useState(() =>
    stagingRows.map((r) => r.accountNo)
  );
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    setSelectedAccounts(stagingRows.map((r) => r.accountNo));
  }, [stagingRows]);

  const handleGenerateSampleToken = async () => {
    const newToken = generateSampleWosToken();
    const hash = await hashSha256(newToken);
    updateWosConfig({
      tokenHash: hash,
      tokenPreview: maskToken(newToken),
      tokenStatus: 'active',
      tokenUpdatedAt: new Date().toISOString(),
    });
    setTokenInput(newToken);
    setOneTimeToken(newToken);
    setCopiedToken(false);
    appendWosLog({
      method: 'POST',
      endpoint: '/api/wos/tokens/rotate',
      statusCode: 201,
      recordsCount: 1,
      message: 'Service token Induksi PPG berhasil dibuat (hash SHA-256 disimpan).',
    });
  };

  const handleCopyOneTimeToken = async () => {
    try {
      await navigator.clipboard.writeText(oneTimeToken);
      setCopiedToken(true);
      pushToast('Token WOS disalin ke clipboard.', 'success');
    } catch {
      pushToast('Gagal menyalin otomatis, silakan salin manual.', 'warning');
    }
  };

  const handleSavePastedToken = async () => {
    const clean = tokenInput.trim();
    if (!clean) {
      pushToast('Masukkan Service Token dari Web Induk terlebih dahulu (format WOS-...).', 'warning');
      return;
    }
    const hash = await hashSha256(clean);
    updateWosConfig(
      {
        baseUrl: baseUrlInput.trim(),
        endpointPath: endpointInput.trim(),
        tokenHash: hash,
        tokenPreview: maskToken(clean),
        tokenStatus: 'active',
        tokenUpdatedAt: new Date().toISOString(),
      },
      'Service Token terverifikasi & disimpan sebagai hash SHA-256.'
    );
    appendWosLog({
      method: 'PATCH',
      endpoint: '/api/wos/config',
      statusCode: 200,
      recordsCount: 0,
      message: `Konfigurasi koneksi Web Induk diperbarui (${maskToken(clean)}).`,
    });
  };

  const handleRevokeToken = () => {
    updateWosConfig(
      { tokenStatus: 'revoked' },
      'Token WOS dinonaktifkan. Tarik data dikunci hingga token baru diaktifkan.'
    );
    appendWosLog({
      method: 'DELETE',
      endpoint: '/api/wos/tokens/current',
      statusCode: 200,
      recordsCount: 0,
      message: 'Service token dinonaktifkan oleh Admin.',
    });
  };

  const handlePullToWosStaging = async () => {
    if (wos.tokenStatus !== 'active' || !wos.tokenHash) {
      pushToast('Aktifkan atau tempelkan Service Token WOS terlebih dahulu.', 'warning');
      appendWosLog({
        method: 'GET',
        endpoint: endpointInput || wos.endpointPath,
        statusCode: 401,
        recordsCount: 0,
        message: 'Unauthorized: Service token belum aktif.',
      });
      return;
    }

    setBusy(true);
    const fullUrl = `${baseUrlInput.replace(/\/$/, '')}${endpointInput}`;

    if (wos.mode === 'live') {
      try {
        const res = await fetch(fullUrl, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            ...(tokenInput.trim()
              ? {
                  Authorization: `Bearer ${tokenInput.trim()}`,
                  'X-Service-Token': tokenInput.trim(),
                }
              : {}),
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
        const json = await res.json();
        const rawList = Array.isArray(json) ? json : json.data || json.peserta || [];
        const normalized = rawList.map((r) => ({
          accountNo: r.accountNo || r.account_no || r.nomor_akun || r.no_akun || '',
          nik: r.nik || '',
          fullName: r.fullName || r.full_name || r.nama || r.nama_lengkap || '',
          email: r.email || '',
          prodi: r.prodi || r.program_studi || '-',
          kelas: r.kelas || '',
          statusLaporDiri: r.statusLaporDiri || r.status || 'Terverifikasi',
        }));
        updateWosConfig({
          stagingRows: normalized,
          lastSyncAt: new Date().toISOString(),
          lastSyncCount: normalized.length,
        });
        appendWosLog({
          method: 'GET',
          endpoint: endpointInput,
          statusCode: res.status,
          recordsCount: normalized.length,
          message: `Live pull berhasil ke Staging WOS (${normalized.length} data).`,
        });
        pushToast(
          `${normalized.length} data berhasil ditarik ke Staging WOS. Selanjutnya klik Impor ke Sistem Induksi.`,
          'success'
        );
      } catch (err) {
        appendWosLog({
          method: 'GET',
          endpoint: endpointInput,
          statusCode: 502,
          recordsCount: 0,
          message: `Gagal fetch live: ${err.message}`,
        });
        pushToast(`Koneksi live gagal: ${err.message}`, 'warning');
      } finally {
        setBusy(false);
      }
      return;
    }

    window.setTimeout(() => {
      setBusy(false);
      updateWosConfig({
        stagingRows: WOS_SIMULATED_RESPONSE,
        lastSyncAt: new Date().toISOString(),
        lastSyncCount: WOS_SIMULATED_RESPONSE.length,
      });
      appendWosLog({
        method: 'GET',
        endpoint: endpointInput,
        statusCode: 200,
        recordsCount: WOS_SIMULATED_RESPONSE.length,
        message: `[SIMULASI] ${WOS_SIMULATED_RESPONSE.length} mahasiswa ditarik ke Staging WOS.`,
      });
      pushToast(
        `${WOS_SIMULATED_RESPONSE.length} data mahasiswa ditarik ke Staging WOS. Klik "Impor ke Sistem Induksi" untuk memasukkannya ke Data Peserta.`,
        'success'
      );
    }, 450);
  };

  const toggleSelectRow = (accountNo) => {
    setSelectedAccounts((prev) =>
      prev.includes(accountNo) ? prev.filter((x) => x !== accountNo) : [...prev, accountNo]
    );
  };

  const toggleSelectAll = () => {
    if (selectedAccounts.length === stagingRows.length) {
      setSelectedAccounts([]);
    } else {
      setSelectedAccounts(stagingRows.map((r) => r.accountNo));
    }
  };

  const handleImportToInduksi = () => {
    const picked = stagingRows.filter((r) => selectedAccounts.includes(r.accountNo));
    if (picked.length === 0) return;
    importWosParticipants(picked);
    onNavigate?.('participants');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Web Of Services (WOS) — Sinkronisasi Web Induk
          </h2>
          <p className="text-sm text-slate-500">
            Langkah 1: Tarik data mahasiswa dari Web Induk ke <strong>Staging WOS</strong>. Langkah 2: Impor ke menu <strong>Data Peserta</strong> Sistem Induksi.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-2xl bg-slate-100 border border-slate-200/80 self-start">
          {[
            { id: 'token', label: 'Token & Tarik Data', icon: KeyRound },
            { id: 'logs', label: `Log Akses (${wos.logs?.length || 0})`, icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? 'bg-white text-brand-700 shadow-card border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Token WOS"
          value={wos.tokenStatus === 'active' ? 'AKTIF' : 'NON-AKTIF'}
          helper={wos.tokenPreview || 'Belum terhubung'}
          icon={ShieldCheck}
          tone={wos.tokenStatus === 'active' ? 'brand' : 'warning'}
        />
        <StatCard
          label="Staging WOS"
          value={stagingRows.length}
          helper={wos.lastSyncAt ? `Ditarik: ${formatDateTimeID(wos.lastSyncAt)}` : 'Belum tarik data'}
          icon={Database}
          tone="info"
          delay={0.05}
        />
        <StatCard
          label="Total Request API"
          value={wos.totalRequests || 0}
          helper={`Mode: ${wos.mode === 'live' ? 'Live Fetch' : 'Simulasi Web Induk'}`}
          icon={Activity}
          tone="neutral"
          delay={0.1}
        />
        <StatCard
          label="Sudah di Sistem Induksi"
          value={data.users.filter((u) => u.role === 'peserta' && u.source === 'wos').length}
          helper="Lihat di menu Data Peserta"
          icon={DownloadCloud}
          tone="brand"
          delay={0.15}
        />
      </div>

      {tab === 'token' ? (
        <div className="space-y-6">
          <Card className="space-y-5">
            <CardHeader
              title={`Konfigurasi Service Token — ${wos.serviceName}`}
              description="Hubungkan token dari Web Induk (SHA-256) lalu tarik data mahasiswa ke Staging WOS."
              action={
                <Button size="sm" variant="soft" icon={KeyRound} onClick={handleGenerateSampleToken}>
                  Buat Contoh Token (Simulasi)
                </Button>
              }
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-800">Mode Koneksi Web Induk</p>
                <p className="text-[11px] text-slate-500">
                  Pilih <strong>Simulasi</strong> untuk uji lokal, atau <strong>Live API</strong> untuk memanggil endpoint Web Induk asli.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => updateWosConfig({ mode: 'simulation' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    wos.mode === 'simulation'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Simulasi Web Induk
                </button>
                <button
                  type="button"
                  onClick={() => updateWosConfig({ mode: 'live' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    wos.mode === 'live'
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Live API (Fetch)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase">Base URL Web Induk</label>
                <input
                  type="url"
                  value={baseUrlInput}
                  onChange={(e) => setBaseUrlInput(e.target.value)}
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase">Endpoint Peserta</label>
                <input
                  type="text"
                  value={endpointInput}
                  onChange={(e) => setEndpointInput(e.target.value)}
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 uppercase">Service Token (WOS-...)</label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Tempel token WOS-xxxxxxxxxxxxxxxx-xxxxxxxxxxxxxxxx"
                  className={`${inputCls} font-mono text-xs flex-1`}
                />
                <Button variant="secondary" icon={ShieldCheck} onClick={handleSavePastedToken}>
                  Simpan Hash SHA-256
                </Button>
                <Button icon={DownloadCloud} disabled={busy} onClick={handlePullToWosStaging}>
                  {busy ? 'Menarik ke WOS...' : 'Tarik Data ke Staging WOS'}
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left">Layanan / Hash SHA-256</th>
                    <th className="px-4 py-3 text-left">Token Termasking</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="bg-white">
                  <tr>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{wos.serviceName}</p>
                      <p className="font-mono text-[11px] text-slate-400 truncate max-w-xs">
                        {wos.tokenHash ? `sha256: ${wos.tokenHash.slice(0, 28)}...` : 'Belum ada token tersimpan'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                      {wos.tokenPreview || '-'}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        tone={
                          wos.tokenStatus === 'active'
                            ? 'brand'
                            : wos.tokenStatus === 'revoked'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {wos.tokenStatus === 'active'
                          ? 'AKTIF'
                          : wos.tokenStatus === 'revoked'
                          ? 'NON-AKTIF'
                          : 'BELUM DIATUR'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={RefreshCw}
                          onClick={handleGenerateSampleToken}
                        >
                          Rotasi
                        </Button>
                        {wos.tokenStatus === 'active' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Power}
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={handleRevokeToken}
                          >
                            Non-aktifkan
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {/* Staging WOS Table (Data sudah di sistem WOS, siap diimpor ke Sistem Induksi) */}
          {stagingRows.length > 0 ? (
            <Card className="space-y-4 border-brand-200 bg-brand-50/20">
              <CardHeader
                title={`Data Staging Sistem WOS (${stagingRows.length} Mahasiswa)`}
                description="Data ini sudah ditarik ke Sistem WOS. Pilih mahasiswa lalu klik Impor ke Sistem Induksi (Data Peserta)."
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Code2}
                      onClick={() => setShowRawJson((v) => !v)}
                    >
                      {showRawJson ? 'Lihat Tabel' : 'Lihat JSON'}
                    </Button>
                    <Button
                      size="sm"
                      iconRight={ArrowRight}
                      disabled={selectedAccounts.length === 0}
                      onClick={handleImportToInduksi}
                    >
                      Impor ke Sistem Induksi ({selectedAccounts.length})
                    </Button>
                  </div>
                }
              />

              {showRawJson ? (
                <pre className="p-4 rounded-2xl bg-slate-900 text-emerald-300 text-xs font-mono overflow-x-auto max-h-80">
                  {JSON.stringify({ ok: true, source: wos.serviceName, data: stagingRows }, null, 2)}
                </pre>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 text-left w-12">
                          <button type="button" onClick={toggleSelectAll}>
                            {selectedAccounts.length === stagingRows.length ? (
                              <CheckSquare className="w-5 h-5 text-brand-700" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-400" />
                            )}
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left">Nomor Akun</th>
                        <th className="px-4 py-3 text-left">NIK</th>
                        <th className="px-4 py-3 text-left">Nama Mahasiswa</th>
                        <th className="px-4 py-3 text-left">Program Studi</th>
                        <th className="px-4 py-3 text-left">Kelas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stagingRows.map((row) => {
                        const checked = selectedAccounts.includes(row.accountNo);
                        return (
                          <tr key={row.accountNo} className={checked ? 'bg-brand-50/40' : ''}>
                            <td className="px-4 py-2.5">
                              <button type="button" onClick={() => toggleSelectRow(row.accountNo)}>
                                {checked ? (
                                  <CheckSquare className="w-5 h-5 text-brand-700" />
                                ) : (
                                  <Square className="w-5 h-5 text-slate-400" />
                                )}
                              </button>
                            </td>
                            <td className="px-4 py-2.5 font-bold tabular-nums">{row.accountNo}</td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                              {maskNik(row.nik)}
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-slate-900">
                              {row.fullName}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">{row.prodi}</td>
                            <td className="px-4 py-2.5">
                              <Badge tone="neutral">{row.kelas || '-'}</Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}
        </div>
      ) : (
        <Card className="space-y-4">
          <CardHeader
            title="Log Akses Web Of Services"
            description="Riwayat pembuatan/rotasi token dan permintaan tarik data mahasiswa."
          />
          {!wos.logs || wos.logs.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="Belum ada log aktivitas API"
              description="Aktivitas token dan penarikan data mahasiswa akan tercatat otomatis di sini."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left">Waktu</th>
                    <th className="px-4 py-3 text-left">Method</th>
                    <th className="px-4 py-3 text-left">Endpoint</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Data</th>
                    <th className="px-4 py-3 text-left">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white text-xs">
                  {wos.logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500 tabular-nums">
                        {formatDateTimeID(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-800">{log.method}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{log.endpoint}</td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            log.statusCode >= 200 && log.statusCode < 300 ? 'brand' : 'danger'
                          }
                        >
                          {log.statusCode}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">{log.recordsCount}</td>
                      <td className="px-4 py-3 text-slate-600">{log.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Modal Token Berhasil Dibuat (1x Tampil) */}
      <Modal
        open={Boolean(oneTimeToken)}
        onClose={() => setOneTimeToken('')}
        title={`Token Berhasil Dibuat — ${wos.serviceName}`}
        size="md"
        footer={
          <Button
            className="bg-sky-700 border-sky-700 hover:bg-sky-800"
            onClick={() => setOneTimeToken('')}
          >
            Saya Sudah Menyalin Token
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/80 text-amber-900 space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              Simpan Token Ini Sekarang (Tampil 1 Kali)
            </div>
            <p className="text-xs leading-relaxed text-amber-800">
              Demi keamanan, sistem hanya menyimpan hash SHA-256. Setelah jendela ini ditutup,
              token utuh tidak dapat dilihat kembali (harus rotasi baru jika lupa).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 px-4 py-3 rounded-xl bg-slate-900 text-emerald-300 font-mono text-xs sm:text-sm break-all select-all">
              {oneTimeToken}
            </div>
            <Button
              variant="primary"
              icon={copiedToken ? Check : Copy}
              onClick={handleCopyOneTimeToken}
            >
              {copiedToken ? 'Disalin' : 'Salin'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
