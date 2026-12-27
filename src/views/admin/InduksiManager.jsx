import React, { useState } from 'react';
import {
  Plus,
  MapPin,
  UserCheck,
  Edit3,
  FolderPlus,
  Radio,
  CalendarDays,
  ExternalLink,
  Video,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

const emptyForm = {
  code: '',
  title: '',
  description: '',
  startAt: '2027-01-12T08:00',
  endAt: '2027-01-12T16:00',
  locationName: 'Gedung FITK UIN Syarif Hidayatullah Jakarta',
  lat: -6.3065,
  lng: 106.7538,
  radiusM: 250,
  attendanceMode: 'gps',
  baReporterScheme: 'inherit',
  status: 'open',
  taskFolderUrl: '',
  recordingFolderUrl: '',
};

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function InduksiManager() {
  const { data, saveInduksi, updateInduksiPatch } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const openCreate = () => {
    setForm({
      ...emptyForm,
      code: `Induksi ${data.induksiList.length + 1}`,
    });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setForm({ ...item });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.title.trim()) return;
    saveInduksi({
      ...form,
      lat: Number(form.lat),
      lng: Number(form.lng),
      radiusM: Number(form.radiusM) || 200,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Manajemen Sesi Induksi</h2>
          <p className="text-sm text-slate-500">
            Buat, buka/tutup sesi, atur koordinat GPS, serta pilih mode absensi (Mandiri GPS atau Oleh Fasilitator).
          </p>
        </div>
        <Button icon={Plus} onClick={openCreate}>
          Buat Sesi Induksi
        </Button>
      </div>

      {data.induksiList.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Belum ada sesi Induksi"
          description="Buat sesi Induksi pertama Anda (misal: Induksi 1). Struktur folder Google Drive dan pengaturan mode absensi GPS / Fasilitator akan disiapkan otomatis."
          action={
            <Button icon={Plus} onClick={openCreate}>
              Buat Sesi Induksi Pertama
            </Button>
          }
        />
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data.induksiList.map((sesi) => {
          const plottedCount = data.plotting.filter((p) => p.induksiId === sesi.id).length;
          return (
            <Card key={sesi.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-900 text-white">
                        {sesi.code}
                      </span>
                      <Badge
                        tone={
                          sesi.status === 'open'
                            ? 'brand'
                            : sesi.status === 'closed'
                            ? 'neutral'
                            : 'warning'
                        }
                      >
                        {sesi.status === 'open'
                          ? 'Dibuka'
                          : sesi.status === 'closed'
                          ? 'Ditutup'
                          : 'Draft'}
                      </Badge>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 pt-1">{sesi.title}</h3>
                  </div>
                  <Button variant="secondary" size="sm" icon={Edit3} onClick={() => openEdit(sesi)}>
                    Edit
                  </Button>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{sesi.description}</p>

                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs space-y-1.5 text-slate-600">
                  <p>
                    <span className="font-semibold text-slate-800">Jadwal:</span>{' '}
                    {formatDateTimeID(sesi.startAt)} — {formatDateTimeID(sesi.endAt)}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Lokasi:</span> {sesi.locationName}
                  </p>
                  <p className="tabular-nums">
                    <span className="font-semibold text-slate-800">Titik GPS:</span> {sesi.lat}, {sesi.lng} (Radius {sesi.radiusM} m)
                  </p>
                  <p className="flex items-center gap-1.5 text-brand-800 font-semibold pt-0.5">
                    <FolderPlus className="w-3.5 h-3.5" />
                    Folder otomatis: /{sesi.code} - {sesi.title}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {sesi.taskFolderUrl ? (
                      <a
                        href={sesi.taskFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-brand-700 font-semibold hover:bg-brand-50 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Folder Tugas Drive
                      </a>
                    ) : null}
                    {sesi.recordingFolderUrl ? (
                      <a
                        href={sesi.recordingFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-sky-700 font-semibold hover:bg-sky-50 transition-colors"
                      >
                        <Video className="w-3 h-3" />
                        Folder Rekaman Drive
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Controls: Attendance Mode & Session Status */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-brand-700" />
                    Mode Presensi:
                  </span>
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                    <button
                      type="button"
                      onClick={() =>
                        updateInduksiPatch(
                          sesi.id,
                          { attendanceMode: 'gps' },
                          `Presensi ${sesi.code} diubah ke Presensi Mandiri.`
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        sesi.attendanceMode === 'gps'
                          ? 'bg-white text-brand-800 shadow-card border border-slate-200/70'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Presensi Mandiri
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateInduksiPatch(
                          sesi.id,
                          { attendanceMode: 'facilitator' },
                          `Absensi ${sesi.code} diubah ke Oleh Fasilitator.`
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        sesi.attendanceMode === 'facilitator'
                          ? 'bg-white text-sky-800 shadow-card border border-slate-200/70'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Oleh Fasilitator
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-700">
                      Status Akses Induksi
                    </span>
                    <p className="text-[11px] text-slate-500">
                      {sesi.status === 'open'
                        ? 'Aktif — dapat diakses Fasilitator & Peserta.'
                        : 'Non-aktif — disembunyikan/dikunci bagi non-Admin.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sesi.status === 'open'}
                    onClick={() => {
                      const nextStatus = sesi.status === 'open' ? 'closed' : 'open';
                      updateInduksiPatch(
                        sesi.id,
                        { status: nextStatus },
                        nextStatus === 'open'
                          ? `${sesi.code} diaktifkan!`
                          : `${sesi.code} dinonaktifkan & dikunci.`
                      );
                    }}
                    className={`relative inline-flex items-center h-7 w-14 rounded-xl border transition-colors shrink-0 ${
                      sesi.status === 'open'
                        ? 'bg-brand-600 border-brand-600'
                        : 'bg-slate-200 border-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block w-5 h-5 rounded-lg bg-white shadow-card transform transition-transform ${
                        sesi.status === 'open' ? 'translate-x-8' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 font-medium tabular-nums">
                    {plottedCount} peserta terplotting
                  </span>
                  <div className="flex items-center gap-1.5">
                    {['draft', 'open', 'closed'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          updateInduksiPatch(
                            sesi.id,
                            { status: st },
                            `Status ${sesi.code} diubah menjadi ${
                              st === 'open' ? 'Aktif' : st === 'closed' ? 'Non-aktif' : 'Draft'
                            }.`
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors ${
                          sesi.status === st
                            ? 'bg-brand-700 text-white border-brand-700'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {st === 'open' ? 'Aktif' : st === 'closed' ? 'Non-aktif' : 'Draft'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? `Edit ${form.code}` : 'Buat Sesi Induksi Baru'}
        description="Saat disimpan, sistem akan menyiapkan struktur folder Google Drive secara otomatis."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="induksi-form">
              Simpan Sesi Induksi
            </Button>
          </>
        }
      >
        <form id="induksi-form" onSubmit={handleSave} className="space-y-4">
          {!form.id && data.induksiList.length > 0 ? (
            <div className="p-3.5 rounded-2xl bg-brand-50/70 border border-brand-200/80 space-y-1.5">
              <label className="text-xs font-bold text-brand-900">
                Ikuti / Salin Pengaturan dari Sesi yang Sudah Ada (Opsional)
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const src = data.induksiList.find((x) => x.id === e.target.value);
                  if (!src) return;
                  setForm((prev) => ({
                    ...prev,
                    locationName: src.locationName,
                    lat: src.lat,
                    lng: src.lng,
                    radiusM: src.radiusM,
                    attendanceMode: src.attendanceMode,
                    baReporterScheme: src.baReporterScheme || 'inherit',
                    taskFolderUrl: src.taskFolderUrl || '',
                    recordingFolderUrl: src.recordingFolderUrl || '',
                  }));
                }}
                className={inputCls}
              >
                <option value="">-- Buat dari awal (pengaturan standar) --</option>
                {data.induksiList.map((src) => (
                  <option key={src.id} value={src.id}>
                    Salin lokasi, mode absen &amp; skema dari {src.code} — {src.title}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Kode Sesi</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Induksi 4"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Nama / Topik Sesi</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Penyusunan Instrumen Asesmen"
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600">Deskripsi Singkat</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Waktu Mulai</label>
              <input
                type="datetime-local"
                value={form.startAt}
                onChange={(e) => setForm({ ...form, startAt: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Waktu Selesai</label>
              <input
                type="datetime-local"
                value={form.endAt}
                onChange={(e) => setForm({ ...form, endAt: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600">Lokasi Kegiatan</label>
            <input
              type="text"
              value={form.locationName}
              onChange={(e) => setForm({ ...form, locationName: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Latitude GPS</label>
              <input
                type="number"
                step="0.0001"
                value={form.lat}
                onChange={(e) => setForm({ ...form, lat: e.target.value })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Longitude GPS</label>
              <input
                type="number"
                step="0.0001"
                value={form.lng}
                onChange={(e) => setForm({ ...form, lng: e.target.value })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Radius (Meter)</label>
              <input
                type="number"
                min={50}
                max={5000}
                value={form.radiusM}
                onChange={(e) => setForm({ ...form, radiusM: e.target.value })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">
                Link Folder Drive Pengumpulan Tugas
              </label>
              <input
                type="url"
                value={form.taskFolderUrl || ''}
                onChange={(e) => setForm({ ...form, taskFolderUrl: e.target.value })}
                placeholder="https://drive.google.com/drive/folders/..."
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">
                Link Folder Drive Rekaman Induksi
              </label>
              <input
                type="url"
                value={form.recordingFolderUrl || ''}
                onChange={(e) => setForm({ ...form, recordingFolderUrl: e.target.value })}
                placeholder="https://drive.google.com/drive/folders/..."
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Mode Presensi</label>
              <select
                value={form.attendanceMode}
                onChange={(e) => setForm({ ...form, attendanceMode: e.target.value })}
                className={inputCls}
              >
                <option value="gps">Presensi Mandiri (Lokasi)</option>
                <option value="facilitator">Oleh Fasilitator (Sesuai Plotting)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Pembuat Berita Acara</label>
              <select
                value={form.baReporterScheme || 'inherit'}
                onChange={(e) => setForm({ ...form, baReporterScheme: e.target.value })}
                className={inputCls}
              >
                <option value="inherit">Ikuti Pengaturan Global</option>
                <option value="facilitator">Khusus Fasilitator</option>
                <option value="ketua_kelas">Khusus Ketua Kelas</option>
                <option value="both">Fasilitator &amp; Ketua Kelas</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600">Status Sesi</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={inputCls}
              >
                <option value="draft">Draft</option>
                <option value="open">Aktif (Dibuka)</option>
                <option value="closed">Non-aktif (Ditutup)</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
