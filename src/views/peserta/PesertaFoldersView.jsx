import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { buildDriveTree } from '../../utils/folderBuilder.js';
import { FolderTreeExplorer } from '../../components/ui/FolderTreeExplorer.jsx';

export function PesertaFoldersView() {
  const { data, currentUser } = useApp();
  const tree = useMemo(
    () =>
      buildDriveTree({
        role: 'peserta',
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
        <h2 className="text-lg font-extrabold text-slate-900">Folder Tugas Pribadi Saya</h2>
        <p className="text-sm text-slate-500">
          Setiap tugas yang Anda unggah otomatis dikelompokkan rapi di dalam folder nama Anda pada masing-masing sesi Induksi.
        </p>
      </div>
      <FolderTreeExplorer
        tree={tree}
        title="Folder Google Drive Pribadi"
        hint={`Terisolasi khusus untuk akun ${currentUser?.accountNo} - ${currentUser?.fullName}`}
      />
    </div>
  );
}
