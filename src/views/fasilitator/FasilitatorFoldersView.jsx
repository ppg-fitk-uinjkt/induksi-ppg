import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { buildDriveTree } from '../../utils/folderBuilder.js';
import { FolderTreeExplorer } from '../../components/ui/FolderTreeExplorer.jsx';

export function FasilitatorFoldersView() {
  const { data, currentUser } = useApp();
  const tree = useMemo(
    () =>
      buildDriveTree({
        role: 'fasilitator',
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
        <h2 className="text-lg font-extrabold text-slate-900">Folder Bimbingan Saya</h2>
        <p className="text-sm text-slate-500">
          Menampilkan folder peserta yang diplotting kepada Anda dan arsip Berita Acara yang Anda terbitkan.
        </p>
      </div>
      <FolderTreeExplorer tree={tree} />
    </div>
  );
}
