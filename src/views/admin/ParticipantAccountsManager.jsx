import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  Power,
  Edit3,
  Search,
  Copy,
  Check,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { maskNik } from '../../utils/security.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function ParticipantAccountsManager({ onNavigate }) {
  const { data, saveUserAccount, toggleUserActive, inspectUserAsAdmin, pushToast } = useApp();
  const [query, setQuery] = useState('');
  const [showNik, setShowNik] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [editUser, setEditUser] = useState(null);

  const pesertaList = useMemo(
    () => data.users.filter((u) => u.role === 'peserta'),
    [data.users]
  );

  const filtered = useMemo(() => {
    if (!query.trim()) return pesertaList;
    const q = query.trim().toLowerCase();
    return pesertaList.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.accountNo.toLowerCase().includes(q) ||
        String(p.nik || '').toLowerCase().includes(q)
    );
  }, [pesertaList, query]);

  const handleCopy = async (user) => {
    try {
      await navigator.clipboard.writeText(`Nomor Akun: ${user.accountNo}\nNIK (Password): ${user.nik}`);
      setCopiedId(user.id);
      pushToast(`Kredensial ${user.fullName} disalin.`, 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      pushToast('Gagal menyalin otomatis.', 'warning');
    }
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editUser) return;
    const ok = saveUserAccount(editUser);
    if (ok) setEditUser(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Akun Peserta (Nomor Akun &amp; NIK)</h2>
        <p className="text-sm text-slate-500">
          Kelola kredensial login peserta. Setiap peserta masuk menggunakan <strong>Nomor Akun</strong> dan <strong>NIK</strong> sebagai password.
        </p>
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Kredensial Login Peserta (${filtered.length})`}
          description="Aktif/non-aktifkan akses login, perbarui NIK, atau uji login langsung."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nomor akun, nama, NIK..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-9 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={showNik ? EyeOff : Eye}
                onClick={() => setShowNik((v) => !v)}
              >
                {showNik ? 'Sembunyikan NIK' : 'Tampilkan NIK'}
              </Button>
            </div>
          }
        />

        {pesertaList.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="Belum ada akun Peserta"
            description="Impor data peserta terlebih dahulu melalui menu Web Of Services (WOS) → Data Peserta."
            action={
              <Button icon={Users} onClick={() => onNavigate?.('participants')}>
                Buka Data Peserta
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Nomor Akun (Username)</th>
                  <th className="px-4 py-3 text-left">NIK (Password)</th>
                  <th className="px-4 py-3 text-left">Nama Peserta</th>
                  <th className="px-4 py-3 text-left">Status Akun</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((p) => {
                  const active = p.isActive !== false;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold tabular-nums text-slate-900">
                        {p.accountNo}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {showNik ? p.nik : maskNik(p.nik)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{p.fullName}</td>
                      <td className="px-4 py-3">
                        <Badge tone={active ? 'brand' : 'neutral'}>
                          {active ? 'AKTIF' : 'NON-AKTIF'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => inspectUserAsAdmin(p.id)}
                            className="p-2 rounded-lg text-brand-700 bg-brand-50 hover:bg-brand-100 transition-colors"
                            title="Lihat progres Peserta (Mode Baca Saja)"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(p)}
                            className="p-2 rounded-lg text-slate-500 hover:text-brand-700 hover:bg-brand-50"
                            title="Salin Nomor Akun & NIK"
                          >
                            {copiedId === p.id ? (
                              <Check className="w-4 h-4 text-brand-700" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditUser({ ...p })}
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            title="Ubah Nomor Akun / NIK"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleUserActive(p.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50"
                            title={active ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                          >
                            <Power className="w-4 h-4" />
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
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title="Ubah Kredensial Akun Peserta"
        description="Perbarui Nomor Akun atau NIK yang digunakan peserta sebagai password login."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditUser(null)}>
              Batal
            </Button>
            <Button type="submit" form="edit-peserta-acc-form">
              Simpan Perubahan
            </Button>
          </>
        }
      >
        {editUser ? (
          <form id="edit-peserta-acc-form" onSubmit={handleSaveEdit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Nama Peserta</label>
              <input
                type="text"
                required
                value={editUser.fullName}
                onChange={(e) => setEditUser({ ...editUser, fullName: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Nomor Akun (Username)</label>
              <input
                type="text"
                required
                value={editUser.accountNo}
                onChange={(e) => setEditUser({ ...editUser, accountNo: e.target.value })}
                className={`${inputCls} font-bold tabular-nums`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">NIK (Password Login)</label>
              <input
                type="text"
                required
                value={editUser.nik}
                onChange={(e) => setEditUser({ ...editUser, nik: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
