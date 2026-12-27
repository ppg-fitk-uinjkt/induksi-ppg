import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Users,
  Edit3,
  Trash2,
  Power,
  Eye,
  EyeOff,
  Search,
  FileSpreadsheet,
  Download,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  downloadFacilitatorTemplateXlsx,
  exportFacilitatorsToXlsx,
  parseFacilitatorXlsx,
} from '../../utils/excelHelper.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const emptyForm = {
  id: null,
  accountNo: '',
  fullName: '',
  email: '',
  nik: '', // password login fasilitator
  role: 'fasilitator',
  isActive: true,
};

export function FacilitatorManager() {
  const {
    data,
    saveUserAccount,
    toggleUserActive,
    deleteUserAccount,
    importFacilitatorsBatch,
    inspectUserAsAdmin,
    pushToast,
  } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [query, setQuery] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState('');

  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  const filtered = useMemo(() => {
    if (!query.trim()) return facilitators;
    const q = query.trim().toLowerCase();
    return facilitators.filter(
      (f) =>
        f.fullName.toLowerCase().includes(q) ||
        f.accountNo.toLowerCase().includes(q) ||
        (f.email || '').toLowerCase().includes(q)
    );
  }, [facilitators, query]);

  const openCreate = () => {
    const nextNum = String(facilitators.length + 1).padStart(3, '0');
    setForm({
      ...emptyForm,
      accountNo: `FAS${nextNum}`,
      nik: `fas${nextNum}`,
    });
    setModalOpen(true);
  };

  const openEdit = (fas) => {
    setForm({
      id: fas.id,
      accountNo: fas.accountNo,
      fullName: fas.fullName,
      email: fas.email || '',
      nik: fas.nik,
      role: 'fasilitator',
      isActive: fas.isActive !== false,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.accountNo.trim() || !form.fullName.trim() || !form.nik.trim()) return;
    const ok = saveUserAccount({
      ...form,
      source: 'manual',
    });
    if (ok) setModalOpen(false);
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseFacilitatorXlsx(file);
      if (parsed.length === 0) {
        pushToast(
          'Tidak ada baris valid di file Excel. Pastikan kolom "Nomor Akun" & "Nama Lengkap" terisi.',
          'warning'
        );
      } else {
        setImportRows(parsed);
        setImportFileName(file.name);
      }
    } catch (err) {
      pushToast(`Gagal membaca file Excel: ${err.message}`, 'warning');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Manajemen Akun Fasilitator</h2>
          <p className="text-sm text-slate-500">
            Buat manual atau gunakan fitur <strong>Template, Import &amp; Export Excel (.xlsx)</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={downloadFacilitatorTemplateXlsx}
          >
            Template .xlsx
          </Button>
          <label className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-xl border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100 cursor-pointer transition-colors">
            <UploadCloud className="w-4 h-4" />
            Import .xlsx
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUpload}
              className="hidden"
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            icon={FileSpreadsheet}
            disabled={facilitators.length === 0}
            onClick={() => exportFacilitatorsToXlsx(facilitators)}
          >
            Export .xlsx
          </Button>
          <Button icon={UserPlus} onClick={openCreate}>
            Buat Akun
          </Button>
        </div>
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Daftar Fasilitator (${facilitators.length})`}
          description="Fasilitator login menggunakan Nomor Akun dan Password yang ditetapkan di sini."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari fasilitator..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-9 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={showPasswords ? EyeOff : Eye}
                onClick={() => setShowPasswords((v) => !v)}
              >
                {showPasswords ? 'Sembunyikan' : 'Lihat Password'}
              </Button>
            </div>
          }
        />

        {facilitators.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada akun Fasilitator"
            description="Mulai simulasi dengan membuat akun fasilitator pertama. Setelah dibuat, akun dapat langsung diuji login dan digunakan untuk plotting peserta."
            action={
              <Button icon={UserPlus} onClick={openCreate}>
                Buat Fasilitator Pertama
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Nomor Akun</th>
                  <th className="px-4 py-3 text-left">Nama &amp; Email</th>
                  <th className="px-4 py-3 text-left">Password</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((fas) => {
                  const plotCount = new Set(
                    data.plotting
                      .filter((p) => p.facilitatorId === fas.id)
                      .map((p) => p.participantId)
                  ).size;
                  const active = fas.isActive !== false;
                  return (
                    <tr key={fas.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold tabular-nums text-slate-900">
                        {fas.accountNo}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{fas.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {fas.email || '-'} • {plotCount} peserta bimbingan
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {showPasswords ? fas.nik : '••••••••'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={active ? 'brand' : 'neutral'}>
                          {active ? 'AKTIF' : 'NON-AKTIF'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => inspectUserAsAdmin(fas.id)}
                            className="p-2 rounded-lg text-brand-700 bg-brand-50 hover:bg-brand-100 transition-colors"
                            title="Lihat progres Fasilitator (Mode Baca Saja)"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(fas)}
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            title="Edit akun"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleUserActive(fas.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50"
                            title={active ? 'Nonaktifkan' : 'Aktifkan'}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteUserAccount(fas.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Hapus akun"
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
        title={form.id ? 'Edit Akun Fasilitator' : 'Buat Akun Fasilitator Baru'}
        description="Kredensial ini digunakan fasilitator untuk masuk, mengabsen peserta bimbingan, menilai tugas, dan menerbitkan Berita Acara."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="fasilitator-form">
              Simpan Akun
            </Button>
          </>
        }
      >
        <form id="fasilitator-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Nomor Akun *</label>
              <input
                type="text"
                required
                value={form.accountNo}
                onChange={(e) => setForm({ ...form, accountNo: e.target.value })}
                placeholder="FAS001"
                className={`${inputCls} font-semibold uppercase tabular-nums`}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Password Akses *</label>
              <input
                type="text"
                required
                value={form.nik}
                onChange={(e) => setForm({ ...form, nik: e.target.value })}
                placeholder="Minimal 6 karakter"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600">Nama Lengkap &amp; Gelar *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Contoh: Dr. Hendra Kurniawan, M.Pd."
              className={inputCls}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600">Email Institusi</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="nama@fitk-uinjkt.ac.id"
              className={inputCls}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Preview Import Excel Fasilitator */}
      <Modal
        open={importRows.length > 0}
        onClose={() => setImportRows([])}
        title={`Konfirmasi Import Excel (${importFileName})`}
        description={`Ditemukan ${importRows.length} data fasilitator valid. Periksa sebelum menyimpan ke sistem.`}
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportRows([])}>
              Batal
            </Button>
            <Button
              icon={UploadCloud}
              onClick={() => {
                importFacilitatorsBatch(importRows);
                setImportRows([]);
              }}
            >
              Simpan {importRows.length} Fasilitator
            </Button>
          </>
        }
      >
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5 text-left">Nomor Akun</th>
                <th className="px-3 py-2.5 text-left">Nama Lengkap</th>
                <th className="px-3 py-2.5 text-left">Email</th>
                <th className="px-3 py-2.5 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {importRows.map((r) => (
                <tr key={r.accountNo}>
                  <td className="px-3 py-2 font-bold tabular-nums">{r.accountNo}</td>
                  <td className="px-3 py-2 font-semibold">{r.fullName}</td>
                  <td className="px-3 py-2 text-slate-600">{r.email || '-'}</td>
                  <td className="px-3 py-2">
                    <Badge tone={r.isActive ? 'brand' : 'neutral'}>
                      {r.isActive ? 'AKTIF' : 'NON-AKTIF'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
