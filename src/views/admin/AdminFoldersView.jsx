import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { buildDriveTree } from '../../utils/folderBuilder.js';
import { FolderTreeExplorer } from '../../components/ui/FolderTreeExplorer.jsx';

export function AdminFoldersView() {
  const { data, currentUser } = useApp();
  const tree = useMemo(
    () =>
      buildDriveTree({
        role: 'admin',
        currentUserId: currentUser?.id,
        induksiList: data.induksiList,
        users: data.users,
        plotting: data.plotting,
        assignments: data.assignments,
        submissions: data.submissions,
        attendance: data.attendance,
        beritaAcara: data.beritaAcara,
      }),
    [data, currentUser]
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Arsip Folder Google Drive (Root)</h2>
        <p className="text-sm text-slate-500">
          Seluruh administrasi sesi Induksi, pengumpulan tugas per peserta, hingga Berita Acara tersusun otomatis dalam hierarki folder rapi.
        </p>
      </div>
      <FolderTreeExplorer tree={tree} />
    </div>
  );
}
