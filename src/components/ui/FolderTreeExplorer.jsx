import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Folder,
  FolderOpen,
  FileText,
  FileSpreadsheet,
  ChevronRight,
  HardDrive,
  Search,
  ArrowLeft,
} from 'lucide-react';
import { formatDateTimeID, formatFileSize } from '../../utils/geo.js';
import { Badge } from './Badge.jsx';

function findNodeAndPath(root, targetId, path = []) {
  const nextPath = [...path, root];
  if (root.id === targetId) return { node: root, path: nextPath };
  if (root.children) {
    for (const child of root.children) {
      if (child.type === 'folder') {
        const res = findNodeAndPath(child, targetId, nextPath);
        if (res) return res;
      }
    }
  }
  return null;
}

function TreeBranch({ node, activeId, onSelect, level = 0 }) {
  const [expanded, setExpanded] = useState(level < 2);
  const subFolders = (node.children || []).filter((c) => c.type === 'folder');
  const isActive = node.id === activeId;

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          onSelect(node.id);
          if (subFolders.length > 0) setExpanded((v) => !v);
        }}
        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium transition-colors ${
          isActive
            ? 'bg-brand-50 text-brand-800 border border-brand-200/70'
            : 'text-slate-600 hover:bg-slate-100 border border-transparent'
        }`}
        style={{ paddingLeft: `${level * 12 + 10}px` }}
      >
        {isActive || expanded ? (
          <FolderOpen className="w-4 h-4 shrink-0 text-amber-600" />
        ) : (
          <Folder className="w-4 h-4 shrink-0 text-amber-500" />
        )}
        <span className="truncate flex-1">{node.name}</span>
      </button>
      {expanded && subFolders.length > 0 ? (
        <div className="mt-0.5 space-y-0.5">
          {subFolders.map((sub) => (
            <TreeBranch
              key={sub.id}
              node={sub}
              activeId={activeId}
              onSelect={onSelect}
              level={level + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function FolderTreeExplorer({ tree, title = 'Explorer Struktur Folder Google Drive', hint }) {
  const [activeId, setActiveId] = useState(tree?.id || 'root');
  const [query, setQuery] = useState('');

  const { node: activeNode, path } = useMemo(() => {
    return findNodeAndPath(tree, activeId) || { node: tree, path: [tree] };
  }, [tree, activeId]);

  const items = useMemo(() => {
    const raw = activeNode?.children || [];
    if (!query.trim()) return raw;
    const q = query.trim().toLowerCase();
    return raw.filter((item) => item.name.toLowerCase().includes(q));
  }, [activeNode, query]);

  const parentFolder = path.length > 1 ? path[path.length - 2] : null;

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl shadow-soft overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-700 shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">{title}</h3>
            <p className="text-xs text-slate-500 truncate">
              {hint || 'Hierarki otomatis tersinkron ke Google Drive (simulasi lokal)'}
            </p>
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari folder atau file..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full h-9 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600 transition-colors"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Sidebar Tree */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-100 p-3 bg-slate-50/50 max-h-[420px] lg:max-h-[560px] overflow-y-auto">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2.5 mb-2">
            Struktur Direktori
          </p>
          <TreeBranch node={tree} activeId={activeId} onSelect={setActiveId} />
        </aside>

        {/* Main Content */}
        <div className="lg:col-span-8 xl:col-span-9 p-4 sm:p-5">
          {/* Breadcrumbs */}
          <div className="flex flex-wrap items-center gap-1.5 pb-4 mb-4 border-b border-slate-100">
            {parentFolder ? (
              <button
                type="button"
                onClick={() => setActiveId(parentFolder.id)}
                className="inline-flex items-center gap-1 px-2 py-1 mr-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Naik
              </button>
            ) : null}
            {path.map((p, idx) => (
              <React.Fragment key={p.id}>
                {idx > 0 ? <ChevronRight className="w-3.5 h-3.5 text-slate-400" /> : null}
                <button
                  type="button"
                  onClick={() => setActiveId(p.id)}
                  className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    idx === path.length - 1
                      ? 'bg-brand-50 text-brand-800'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {p.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          {items.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <Folder className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Folder masih kosong</p>
              <p className="text-xs text-slate-500 mt-0.5">
                File akan otomatis muncul di sini setelah peserta mengumpulkan tugas atau Berita Acara dibuat.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {items.map((item, idx) => {
                if (item.type === 'folder') {
                  const childCount = item.children?.length || 0;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.2) }}
                      onClick={() => setActiveId(item.id)}
                      className="group flex items-center gap-3.5 p-3.5 rounded-2xl border border-slate-200/80 bg-white hover:border-brand-300 hover:bg-brand-50/30 transition-all text-left shadow-card"
                    >
                      <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600 shrink-0 group-hover:scale-105 transition-transform">
                        <Folder className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {item.subtitle || `${childCount} item di dalam`}
                        </p>
                      </div>
                      <Badge tone="neutral">{childCount}</Badge>
                    </motion.button>
                  );
                }

                const isSheet = item.ext === 'XLSX' || item.ext === 'CSV';
                const FileIcon = isSheet ? FileSpreadsheet : FileText;

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.2) }}
                    className="flex items-start gap-3.5 p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/50"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isSheet
                          ? 'bg-brand-50 border-brand-200/70 text-brand-700'
                          : 'bg-sky-50 border-sky-200/70 text-sky-700'
                      }`}
                    >
                      <FileIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                      {item.meta ? (
                        <p className="text-xs text-slate-600 mt-0.5 truncate">{item.meta}</p>
                      ) : null}
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {item.ext} • {formatFileSize(item.size)} • {formatDateTimeID(item.updatedAt)}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
