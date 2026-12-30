import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Save,
  FileText,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { FIELD_TYPES } from '../../data/seedData.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { DEFAULT_SYSTEM_SCALE } from '../../utils/gradingHelper.js';
import { toDatetimeLocal } from '../../utils/geo.js';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const DEFAULT_RUBRIC = {
  levels: ['90', '80', '70'],
  rows: [
    {
      id: 'rub-1',
      indicator: 'Keterbukaan (Aksesibilitas Dokumen)',
      descriptions: {
        '90': 'Dokumen dapat dibuka dan seluruh isi dapat diakses dengan baik.',
        '80': 'Dokumen dapat dibuka, tetapi sebagian isi kosong atau tidak dapat diakses.',
        '70': 'Dokumen tidak dapat dibuka atau diakses.',
      },
    },
    {
      id: 'rub-2',
      indicator: 'Kelengkapan Dokumen',
      descriptions: {
        '90': 'Seluruh dokumen yang dipersyaratkan tersedia secara lengkap.',
        '80': 'Sebagian besar dokumen tersedia, tetapi masih ada beberapa yang belum terpenuhi.',
        '70': 'Sebagian besar dokumen yang dipersyaratkan belum tersedia.',
      },
    },
    {
      id: 'rub-3',
      indicator: 'Kualitas dan Kesesuaian Dokumen',
      descriptions: {
        '90': 'Dokumen berkualitas baik, sesuai ketentuan, tersusun sistematis, dan memiliki informasi yang jelas.',
        '80': 'Dokumen cukup baik dan sesuai, tetapi masih terdapat beberapa kekurangan.',
        '70': 'Dokumen kurang berkualitas, tidak sesuai ketentuan, dan memiliki banyak kekurangan.',
      },
    },
  ],
};

function createEmptyField(type = 'short_text') {
  const needsOptions = ['radio', 'checkbox', 'select'].includes(type);
  return {
    id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    type,
    label: 'Pertanyaan Baru',
    description: '',
    placeholder: '',
    required: false,
    options: needsOptions ? ['Opsi 1', 'Opsi 2'] : undefined,
    accept: type === 'file_upload' ? '.pdf,.docx,.jpg,.png' : undefined,
    maxSizeMb: type === 'file_upload' ? 5 : undefined,
    unit: type === 'number' ? '' : undefined,
    scaleMin: type === 'scale' ? 1 : undefined,
    scaleMax: type === 'scale' ? 5 : undefined,
    scaleLeftLabel: type === 'scale' ? 'Kurang' : undefined,
    scaleRightLabel: type === 'scale' ? 'Sangat Baik' : undefined,
  };
}

export function AssignmentBuilder() {
  const { data, saveAssignment, deleteAssignment, pushToast } = useApp();
  const [filterInduksiId, setFilterInduksiId] = useState('all');
  const [selectedId, setSelectedId] = useState(data.assignments[0]?.id || null);
  const [draft, setDraft] = useState(() =>
    data.assignments[0] ? JSON.parse(JSON.stringify(data.assignments[0])) : null
  );
  const [previewValues, setPreviewValues] = useState({});
  const [previewFiles, setPreviewFiles] = useState([]);
  const [popupPreviewOpen, setPopupPreviewOpen] = useState(false);

  const visibleAssignments =
    filterInduksiId === 'all'
      ? data.assignments
      : data.assignments.filter((a) => a.induksiId === filterInduksiId);

  const loadAssignment = (asg) => {
    setSelectedId(asg.id);
    setDraft(JSON.parse(JSON.stringify(asg)));
  };

  useEffect(() => {
    if (selectedId) {
      const latest = data.assignments.find((a) => a.id === selectedId);
      if (latest) {
        setDraft(JSON.parse(JSON.stringify(latest)));
        return;
      }
    }
    if (!draft && visibleAssignments.length > 0) {
      loadAssignment(visibleAssignments[0]);
    }
  }, [data.assignments]);

  const handleCreateNew = (templateAsg = null) => {
    if (data.induksiList.length === 0) return;
    const targetInduksiId =
      filterInduksiId !== 'all' ? filterInduksiId : data.induksiList[0].id;
    const newAsg = templateAsg
      ? {
          ...JSON.parse(JSON.stringify(templateAsg)),
          id: `asg-${Date.now()}`,
          induksiId: targetInduksiId,
          code: `TGS${data.assignments.length + 1}`,
          title: `${templateAsg.title} (Salinan)`,
        }
      : {
          id: `asg-${Date.now()}`,
          induksiId: targetInduksiId,
          code: `TGS${data.assignments.length + 1}`,
          title: 'Penugasan Baru',
          description: 'Silakan lengkapi seluruh pertanyaan di bawah ini dengan benar.',
          dueAt: '2027-01-10T23:59',
          maxScore: 100,
          maxEdits: 1,
          allowRevision: true,
          gradingMode: 'per_item',
          gradingEvaluator: 'dosen',
          systemScale: JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SCALE)),
          autoSystemSubmitScore: true,
          displayForDosen: 'qualitative',
          displayForPeserta: 'quantitative',
          rubricEnabled: true,
          rubric: JSON.parse(JSON.stringify(DEFAULT_RUBRIC)),
          status: 'published',
          fields: [createEmptyField('short_text'), createEmptyField('file_upload')],
        };
    setSelectedId(newAsg.id);
    setDraft(newAsg);
    if (templateAsg) {
      pushToast(`Struktur form disalin dari "${templateAsg.title}".`, 'info');
    }
  };

  const updateField = (idx, patch) => {
    setDraft((prev) => {
      const next = [...prev.fields];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, fields: next };
    });
  };

  const handleTypeChange = (idx, nextType) => {
    const current = draft.fields[idx];
    const base = createEmptyField(nextType);
    updateField(idx, {
      ...base,
      id: current.id,
      label: current.label,
      description: current.description,
      required: current.required,
    });
  };

  const moveField = (idx, dir) => {
    setDraft((prev) => {
      const next = [...prev.fields];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, fields: next };
    });
  };

  const duplicateField = (idx) => {
    setDraft((prev) => {
      const clone = {
        ...JSON.parse(JSON.stringify(prev.fields[idx])),
        id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };
      const next = [...prev.fields];
      next.splice(idx + 1, 0, clone);
      return { ...prev, fields: next };
    });
  };

  const removeField = (idx) => {
    setDraft((prev) => ({
      ...prev,
      fields: prev.fields.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = () => {
    if (!draft) return;
    saveAssignment(draft);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Form Builder Penugasan + Mirror Preview
          </h2>
          <p className="text-sm text-slate-500">
            Setiap sesi Induksi bisa punya form tugas berbeda, atau menyalin dari template tugas yang sudah ada.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.induksiList.length > 0 ? (
            <select
              value={filterInduksiId}
              onChange={(e) => setFilterInduksiId(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
            >
              <option value="all">Semua Sesi Induksi</option>
              {data.induksiList.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.code}
                </option>
              ))}
            </select>
          ) : null}
          {data.assignments.length > 0 ? (
            <select
              value=""
              disabled={data.induksiList.length === 0}
              onChange={(e) => {
                const src = data.assignments.find((a) => a.id === e.target.value);
                if (src) handleCreateNew(src);
              }}
              className="h-10 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-800"
            >
              <option value="">Ikuti / Salin Template Tugas...</option>
              {data.assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  Salin dari {a.code} — {a.title}
                </option>
              ))}
            </select>
          ) : null}
          <Button icon={Plus} disabled={data.induksiList.length === 0} onClick={() => handleCreateNew(null)}>
            Tugas Baru
          </Button>
        </div>
      </div>

      {data.induksiList.length === 0 ? (
        <Card className="p-8 text-center space-y-1.5 border-dashed">
          <p className="text-sm font-bold text-slate-800">Buat sesi Induksi terlebih dahulu</p>
          <p className="text-xs text-slate-500">
            Penugasan harus ditautkan ke sebuah sesi Induksi. Silakan buka menu Sesi &amp; Aktif/Non-aktif terlebih dahulu.
          </p>
        </Card>
      ) : null}

      {/* Session Filter Buttons */}
      {data.induksiList.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFilterInduksiId('all');
              if (data.assignments.length > 0) loadAssignment(data.assignments[0]);
            }}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
              filterInduksiId === 'all'
                ? 'bg-slate-900 text-white border-slate-900 shadow-card'
                : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
            }`}
          >
            Semua Sesi ({data.assignments.length})
          </button>
          {data.induksiList.map((ind) => {
            const count = data.assignments.filter((a) => a.induksiId === ind.id).length;
            const activeSession = filterInduksiId === ind.id;
            return (
              <button
                key={ind.id}
                type="button"
                onClick={() => {
                  setFilterInduksiId(ind.id);
                  const firstInSession = data.assignments.find((a) => a.induksiId === ind.id);
                  if (firstInSession) {
                    loadAssignment(firstInSession);
                  } else {
                    setSelectedId(null);
                    setDraft(null);
                  }
                }}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                  activeSession
                    ? 'bg-brand-700 text-white border-brand-700 shadow-card'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
                }`}
              >
                {ind.code} ({count})
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Horizontal Assignment Picker Pills */}
      {visibleAssignments.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {visibleAssignments.map((asg) => {
            const induksi = data.induksiList.find((i) => i.id === asg.induksiId);
            const active = selectedId === asg.id;
            return (
              <button
                key={asg.id}
                type="button"
                onClick={() => loadAssignment(asg)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                  active
                    ? 'bg-brand-600 text-white border-brand-600 shadow-card'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
                }`}
              >
                <span className="opacity-75">{induksi?.code || '-'}</span>
                <span>•</span>
                <span>{asg.code}</span>
                <span className={active ? 'text-white/85 font-medium' : 'text-slate-400 font-medium'}>
                  {asg.title}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {draft ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT: Form Editor (7 cols) */}
          <div className="xl:col-span-7 space-y-4">
            <Card className="space-y-3" padding="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Editor Form Penugasan
                </p>
                <div className="flex items-center gap-2">
                  {data.assignments.some((a) => a.id === draft.id) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      onClick={() => {
                        deleteAssignment(draft.id);
                        setDraft(null);
                        setSelectedId(null);
                      }}
                    >
                      Hapus
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Eye}
                    onClick={() => setPopupPreviewOpen(true)}
                  >
                    Pop-Up Preview
                  </Button>
                  <Button size="sm" icon={Save} onClick={handleSave}>
                    Simpan &amp; Publikasikan
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Kode</label>
                  <input
                    type="text"
                    value={draft.code}
                    onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Judul Penugasan
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">
                  Petunjuk / Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Sesi Induksi
                  </label>
                  <select
                    value={draft.induksiId}
                    onChange={(e) => setDraft({ ...draft, induksiId: e.target.value })}
                    className={inputCls}
                  >
                    {data.induksiList.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Tutup Otomatis (WIB)
                  </label>
                  <input
                    type="datetime-local"
                    value={toDatetimeLocal(draft.dueAt)}
                    onChange={(e) => setDraft({ ...draft, dueAt: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Batas Edit Jawaban
                  </label>
                  <select
                    value={draft.maxEdits ?? 1}
                    onChange={(e) => setDraft({ ...draft, maxEdits: Number(e.target.value) })}
                    className={inputCls}
                  >
                    <option value={0}>0x (Kirim 1x, tidak bisa edit)</option>
                    <option value={1}>Maks. 1x Edit setelah kirim</option>
                    <option value={2}>Maks. 2x Edit setelah kirim</option>
                    <option value={3}>Maks. 3x Edit setelah kirim</option>
                    <option value={-1}>Tanpa Batas (Selama belum tutup)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Skor Maksimal
                  </label>
                  <input
                    type="number"
                    value={draft.maxScore}
                    onChange={(e) => setDraft({ ...draft, maxScore: Number(e.target.value) })}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Sistem Penilaian
                  </label>
                  <select
                    value={draft.gradingMode || 'per_item'}
                    onChange={(e) => setDraft({ ...draft, gradingMode: e.target.value })}
                    className={inputCls}
                  >
                    <option value="per_item">
                      Per Nomor / Item (Nilai Akhir = Rata-rata)
                    </option>
                    <option value="overall">
                      Keseluruhan (1 Nilai Akhir &amp; Catatan)
                    </option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Penilai (Metode Penilaian)
                  </label>
                  <select
                    value={draft.gradingEvaluator || 'dosen'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        gradingEvaluator: e.target.value,
                        systemScale: draft.systemScale || JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SCALE)),
                        displayForDosen: draft.displayForDosen || 'qualitative',
                        displayForPeserta: draft.displayForPeserta || 'quantitative',
                        autoSystemSubmitScore: draft.autoSystemSubmitScore !== false,
                      })
                    }
                    className={inputCls}
                  >
                    <option value="dosen">1. Nilai oleh Dosen (Manual / Rubrik / Excel)</option>
                    <option value="system">2. Nilai oleh Sistem (Kualitatif ↔ Kuantitatif)</option>
                  </select>
                </div>
              </div>

              {draft.gradingEvaluator === 'system' ? (
                <div className="p-4 rounded-2xl bg-brand-50/60 border border-brand-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-brand-950">
                        Konfigurasi Nilai oleh Sistem (Kualitatif ↔ Kuantitatif)
                      </p>
                      <p className="text-[11px] text-brand-800">
                        Digunakan untuk tampilan di Dosen &amp; Mahasiswa serta dropdown pada template Excel.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Plus}
                      onClick={() => {
                        const cur = Array.isArray(draft.systemScale)
                          ? draft.systemScale
                          : [...DEFAULT_SYSTEM_SCALE];
                        setDraft({
                          ...draft,
                          systemScale: [
                            ...cur,
                            { id: `sc-${Date.now()}`, qualitative: 'Baru', quantitative: 50 },
                          ],
                        });
                      }}
                    >
                      Tambah Skala
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {(Array.isArray(draft.systemScale) && draft.systemScale.length > 0
                      ? draft.systemScale
                      : DEFAULT_SYSTEM_SCALE
                    ).map((sc, sIdx) => (
                      <div key={sc.id || sIdx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Kualitatif (mis. Sesuai)"
                          value={sc.qualitative}
                          onChange={(e) => {
                            const cur = Array.isArray(draft.systemScale)
                              ? [...draft.systemScale]
                              : JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SCALE));
                            cur[sIdx] = { ...cur[sIdx], qualitative: e.target.value };
                            setDraft({ ...draft, systemScale: cur });
                          }}
                          className="col-span-6 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        />
                        <input
                          type="number"
                          placeholder="Kuantitatif (0-100)"
                          value={sc.quantitative}
                          onChange={(e) => {
                            const cur = Array.isArray(draft.systemScale)
                              ? [...draft.systemScale]
                              : JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SCALE));
                            cur[sIdx] = {
                              ...cur[sIdx],
                              quantitative: e.target.value === '' ? 0 : Number(e.target.value),
                            };
                            setDraft({ ...draft, systemScale: cur });
                          }}
                          className="col-span-4 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cur = Array.isArray(draft.systemScale)
                              ? draft.systemScale
                              : DEFAULT_SYSTEM_SCALE;
                            if (cur.length <= 1) return;
                            setDraft({
                              ...draft,
                              systemScale: cur.filter((_, i) => i !== sIdx),
                            });
                          }}
                          className="col-span-2 h-9 rounded-xl border border-slate-200 bg-white text-rose-500 hover:bg-rose-50 flex items-center justify-center"
                          title="Hapus baris skala"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">
                        Nilai yang Muncul di Laman Dosen
                      </label>
                      <select
                        value={draft.displayForDosen || 'qualitative'}
                        onChange={(e) => setDraft({ ...draft, displayForDosen: e.target.value })}
                        className={inputCls}
                      >
                        <option value="qualitative">Kualitatif (mis. Sesuai / Tidak Sesuai)</option>
                        <option value="quantitative">Kuantitatif (mis. 100 / 0)</option>
                        <option value="both">Keduanya (mis. Sesuai (100))</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">
                        Nilai yang Muncul di Laman Mahasiswa
                      </label>
                      <select
                        value={draft.displayForPeserta || 'quantitative'}
                        onChange={(e) => setDraft({ ...draft, displayForPeserta: e.target.value })}
                        className={inputCls}
                      >
                        <option value="quantitative">Kuantitatif (mis. 100 / 0)</option>
                        <option value="qualitative">Kualitatif (mis. Sesuai / Tidak Sesuai)</option>
                        <option value="both">Keduanya (mis. Sesuai (100))</option>
                      </select>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={draft.autoSystemSubmitScore !== false}
                      onChange={(e) =>
                        setDraft({ ...draft, autoSystemSubmitScore: e.target.checked })
                      }
                      className="accent-brand-600 w-4 h-4 rounded"
                    />
                    Otomatis nilai oleh sistem: Mengumpulkan = skor tertinggi (100), Tidak Mengumpulkan = 0
                  </label>
                </div>
              ) : null}
            </Card>

            <div className="space-y-3">
              {draft.fields.map((field, idx) => (
                <Card key={field.id} padding="p-4" className="space-y-3 border-l-4 border-l-brand-600">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="flex-1 space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">
                        Pertanyaan #{idx + 1}
                      </label>
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => updateField(idx, { label: e.target.value })}
                        className={`${inputCls} font-semibold`}
                      />
                    </div>
                    <div className="sm:w-44 space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">
                        Tipe Input
                      </label>
                      <select
                        value={field.type}
                        onChange={(e) => handleTypeChange(idx, e.target.value)}
                        className={inputCls}
                      >
                        {FIELD_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Petunjuk bantuan (opsional)"
                    value={field.description || ''}
                    onChange={(e) => updateField(idx, { description: e.target.value })}
                    className={`${inputCls} text-xs bg-slate-50`}
                  />

                  {['radio', 'checkbox', 'select'].includes(field.type) ? (
                    <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Opsi Pilihan</p>
                      {(field.options || []).map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...(field.options || [])];
                              nextOpts[oIdx] = e.target.value;
                              updateField(idx, { options: nextOpts });
                            }}
                            className={`${inputCls} py-1.5 text-xs`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateField(idx, {
                                options: (field.options || []).filter((_, i) => i !== oIdx),
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      <Button
                        size="sm"
                        variant="soft"
                        icon={Plus}
                        onClick={() =>
                          updateField(idx, {
                            options: [...(field.options || []), `Opsi ${(field.options?.length || 0) + 1}`],
                          })
                        }
                      >
                        Tambah Opsi
                      </Button>
                    </div>
                  ) : null}

                  {field.type === 'file_upload' ? (
                    <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-brand-50/50 border border-brand-100 p-3">
                      <input
                        type="text"
                        value={field.accept || ''}
                        onChange={(e) => updateField(idx, { accept: e.target.value })}
                        placeholder=".pdf,.docx"
                        className={`${inputCls} py-1.5 text-xs`}
                      />
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={field.maxSizeMb || 5}
                        onChange={(e) => updateField(idx, { maxSizeMb: Number(e.target.value) })}
                        className={`${inputCls} py-1.5 text-xs tabular-nums`}
                      />
                    </div>
                  ) : null}

                  {field.type === 'number' ? (
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <input
                        type="number"
                        placeholder="Min"
                        value={field.min ?? ''}
                        onChange={(e) => updateField(idx, { min: e.target.value })}
                        className={`${inputCls} py-1.5 text-xs`}
                      />
                      <input
                        type="number"
                        placeholder="Max"
                        value={field.max ?? ''}
                        onChange={(e) => updateField(idx, { max: e.target.value })}
                        className={`${inputCls} py-1.5 text-xs`}
                      />
                      <input
                        type="text"
                        placeholder="Satuan"
                        value={field.unit || ''}
                        onChange={(e) => updateField(idx, { unit: e.target.value })}
                        className={`${inputCls} py-1.5 text-xs`}
                      />
                    </div>
                  ) : null}

                  {field.type === 'paragraph' ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 border border-slate-200/70 p-2.5 text-xs">
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(field.noEnter)}
                          onChange={(e) => updateField(idx, { noEnter: e.target.checked })}
                          className="accent-brand-600 w-4 h-4 rounded"
                        />
                        Nonaktifkan Enter (Rapi 1 Baris di Excel)
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={10000}
                        placeholder="Maks. karakter"
                        value={field.maxChars ?? ''}
                        onChange={(e) =>
                          updateField(idx, {
                            maxChars: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs tabular-nums"
                      />
                    </div>
                  ) : null}

                  {field.type === 'studi_kasus' ? (
                    <div className="p-3 rounded-xl bg-brand-50/60 border border-brand-200 text-xs text-brand-900">
                      Tipe <strong>Studi Kasus</strong> otomatis mengambil Paket Soal &amp; Timer yang diatur Fasilitator dengan 4 kotak jawaban anti-Enter (Permasalahan, Upaya/Solusi, Hasil, Refleksi).
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(field.required)}
                        onChange={(e) => updateField(idx, { required: e.target.checked })}
                        className="accent-brand-600 w-4 h-4 rounded"
                      />
                      Wajib diisi
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveField(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveField(idx, 1)}
                        disabled={idx === draft.fields.length - 1}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateField(idx)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(idx)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </Card>
              ))}

              <Button
                variant="secondary"
                className="w-full border-dashed border-2"
                icon={Plus}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    fields: [...prev.fields, createEmptyField('short_text')],
                  }))
                }
              >
                Tambah Pertanyaan / Field Baru
              </Button>

              {/* Builder Rubrik Penilaian (Tabel Acuan untuk Fasilitator) */}
              {(() => {
                const rubric = draft.rubric || DEFAULT_RUBRIC;
                const levels = rubric.levels || ['90', '80', '70'];
                const rows = rubric.rows || [];
                const setRubric = (next) => setDraft((prev) => ({ ...prev, rubric: next }));

                return (
                  <Card className="space-y-3" padding="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          Rubrik Penilaian (Acuan Dosen)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {draft.rubricEnabled !== false
                            ? 'Aktif — Dosen melihat tabel rubrik ini sebagai panduan saat menilai.'
                            : 'Non-aktif — Rubrik tidak ditampilkan di laman penilaian Dosen.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              rubricEnabled: prev.rubricEnabled === false ? true : false,
                            }))
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                            draft.rubricEnabled !== false
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-200 text-slate-700 border-slate-300'
                          }`}
                        >
                          {draft.rubricEnabled !== false ? 'Rubrik: Aktif' : 'Rubrik: Non-Aktif'}
                        </button>
                        {draft.rubricEnabled !== false ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Plus}
                              onClick={() => {
                                const nextLvl = String(
                                  Math.max(0, Number(levels[levels.length - 1] || 70) - 10)
                                );
                                const key = levels.includes(nextLvl)
                                  ? `${nextLvl}_${levels.length}`
                                  : nextLvl;
                                setRubric({
                                  levels: [...levels, key],
                                  rows: rows.map((r) => ({
                                    ...r,
                                    descriptions: { ...(r.descriptions || {}), [key]: '' },
                                  })),
                                });
                              }}
                            >
                              Kolom Nilai
                            </Button>
                            <Button
                              size="sm"
                              variant="soft"
                              icon={Plus}
                              onClick={() =>
                                setRubric({
                                  levels,
                                  rows: [
                                    ...rows,
                                    {
                                      id: `rub-${Date.now()}`,
                                      indicator: 'Indikator Baru',
                                      descriptions: Object.fromEntries(levels.map((l) => [l, ''])),
                                    },
                                  ],
                                })
                              }
                            >
                              Indikator
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {draft.rubricEnabled !== false ? (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5 text-left min-w-[160px] border-r border-slate-200">
                              Indikator / Nilai
                            </th>
                            {levels.map((lvl, lIdx) => (
                              <th
                                key={`${lvl}-${lIdx}`}
                                className="p-2 min-w-[160px] border-r border-slate-200 last:border-r-0"
                              >
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={lvl}
                                    onChange={(e) => {
                                      const nextVal = e.target.value;
                                      const nextLevels = levels.map((x, i) =>
                                        i === lIdx ? nextVal : x
                                      );
                                      const nextRows = rows.map((r) => {
                                        const desc = { ...(r.descriptions || {}) };
                                        desc[nextVal] = desc[lvl] ?? '';
                                        if (nextVal !== lvl) delete desc[lvl];
                                        return { ...r, descriptions: desc };
                                      });
                                      setRubric({ levels: nextLevels, rows: nextRows });
                                    }}
                                    className="w-full text-center font-extrabold rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums"
                                  />
                                  {levels.length > 1 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRubric({
                                          levels: levels.filter((_, i) => i !== lIdx),
                                          rows,
                                        })
                                      }
                                      className="p-1 text-slate-400 hover:text-rose-600"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ) : null}
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {rows.map((row, rIdx) => (
                            <tr key={row.id || rIdx}>
                              <td className="p-2 align-top border-r border-slate-200">
                                <div className="flex items-start gap-1">
                                  <textarea
                                    rows={3}
                                    value={row.indicator}
                                    onChange={(e) => {
                                      const nextRows = rows.map((r, i) =>
                                        i === rIdx ? { ...r, indicator: e.target.value } : r
                                      );
                                      setRubric({ levels, rows: nextRows });
                                    }}
                                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-800"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRubric({
                                        levels,
                                        rows: rows.filter((_, i) => i !== rIdx),
                                      })
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                              {levels.map((lvl, lIdx) => (
                                <td
                                  key={`${row.id}-${lIdx}`}
                                  className="p-2 align-top border-r border-slate-200 last:border-r-0"
                                >
                                  <textarea
                                    rows={3}
                                    value={row.descriptions?.[lvl] || ''}
                                    onChange={(e) => {
                                      const nextRows = rows.map((r, i) =>
                                        i === rIdx
                                          ? {
                                              ...r,
                                              descriptions: {
                                                ...(r.descriptions || {}),
                                                [lvl]: e.target.value,
                                              },
                                            }
                                          : r
                                      );
                                      setRubric({ levels, rows: nextRows });
                                    }}
                                    placeholder="Deskripsi kriteria..."
                                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    ) : null}
                  </Card>
                );
              })()}
            </div>
          </div>

          {/* RIGHT: ALWAYS-VISIBLE LIVE MIRROR PREVIEW (5 cols, sticky!) */}
          <div className="xl:col-span-5 xl:sticky xl:top-20">
            <Card className="space-y-4 bg-slate-50/70 border-brand-200/80 max-h-[calc(100vh-7rem)] overflow-y-auto">
              <div className="border-b border-slate-200 pb-3 space-y-1.5">
                <Badge tone="brand" icon={Eye}>
                  Mirror Preview Real-Time (Tampilan Pengisi)
                </Badge>
                <h3 className="text-lg font-extrabold text-slate-900 pt-1">
                  {draft.title || 'Judul Penugasan'}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">{draft.description}</p>
              </div>
              <DynamicFormRenderer
                fields={draft.fields}
                values={previewValues}
                files={previewFiles}
                onChange={setPreviewValues}
                onFilesChange={setPreviewFiles}
              />
            </Card>
          </div>
        </div>
      ) : (
        <Card className="text-center py-14">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">Pilih atau buat penugasan baru</p>
        </Card>
      )}

      {/* Modal Pop-Up Preview Tugas */}
      <Modal
        open={popupPreviewOpen && Boolean(draft)}
        onClose={() => setPopupPreviewOpen(false)}
        title={draft ? `Pop-Up Preview: ${draft.code} — ${draft.title}` : ''}
        description={draft?.description}
        size="xl"
      >
        {draft ? (
          <DynamicFormRenderer
            fields={draft.fields}
            values={previewValues}
            files={previewFiles}
            onChange={setPreviewValues}
            onFilesChange={setPreviewFiles}
          />
        ) : null}
      </Modal>
    </div>
  );
}
