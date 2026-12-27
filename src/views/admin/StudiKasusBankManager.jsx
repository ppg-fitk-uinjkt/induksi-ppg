import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  Eye,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { STUDI_KASUS_CATEGORIES, STUDI_KASUS_PROMPTS } from '../../data/seedData.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const emptyPaket = {
  id: null,
  code: '',
  title: '',
  category: 'LKPD',
  caseText: '',
  minChars: 150,
  maxChars: 1500,
};

export function StudiKasusBankManager() {
  const { data, saveStudiKasusPaket, deleteStudiKasusPaket } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyPaket);
  const [previewPaket, setPreviewPaket] = useState(null);
  const [previewValues, setPreviewValues] = useState({});

  const bank = data.studiKasusBank || [];

  const openCreate = () => {
    setForm({
      ...emptyPaket,
      code: `PAKET-${String.fromCharCode(65 + (bank.length % 26))}`,
    });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setForm({ ...item });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.caseText.trim()) return;
    saveStudiKasusPaket({
      ...form,
      minChars: Number(form.minChars) || 100,
      maxChars: Number(form.maxChars) || 1500,
    });
    setModalOpen(false);
  };

  const buildPreviewFields = (paket) =>
    STUDI_KASUS_PROMPTS.map((p) => ({
      ...p,
      type: 'paragraph',
      rows: 4,
      noEnter: true,
      required: true,
      maxChars: paket?.maxChars || 1500,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Bank Soal Studi Kasus (4 Kategori &amp; 4 Pertanyaan Pemantik)
          </h2>
          <p className="text-sm text-slate-500">
            Admin menyiapkan paket soal Studi Kasus. Fasilitator tinggal memilih paket yang dipakai &amp; mengatur timer durasi pengerjaan.
          </p>
        </div>
        <Button icon={Plus} onClick={openCreate}>
          Buat Paket Studi Kasus
        </Button>
      </div>

      {/* Reference Framework from Image */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7 space-y-3" padding="p-4 sm:p-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-brand-700">
            4 Kategori Studi Kasus
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {STUDI_KASUS_CATEGORIES.map((cat, idx) => (
              <div
                key={cat.key}
                className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-1"
              >
                <p className="text-xs font-extrabold text-slate-900">
                  {idx + 1}. {cat.title}
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">{cat.hint}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-5 space-y-3 border-brand-200 bg-brand-50/30" padding="p-4 sm:p-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-brand-800 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            Kerangka 4 Pertanyaan Pemantik (Otomatis)
          </p>
          <div className="space-y-2">
            {STUDI_KASUS_PROMPTS.map((pr, idx) => (
              <div
                key={pr.id}
                className="flex items-start gap-2 text-xs bg-white p-2.5 rounded-xl border border-brand-100"
              >
                <CheckCircle2 className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900">
                    {idx + 1}. {pr.label}:
                  </span>{' '}
                  <span className="text-slate-600">{pr.description}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bank Soal List */}
      {bank.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Bank Soal Studi Kasus masih kosong"
          description="Buat minimal 1 paket soal Studi Kasus (LKPD, Media, Strategi, atau Penilaian) agar Fasilitator dapat memilih paket & mengatur timer."
          action={
            <Button icon={Plus} onClick={openCreate}>
              Buat Paket Pertama
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bank.map((paket) => (
            <Card key={paket.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-900 text-white">
                      {paket.code}
                    </span>
                    <Badge tone="brand">{paket.category}</Badge>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {paket.minChars}–{paket.maxChars} karakter
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{paket.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                  {paket.caseText}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <Button
                  size="sm"
                  variant="soft"
                  icon={Eye}
                  onClick={() => {
                    setPreviewValues({});
                    setPreviewPaket(paket);
                  }}
                >
                  Preview Pop-Up
                </Button>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="secondary" icon={Edit3} onClick={() => openEdit(paket)}>
                    Edit
                  </Button>
                  <button
                    type="button"
                    onClick={() => deleteStudiKasusPaket(paket.id)}
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Create / Edit Paket */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? `Edit ${form.code}` : 'Buat Paket Soal Studi Kasus'}
        description="Pertanyaan pemantik (Permasalahan, Upaya/Solusi, Hasil, Refleksi) otomatis terpasang dengan kolom anti-Enter."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="sk-paket-form">
              Simpan Paket Soal
            </Button>
          </>
        }
      >
        <form id="sk-paket-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Kode Paket</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold text-slate-600">Kategori</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls}
              >
                {STUDI_KASUS_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">Judul Paket Studi Kasus</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Studi Kasus Analisis LKPD Kurikulum Merdeka"
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">
              Narasi / Deskripsi Kasus Utama
            </label>
            <textarea
              rows={4}
              required
              value={form.caseText}
              onChange={(e) => setForm({ ...form, caseText: e.target.value })}
              placeholder="Tuliskan konteks permasalahan di kelas yang harus dianalisis peserta..."
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Min. Karakter / Kotak</label>
              <input
                type="number"
                value={form.minChars}
                onChange={(e) => setForm({ ...form, minChars: e.target.value })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Maks. Karakter / Kotak</label>
              <input
                type="number"
                value={form.maxChars}
                onChange={(e) => setForm({ ...form, maxChars: e.target.value })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Preview Pop-Up Paket Studi Kasus */}
      <Modal
        open={Boolean(previewPaket)}
        onClose={() => setPreviewPaket(null)}
        title={previewPaket ? `Preview Pop-Up: ${previewPaket.code} — ${previewPaket.title}` : ''}
        description={`Kategori: ${previewPaket?.category || '-'} • Anti-Enter aktif (rapi di Excel)`}
        size="xl"
      >
        {previewPaket ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-brand-50/70 border border-brand-200 text-sm text-slate-800 leading-relaxed">
              <p className="text-xs font-extrabold uppercase text-brand-800 mb-1">Narasi Kasus</p>
              {previewPaket.caseText}
            </div>
            <DynamicFormRenderer
              fields={buildPreviewFields(previewPaket)}
              values={previewValues}
              onChange={setPreviewValues}
            />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
