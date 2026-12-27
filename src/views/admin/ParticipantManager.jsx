import React, { useMemo, useState } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Eye,
  EyeOff,
  Search,
  Download,
  UploadCloud,
  FileSpreadsheet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { maskNik } from '../../utils/security.js';
import {
  downloadPesertaTemplateXlsx,
  exportPesertaToXlsx,
  parsePesertaXlsx,
} from '../../utils/excelHelper.js';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const emptyManual = {
  accountNo: '',
  nik: '',
  nim: '',
  fullName: '',
  prodi: '',
  kelas: '',
  namaWaliKelas: '',
  nomorWaliKelas: '',
};

export function ParticipantManager() {
  const {
    data,
    saveUserAccount,
    deleteUserAccount,
    importParticipantsBatch,
    inspectUserAsAdmin,
    pushToast,
  } = useApp();

  const pesertaList = useMemo(
    () => data.users.filter((u) => u.role === 'peserta'),
    [data.users]
  );

  const [searchPeserta, setSearchPeserta] = useState('');
  const [showNik, setShowNik] = useState(false);
  const [manualModal, setManualModal] = useState(false);
  const [manualForm, setManualForm] = useState(emptyManual);
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState('');

  const filteredPeserta = useMemo(() => {
    if (!searchPeserta.trim()) return pesertaList;
    const q = searchPeserta.trim().toLowerCase();
    return pesertaList.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.accountNo.toLowerCase().includes(q) ||
        (p.nim || '').toLowerCase().includes(q) ||
        (p.prodi || '').toLowerCase().includes(q) ||
        (p.kelas || '').toLowerCase().includes(q)
    );
  }, [pesertaList, searchPeserta]);

  const handleManualAdd = (e) => {
    e.preventDefault();
    const ok = saveUserAccount({
      ...manualForm,
      nim: manualForm.nim || manualForm.accountNo,
      role: 'peserta',
      source: 'manual',
    });
    if (ok) {
      setManualForm(emptyManual);
      setManualModal(false);
    }
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parsePesertaXlsx(file);
      if (parsed.length === 0) {
        pushToast(
          'Tidak ada baris valid. Pastikan kolom Nomor Akun, NIK, dan Nama Lengkap terisi.',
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

  const uniqueClasses = useMemo(
    () => new Set(pesertaList.map((p) => p.kelas).filter(Boolean)).size,
    [pesertaList]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Data Peserta Sistem Induksi
          </h2>
          <p className="text-sm text-slate-500">
            Kelola peserta menggunakan <strong>Template, Import &amp; Export Excel (.xlsx)</strong> atau tambah manual.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={downloadPesertaTemplateXlsx}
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
            disabled={pesertaList.length === 0}
            onClick={() => exportPesertaToXlsx(pesertaList)}
          >
            Export .xlsx
          </Button>
          <Button icon={UserPlus} onClick={() => setManualModal(true)}>
            Tambah Manual
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Peserta" value={pesertaList.length} icon={Users} tone="brand" />
        <StatCard
          label="Jumlah Kelas"
          value={uniqueClasses}
          icon={FileSpreadsheet}
          tone="info"
          delay={0.05}
        />
        <StatCard
          label="Sumber Excel"
          value={pesertaList.filter((p) => p.source === 'excel').length}
          icon={UploadCloud}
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
                  placeholder="Cari nama, akun, NIM, kelas..."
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
            title="Belum ada peserta terdaftar"
            description="Unduh Template .xlsx, isi data peserta (Nomor Akun, NIK, NIM, Nama Lengkap, Bidang Studi, Kelas, Nama Wali Kelas, Nomor Wali Kelas), lalu klik Import .xlsx."
            action={
              <Button icon={Download} onClick={downloadPesertaTemplateXlsx}>
                Download Template .xlsx
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Nomor Akun / NIM</th>
                  <th className="px-4 py-3 text-left">NIK</th>
                  <th className="px-4 py-3 text-left">Nama Lengkap</th>
                  <th className="px-4 py-3 text-left">Bidang Studi</th>
                  <th className="px-4 py-3 text-left">Kelas</th>
                  <th className="px-4 py-3 text-left">Wali Kelas</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredPeserta.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold tabular-nums text-slate-900">{p.accountNo}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        NIM: {p.nim || p.accountNo}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {showNik ? p.nik : maskNik(p.nik)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.fullName}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{p.prodi || '-'}</td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{p.kelas || '-'}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-slate-800">
                        {p.namaWaliKelas || '-'}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {p.nomorWaliKelas || '-'}
                      </p>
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

      {/* Modal Tambah Manual */}
      <Modal
        open={manualModal}
        onClose={() => setManualModal(false)}
        title="Tambah Peserta Manual"
        description="Isi seluruh informasi peserta sesuai format template."
        size="lg"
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Nomor Akun *</label>
              <input
                type="text"
                required
                value={manualForm.accountNo}
                onChange={(e) => setManualForm({ ...manualForm, accountNo: e.target.value })}
                placeholder="2026010001"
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
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">NIM</label>
              <input
                type="text"
                value={manualForm.nim}
                onChange={(e) => setManualForm({ ...manualForm, nim: e.target.value })}
                placeholder="2601100001"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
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
              <label className="text-xs font-bold text-slate-600">Kelas</label>
              <input
                type="text"
                value={manualForm.kelas}
                onChange={(e) => setManualForm({ ...manualForm, kelas: e.target.value })}
                placeholder="PPG-B1-A"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Bidang Studi</label>
              <input
                type="text"
                value={manualForm.prodi}
                onChange={(e) => setManualForm({ ...manualForm, prodi: e.target.value })}
                placeholder="Pendidikan Matematika"
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Nama Wali Kelas</label>
              <input
                type="text"
                value={manualForm.namaWaliKelas}
                onChange={(e) => setManualForm({ ...manualForm, namaWaliKelas: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Nomor Wali Kelas</label>
              <input
                type="text"
                value={manualForm.nomorWaliKelas}
                onChange={(e) => setManualForm({ ...manualForm, nomorWaliKelas: e.target.value })}
                placeholder="0812..."
                className={inputCls}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Preview Import Excel Peserta */}
      <Modal
        open={importRows.length > 0}
        onClose={() => setImportRows([])}
        title={`Konfirmasi Import Excel (${importFileName})`}
        description={`Ditemukan ${importRows.length} data peserta valid. Periksa sebelum menyimpan ke sistem.`}
        size="2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportRows([])}>
              Batal
            </Button>
            <Button
              icon={UploadCloud}
              onClick={() => {
                importParticipantsBatch(importRows);
                setImportRows([]);
              }}
            >
              Simpan {importRows.length} Peserta
            </Button>
          </>
        }
      >
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left">Nomor Akun</th>
                <th className="px-3 py-2 text-left">NIK</th>
                <th className="px-3 py-2 text-left">NIM</th>
                <th className="px-3 py-2 text-left">Nama Lengkap</th>
                <th className="px-3 py-2 text-left">Bidang Studi</th>
                <th className="px-3 py-2 text-left">Kelas</th>
                <th className="px-3 py-2 text-left">Wali Kelas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {importRows.map((r) => (
                <tr key={r.accountNo}>
                  <td className="px-3 py-2 font-bold tabular-nums">{r.accountNo}</td>
                  <td className="px-3 py-2 font-mono">{maskNik(r.nik)}</td>
                  <td className="px-3 py-2 tabular-nums">{r.nim}</td>
                  <td className="px-3 py-2 font-semibold">{r.fullName}</td>
                  <td className="px-3 py-2">{r.prodi || '-'}</td>
                  <td className="px-3 py-2">{r.kelas || '-'}</td>
                  <td className="px-3 py-2">
                    {r.namaWaliKelas || '-'} ({r.nomorWaliKelas || '-'})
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
