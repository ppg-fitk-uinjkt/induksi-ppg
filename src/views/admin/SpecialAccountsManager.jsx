import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  ShieldCheck,
  Eye,
  UserPlus,
  Pencil,
  Trash2,
  Power,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const emptyForm = {
  id: '',
  accountNo: '',
  fullName: '',
  email: '',
  nik: '',
  role: 'monitoring',
  isActive: true,
};

export function SpecialAccountsManager() {
  const { data, currentUser, saveUserAccount, toggleUserActive, deleteUserAccount, pushToast } =
    useApp();

  const specialAccounts = useMemo(
    () => data.users.filter((u) => u.role === 'admin' || u.role === 'monitoring'),
    [data.users]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const monitoringUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/monitoring` : '/monitoring';

  const adminCount = specialAccounts.filter((u) => u.role === 'admin').length;
  const monitorCount = specialAccounts.filter((u) => u.role === 'monitoring').length;

  const openCreate = () => {
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (acc) => {
    setForm({
      id: acc.id,
      accountNo: acc.accountNo || '',
      fullName: acc.fullName || '',
      email: acc.email || '',
      nik: '',
      role: acc.role || 'monitoring',
      isActive: acc.isActive !== false,
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.accountNo.trim() || !form.fullName.trim()) {
      pushToast('Username / Nomor Akun dan Nama Lengkap wajib diisi.', 'warning');
      return;
    }
    if (!form.id && !form.nik.trim()) {
      pushToast('Password akses wajib diisi untuk akun baru.', 'warning');
      return;
    }
    const payload = {
      id: form.id || undefined,
      accountNo: form.accountNo.trim(),
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      role: form.role === 'admin' ? 'admin' : 'monitoring',
      isActive: form.isActive,
      source: 'manual',
    };
    if (form.nik.trim()) {
      payload.nik = form.nik.trim();
    }
    const ok = saveUserAccount(payload);
    if (ok) {
      setModalOpen(false);
      setForm(emptyForm);
    }
  };

  const handleCopyMonitoringUrl = async () => {
    try {
      await navigator.clipboard.writeText(monitoringUrl);
      setCopiedUrl(true);
      pushToast('Link /monitoring disalin ke clipboard.', 'success');
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      pushToast(`Link portal monitoring: ${monitoringUrl}`, 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Akun Khusus (Admin &amp; Monitoring)
          </h2>
          <p className="text-sm text-slate-500">
            Kelola akun berhak akses penuh (<strong>Admin</strong>) dan akun khusus{' '}
            <strong>Monitoring</strong> pada database &amp; sheet <code>Users</code> yang sama.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={copiedUrl ? Check : Copy} onClick={handleCopyMonitoringUrl}>
            {copiedUrl ? 'Disalin' : 'Salin Link /monitoring'}
          </Button>
          <a
            href="/monitoring"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Buka /monitoring
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <Button icon={UserPlus} onClick={openCreate}>
            Tambah Akun Khusus
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Akun Khusus"
          value={specialAccounts.length}
          helper="Tersimpan di sheet Users"
          icon={KeyRound}
          tone="neutral"
        />
        <StatCard
          label="Hak Akses Penuh (Admin)"
          value={adminCount}
          helper="Akses penuh seluruh pengaturan & data"
          icon={ShieldCheck}
          tone="brand"
        />
        <StatCard
          label="Hak Akses Monitor"
          value={monitorCount}
          helper="Khusus Monitor Presensi, Tugas, BA & Unduh BA"
          icon={Eye}
          tone="info"
        />
      </div>

      <Card className="space-y-4">
        <CardHeader
          title="Daftar Akun Khusus"
          description={`Portal monitoring dapat diakses langsung melalui ${monitoringUrl}`}
        />

        {specialAccounts.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="Belum ada Akun Khusus di database"
            description="Tambahkan akun Admin atau Monitoring baru agar tersimpan di sheet Users."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Username / No. Akun</th>
                  <th className="px-4 py-3 text-left">Nama Lengkap</th>
                  <th className="px-4 py-3 text-left">Email</th>
                  <th className="px-4 py-3 text-left">Hak Akses</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {specialAccounts.map((acc) => {
                  const isSelf = acc.id === currentUser?.id;
                  const isEnvAdmin = acc.id === 'adm-env';
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold tabular-nums text-slate-800">
                        {acc.accountNo}
                        {isSelf ? (
                          <span className="ml-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-brand-50 text-brand-700">
                            Anda
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{acc.fullName}</td>
                      <td className="px-4 py-3 text-slate-600">{acc.email || '-'}</td>
                      <td className="px-4 py-3">
                        {acc.role === 'admin' ? (
                          <Badge tone="brand" icon={ShieldCheck}>
                            Hak Akses Penuh (Admin)
                          </Badge>
                        ) : (
                          <Badge tone="info" icon={Eye}>
                            Hak Akses Monitor (/monitoring)
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {acc.isActive === false ? (
                          <Badge tone="danger">Non-Aktif</Badge>
                        ) : (
                          <Badge tone="brand">Aktif</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isEnvAdmin}
                            onClick={() => openEdit(acc)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-700 hover:bg-brand-50 disabled:opacity-40"
                            title={isEnvAdmin ? 'Akun .env dikelola melalui environment' : 'Edit Akun'}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || isEnvAdmin}
                            onClick={() => toggleUserActive(acc.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 disabled:opacity-40"
                            title="Aktif / Non-aktifkan"
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || isEnvAdmin}
                            onClick={() => deleteUserAccount(acc.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                            title="Hapus Akun"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Akun Khusus' : 'Tambah Akun Khusus'}
        description="Akun disimpan ke database & Google Sheets pada sheet Users yang sama."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="special-account-form">
              Simpan Akun
            </Button>
          </>
        }
      >
        <form id="special-account-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Username / Nomor Akun *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: MON001 / ADM002"
                value={form.accountNo}
                onChange={(e) => setForm((f) => ({ ...f, accountNo: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password Akses {form.id ? '(Kosongkan jika tidak diubah)' : '*'}
              </label>
              <input
                type="text"
                required={!form.id}
                placeholder={form.id ? 'Isi untuk mengganti password' : 'Masukkan password'}
                value={form.nik}
                onChange={(e) => setForm((f) => ({ ...f, nik: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Pimpinan / Tim Monitoring FITK"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email (Opsional)</label>
            <input
              type="email"
              placeholder="monitoring@uinjkt.ac.id"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Hak Akses *</label>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className={inputCls}
            >
              <option value="monitoring">
                Hak Akses Monitor — Khusus /monitoring (Presensi, Tugas, BA, Unduh BA)
              </option>
              <option value="admin">
                Hak Akses Penuh (Admin) — Seluruh menu &amp; pengaturan sistem
              </option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
