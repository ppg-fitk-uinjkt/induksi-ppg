import React, { useMemo, useState } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Eye,
  EyeOff,
  Search,
  DownloadCloud,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { maskNik } from '../../utils/security.js';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function ParticipantManager({ onNavigate }) {
  const {
    data,
    saveUserAccount,
    deleteUserAccount,
    importWosParticipants,
    inspectUserAsAdmin,
  } = useApp();

  const pesertaList = useMemo(
    () => data.users.filter((u) => u.role === 'peserta'),
    [data.users]
  );
  const stagingRows = data.wosConfig?.stagingRows || [];

  const [searchPeserta, setSearchPeserta] = useState('');
  const [showNik, setShowNik] = useState(false);
  const [manualModal, setManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    accountNo: '',
    nik: '',
    fullName: '',
    prodi: '',
    email: '',
  });

  const filteredPeserta = useMemo(() => {
    if (!searchPeserta.trim()) return pesertaList;
    const q = searchPeserta.trim().toLowerCase();
    return pesertaList.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.accountNo.toLowerCase().includes(q) ||
        (p.prodi || '').toLowerCase().includes(q)
    );
  }, [pesertaList, searchPeserta]);

  const handleManualAdd = (e) => {
    e.preventDefault();
    const ok = saveUserAccount({
      ...manualForm,
      role: 'peserta',
      source: 'manual',
    });
    if (ok) {
      setManualForm({ accountNo: '', nik: '', fullName: '', prodi: '', email: '' });
      setManualModal(false);
    }
  };

  const wosCount = pesertaList.filter((p) => p.source === 'wos').length;
  const manualCount = pesertaList.filter((p) => p.source !== 'wos').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Data Peserta Sistem Induksi
          </h2>
          <p className="text-sm text-slate-500">
            Daftar resmi mahasiswa yang sudah diimpor dari sistem <strong>Web Of Services (WOS)</strong> atau ditambahkan manual ke Web Induksi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stagingRows.length > 0 ? (
            <Button
              variant="soft"
              icon={DownloadCloud}
              onClick={() => importWosParticipants(stagingRows)}
            >
              Impor dari Staging WOS ({stagingRows.length})
            </Button>
          ) : null}
          <Button icon={UserPlus} onClick={() => setManualModal(true)}>
            Tambah Manual
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Peserta Induksi" value={pesertaList.length} icon={Users} tone="brand" />
        <StatCard
          label="Sumber Web Of Services"
          value={wosCount}
          helper={`${stagingRows.length} data di staging WOS`}
          icon={DownloadCloud}
          tone="info"
          delay={0.05}
        />
        <StatCard
          label="Input Manual"
          value={manualCount}
          icon={UserPlus}
          tone="neutral"
          delay={0.1}
        />
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Daftar Peserta Terdaftar (${filteredPeserta.length})`}
          description="Peserta masuk menggunakan Nomor Akun dan NIK sebagai password."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nama, akun, prodi..."
                  value={searchPeserta}
                  onChange={(e) => setSearchPeserta(e.target.value)}
                  className="h-9 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={showNik ? EyeOff : Eye}
                onClick={() => setShowNik((v) => !v)}
              >
                {showNik ? 'Sembunyikan NIK' : 'Lihat NIK'}
              </Button>
            </div>
          }
        />

        {pesertaList.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada peserta di Sistem Induksi"
            description={
              stagingRows.length > 0
                ? `Tersedia ${stagingRows.length} mahasiswa yang sudah ditarik di Staging WOS. Klik tombol Impor untuk memasukkannya ke Sistem Induksi.`
                : 'Buka menu Web Of Services (WOS) terlebih dahulu untuk menarik data mahasiswa dari Web Induk, lalu impor ke sini.'
            }
            action={
              stagingRows.length > 0 ? (
                <Button icon={DownloadCloud} onClick={() => importWosParticipants(stagingRows)}>
                  Impor {stagingRows.length} Data dari WOS
                </Button>
              ) : (
                <Button iconRight={ArrowRight} onClick={() => onNavigate?.('wos')}>
                  Buka Web Of Services (WOS)
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Nomor Akun</th>
                  <th className="px-4 py-3 text-left">NIK (Password)</th>
                  <th className="px-4 py-3 text-left">Nama Peserta</th>
                  <th className="px-4 py-3 text-left">Program Studi</th>
                  <th className="px-4 py-3 text-left">Sumber</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredPeserta.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold tabular-nums text-slate-900">
                      {p.accountNo}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {showNik ? p.nik : maskNik(p.nik)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{p.prodi}</td>
                    <td className="px-4 py-3">
                      <Badge tone={p.source === 'wos' ? 'info' : 'neutral'}>
                        {p.source === 'wos' ? 'WOS' : 'Manual'}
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
                          onClick={() => deleteUserAccount(p.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Hapus peserta"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={manualModal}
        onClose={() => setManualModal(false)}
        title="Tambah Peserta Manual"
        description="Gunakan hanya jika ada peserta susulan yang belum masuk melalui Web Of Services."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setManualModal(false)}>
              Batal
            </Button>
            <Button type="submit" form="manual-peserta-form">
              Simpan Peserta
            </Button>
          </>
        }
      >
        <form id="manual-peserta-form" onSubmit={handleManualAdd} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Nomor Akun *</label>
              <input
                type="text"
                required
                value={manualForm.accountNo}
                onChange={(e) => setManualForm({ ...manualForm, accountNo: e.target.value })}
                placeholder="2026010099"
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">NIK (Password) *</label>
              <input
                type="text"
                required
                value={manualForm.nik}
                onChange={(e) => setManualForm({ ...manualForm, nik: e.target.value })}
                placeholder="16 digit NIK"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={manualForm.fullName}
              onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">Program Studi</label>
            <input
              type="text"
              value={manualForm.prodi}
              onChange={(e) => setManualForm({ ...manualForm, prodi: e.target.value })}
              className={inputCls}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
