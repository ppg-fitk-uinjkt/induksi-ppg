import React, { useState } from 'react';
import { UploadCloud, FileText, Trash2, Link2, BookOpen, Eye, ExternalLink, AlertCircle } from 'lucide-react';
import { formatFileSize } from '../../utils/geo.js';
import { STUDI_KASUS_PROMPTS } from '../../data/seedData.js';
import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';

const inputBase =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 transition-all disabled:bg-slate-50 disabled:text-slate-500';

const ACRONYMS = new Set(['FITK', 'UIN', 'PPG', 'PAI', 'PBA', 'PBI', 'PGMI', 'PIAUD', 'S1', 'S2', 'S3', 'II', 'III', 'IV', 'PT', 'CV', 'NIP', 'NIM', 'NIK']);

function applyTextCase(val, textCase) {
  const s = String(val || '');
  if (textCase === 'UPPER') return s.toUpperCase();
  if (textCase === 'LOWER') return s.toLowerCase();
  if (textCase === 'TITLE') {
    return s.replace(/\S+/g, (w) => {
      const up = w.toUpperCase();
      if (ACRONYMS.has(up)) return up;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    });
  }
  return s;
}

/**
 * Merender skema form dinamis (ala Google Form) untuk:
 * - Preview Admin
 * - Form pengumpulan Peserta
 * - Form isian manual tambahan Berita Acara Fasilitator
 */
export function DynamicFormRenderer({
  fields = [],
  values = {},
  files = [],
  onChange,
  onFilesChange,
  readOnly = false,
}) {
  const [previewDoc, setPreviewDoc] = useState(null);
  const [fileErrors, setFileErrors] = useState({});

  const handleFieldChange = (fieldId, val) => {
    if (readOnly || !onChange) return;
    onChange({ ...values, [fieldId]: val });
  };

  const handleCheckboxToggle = (fieldId, option) => {
    if (readOnly || !onChange) return;
    const current = Array.isArray(values[fieldId]) ? values[fieldId] : [];
    const next = current.includes(option)
      ? current.filter((x) => x !== option)
      : [...current, option];
    onChange({ ...values, [fieldId]: next });
  };

  const handleFilePick = async (e, field) => {
    if (readOnly || !onFilesChange) return;
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    const maxSizeMb = Number(field.maxSizeMb) > 0 ? Number(field.maxSizeMb) : 5;
    const maxBytes = maxSizeMb * 1024 * 1024;
    const acceptList = String(field.accept || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const errors = [];
    const validFiles = [];

    for (const f of rawFiles) {
      if (f.size > maxBytes) {
        errors.push(
          `File "${f.name}" (${formatFileSize(f.size)}) melebihi batas maksimal ${maxSizeMb} MB.`
        );
        continue;
      }
      if (acceptList.length > 0) {
        const fname = String(f.name || '').toLowerCase();
        const ftype = String(f.type || '').toLowerCase();
        const matchesAccept = acceptList.some((tok) => {
          if (tok.startsWith('.')) return fname.endsWith(tok);
          if (tok.endsWith('/*')) return ftype.startsWith(tok.slice(0, -1));
          return ftype === tok;
        });
        if (!matchesAccept) {
          errors.push(
            `Format file "${f.name}" tidak diizinkan (diizinkan: ${field.accept}).`
          );
          continue;
        }
      }
      validFiles.push(f);
    }

    setFileErrors((prev) => ({
      ...prev,
      [field.id]: errors.join(' '),
    }));

    if (validFiles.length === 0) {
      e.target.value = '';
      return;
    }

    const picked = await Promise.all(
      validFiles.map(
        (f) =>
          new Promise((resolve) => {
            const objectUrl = URL.createObjectURL(f);
            if (f.size <= maxBytes) {
              const reader = new FileReader();
              reader.onload = () => {
                const rawDataUrl = String(reader.result || '');
                if ((f.type || '').startsWith('image/') && f.size > 600 * 1024) {
                  const img = new Image();
                  img.onload = () => {
                    try {
                      const maxW = 1400;
                      const scale = img.width > maxW ? maxW / img.width : 1;
                      const canvas = document.createElement('canvas');
                      canvas.width = Math.round(img.width * scale);
                      canvas.height = Math.round(img.height * scale);
                      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                      const compressed = canvas.toDataURL('image/jpeg', 0.82);
                      resolve({
                        name: f.name,
                        size: f.size,
                        type: 'image/jpeg',
                        fieldId: field.id,
                        previewUrl: objectUrl,
                        dataUrl: compressed,
                      });
                    } catch {
                      resolve({
                        name: f.name,
                        size: f.size,
                        type: f.type,
                        fieldId: field.id,
                        previewUrl: objectUrl,
                        dataUrl: rawDataUrl,
                      });
                    }
                  };
                  img.onerror = () =>
                    resolve({
                      name: f.name,
                      size: f.size,
                      type: f.type,
                      fieldId: field.id,
                      previewUrl: objectUrl,
                      dataUrl: rawDataUrl,
                    });
                  img.src = rawDataUrl;
                } else {
                  resolve({
                    name: f.name,
                    size: f.size,
                    type: f.type,
                    fieldId: field.id,
                    previewUrl: objectUrl,
                    dataUrl: rawDataUrl,
                  });
                }
              };
              reader.onerror = () =>
                resolve({
                  name: f.name,
                  size: f.size,
                  type: f.type,
                  fieldId: field.id,
                  previewUrl: objectUrl,
                });
              reader.readAsDataURL(f);
            } else {
              resolve({
                name: f.name,
                size: f.size,
                type: f.type,
                fieldId: field.id,
                previewUrl: objectUrl,
              });
            }
          })
      )
    );
    if (picked.length > 0) {
      const others = files.filter((x) => x.fieldId !== field.id);
      onFilesChange([...others, ...picked]);
    }
    e.target.value = '';
  };

  const handleRemoveFile = (index) => {
    if (readOnly || !onFilesChange) return;
    onFilesChange(files.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      {fields.map((field, idx) => {
        const value = values[field.id];
        const fieldFiles = files.filter((f) => !f.fieldId || f.fieldId === field.id);

        return (
          <div
            key={field.id || idx}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <label className="text-base sm:text-lg font-extrabold text-slate-950 leading-snug">
                <span className="text-slate-700 mr-1.5 tabular-nums">{idx + 1}.</span>
                {field.label}
                {field.required ? <span className="text-rose-600 ml-1">*</span> : null}
              </label>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                {field.type.replace('_', ' ')}
              </span>
            </div>

            {field.description ? (
              <p className="text-sm font-medium text-slate-800 leading-relaxed">{field.description}</p>
            ) : null}

            {field.type === 'short_text' ? (
              <input
                type={field.inputFormat === 'EMAIL' ? 'email' : field.inputFormat === 'TIME' ? 'time' : 'text'}
                disabled={readOnly}
                placeholder={field.placeholder || 'Tuliskan jawaban singkat...'}
                value={value || ''}
                onChange={(e) =>
                  handleFieldChange(
                    field.id,
                    field.inputFormat === 'EMAIL'
                      ? e.target.value.toLowerCase()
                      : applyTextCase(e.target.value, field.text_case)
                  )
                }
                className={inputBase}
              />
            ) : null}

            {field.type === 'paragraph' ? (
              <div className="space-y-1.5">
                <textarea
                  rows={field.rows || 4}
                  disabled={readOnly}
                  placeholder={field.placeholder || 'Tuliskan uraian lengkap...'}
                  value={value || ''}
                  onKeyDown={(e) => {
                    if (field.noEnter && e.key === 'Enter') {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const cleaned = field.noEnter ? raw.replace(/[\r\n]+/g, ' ') : raw;
                    handleFieldChange(field.id, applyTextCase(cleaned, field.text_case));
                  }}
                  className={`${inputBase} resize-y`}
                />
                <div className="flex items-center justify-end text-xs text-slate-600">
                  <span className="font-bold tabular-nums text-slate-800">
                    {(value || '').length}
                    {field.maxChars ? ` / ${field.maxChars}` : ''} karakter
                  </span>
                </div>
              </div>
            ) : null}

            {field.type === 'number' ? (() => {
              const isNipField = /nip/i.test(`${field.tagKey || ''} ${field.label || ''}`);
              return (
                <div className="flex items-center gap-2.5 max-w-xs">
                  <input
                    type={isNipField ? 'text' : 'number'}
                    disabled={readOnly}
                    min={isNipField ? undefined : field.min}
                    max={isNipField ? undefined : field.max}
                    placeholder={isNipField ? (field.placeholder || 'Masukkan NIP atau "-"') : (field.placeholder || '0')}
                    value={value ?? ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (isNipField) {
                        const cleaned = v.replace(/[^0-9-]/g, '');
                        handleFieldChange(field.id, cleaned);
                      } else {
                        handleFieldChange(field.id, v);
                      }
                    }}
                    className={`${inputBase} tabular-nums`}
                  />
                  {field.unit ? (
                    <span className="text-xs font-semibold text-slate-500 shrink-0">{field.unit}</span>
                  ) : null}
                </div>
              );
            })() : null}

            {field.type === 'date' ? (
              <input
                type="date"
                disabled={readOnly}
                value={value || ''}
                onChange={(e) => handleFieldChange(field.id, e.target.value)}
                className={`${inputBase} max-w-xs`}
              />
            ) : null}

            {field.type === 'url' ? (
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  disabled={readOnly}
                  placeholder={field.placeholder || 'https://...'}
                  value={value || ''}
                  onChange={(e) => handleFieldChange(field.id, e.target.value)}
                  className={`${inputBase} pl-10`}
                />
              </div>
            ) : null}

            {field.type === 'select' ? (
              <select
                disabled={readOnly}
                value={value || ''}
                onChange={(e) => handleFieldChange(field.id, e.target.value)}
                className={inputBase}
              >
                <option value="">-- Pilih salah satu --</option>
                {(field.options || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : null}

            {field.type === 'radio' ? (
              <div className="space-y-2 pt-0.5">
                {(field.options || []).map((opt) => {
                  const active = value === opt;
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        active
                          ? 'border-brand-600 bg-brand-50/70 text-brand-900'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      } ${readOnly ? 'cursor-default opacity-90' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`radio-${field.id}`}
                        disabled={readOnly}
                        checked={active}
                        onChange={() => handleFieldChange(field.id, opt)}
                        className="accent-emerald-700 w-4 h-4"
                      />
                      <span className="text-sm font-medium">{opt}</span>
                    </label>
                  );
                })}
              </div>
            ) : null}

            {field.type === 'checkbox' ? (
              <div className="space-y-2 pt-0.5">
                {(field.options || []).map((opt) => {
                  const checked = Array.isArray(value) && value.includes(opt);
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'border-brand-600 bg-brand-50/70 text-brand-900'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      } ${readOnly ? 'cursor-default opacity-90' : ''}`}
                    >
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={checked}
                        onChange={() => handleCheckboxToggle(field.id, opt)}
                        className="accent-emerald-700 w-4 h-4 rounded"
                      />
                      <span className="text-sm font-medium">{opt}</span>
                    </label>
                  );
                })}
              </div>
            ) : null}

            {field.type === 'scale' ? (
              <div className="pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {Array.from(
                    { length: (field.scaleMax || 5) - (field.scaleMin || 1) + 1 },
                    (_, i) => (field.scaleMin || 1) + i
                  ).map((num) => {
                    const active = Number(value) === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={readOnly}
                        onClick={() => handleFieldChange(field.id, num)}
                        className={`w-11 h-11 rounded-xl border text-sm font-bold tabular-nums transition-all ${
                          active
                            ? 'bg-brand-800 text-white border-brand-800 shadow-card'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-brand-500 hover:bg-brand-50/50'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
                {field.scaleLeftLabel || field.scaleRightLabel ? (
                  <div className="flex items-center justify-between text-xs text-slate-500 mt-2 max-w-[260px]">
                    <span>{field.scaleLeftLabel}</span>
                    <span>{field.scaleRightLabel}</span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {field.type === 'studi_kasus' ? (
              <div className="space-y-3 pt-1">
                <div className="p-3 rounded-xl bg-brand-50/70 border border-brand-200 text-xs text-brand-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-brand-700 shrink-0" />
                  <span>
                    <strong>Studi Kasus:</strong> Paket soal &amp; timer dipilih oleh Fasilitator; peserta mengisi 4 kotak pemantik anti-Enter di bawah ini.
                  </span>
                </div>
                {STUDI_KASUS_PROMPTS.map((pr) => {
                  const skVal = values[pr.id] || '';
                  return (
                    <div key={pr.id} className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">
                        {pr.label} <span className="font-normal text-slate-500">— {pr.description}</span>
                      </label>
                      <textarea
                        rows={3}
                        disabled={readOnly}
                        placeholder={pr.placeholder}
                        value={skVal}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.preventDefault();
                        }}
                        onChange={(e) =>
                          handleFieldChange(pr.id, e.target.value.replace(/[\r\n]+/g, ' '))
                        }
                        className={`${inputBase} resize-y`}
                      />
                      <div className="flex justify-end text-xs text-slate-600">
                        <span className="font-bold tabular-nums text-slate-800">{skVal.length} karakter</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {field.type === 'file_upload' ? (
              <div className="space-y-2.5">
                {!readOnly ? (
                  <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 hover:bg-brand-50/40 hover:border-brand-400 transition-colors p-5 cursor-pointer text-center">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-brand-700 shadow-card">
                      <UploadCloud className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        Klik untuk memilih file dari perangkat
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Format: {field.accept || '.pdf,.docx,.jpg,.png'} • Maks. {field.maxSizeMb || 5} MB
                        • Otomatis masuk folder Google Drive
                      </p>
                    </div>
                    <input
                      type="file"
                      accept={field.accept || undefined}
                      onChange={(e) => handleFilePick(e, field)}
                      className="hidden"
                    />
                  </label>
                ) : null}

                {fileErrors[field.id] ? (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{fileErrors[field.id]}</span>
                  </div>
                ) : null}

                {fieldFiles.length > 0 ? (
                  <div className="space-y-2">
                    {fieldFiles.map((file, fileIdx) => (
                      <div
                        key={`${file.name}-${fileIdx}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-brand-700 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{file.name}</p>
                            <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {file.dataUrl || file.previewUrl || file.url ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(file)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-brand-700 hover:bg-brand-50 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Lihat Dokumen
                            </button>
                          ) : null}
                          {!readOnly ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveFile(files.indexOf(file))}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : readOnly ? (
                  <p className="text-xs text-slate-400 italic">Belum ada file diunggah.</p>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}

      {/* Modal Preview Dokumen Pop-Up */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Preview Dokumen'}
        size="xl"
        footer={
          <div className="flex items-center gap-2">
            {(previewDoc?.url || previewDoc?.dataUrl || previewDoc?.previewUrl) ? (
              <a
                href={previewDoc.url || previewDoc.dataUrl || previewDoc.previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka di Tab Baru
              </a>
            ) : null}
            <Button variant="secondary" onClick={() => setPreviewDoc(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {previewDoc ? (
          (() => {
            const rawSrc = previewDoc.previewUrl || previewDoc.url || previewDoc.dataUrl || '';
            const src = rawSrc.includes('drive.google.com')
              ? rawSrc.replace(/\/view(\?.*)?$/, '/preview').replace(/\/edit(\?.*)?$/, '/preview')
              : rawSrc;
            const isImage =
              (previewDoc.type || '').startsWith('image/') ||
              /\.(png|jpg|jpeg|webp|gif)$/i.test(previewDoc.name || '');
            if (!src) {
              return (
                <p className="text-xs text-slate-500">
                  Pratinjau tidak tersedia untuk file ini.
                </p>
              );
            }
            if (isImage) {
              return (
                <img
                  src={previewDoc.dataUrl || src}
                  alt={previewDoc.name}
                  className="max-h-[65vh] mx-auto rounded-xl border border-slate-200 object-contain"
                />
              );
            }
            return (
              <iframe
                src={src}
                title={previewDoc.name}
                className="w-full h-[65vh] rounded-xl border border-slate-200 bg-slate-50"
              />
            );
          })()
        ) : null}
      </Modal>
    </div>
  );
}
