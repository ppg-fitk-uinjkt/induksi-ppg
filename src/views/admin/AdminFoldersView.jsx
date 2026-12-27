import React, { useMemo, useState } from 'react';
import { FolderSync, ExternalLink } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { getGasUrl } from '../../utils/gasClient.js';
import { buildDriveTree } from '../../utils/folderBuilder.js';
import { FolderTreeExplorer } from '../../components/ui/FolderTreeExplorer.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';

export function AdminFoldersView() {
  const { data, currentUser, syncDriveFoldersForInduksi } = useApp();
  const [syncingDrive, setSyncingDrive] = useState(false);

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

  const handleSyncAllDrive = async () => {
    setSyncingDrive(true);
    try {
      for (const ind of data.induksiList) {
        await syncDriveFoldersForInduksi(ind.id);
      }
    } finally {
      setSyncingDrive(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Arsip Folder Google Drive (Root)</h2>
          <p className="text-sm text-slate-500">
            Seluruh administrasi sesi Induksi, pengumpulan tugas per peserta, hingga Berita Acara tersusun otomatis dalam hierarki folder rapi di Google Drive resmi.
          </p>
        </div>
        {getGasUrl() && data.induksiList.length > 0 ? (
          <Button
            icon={FolderSync}
            disabled={syncingDrive}
            onClick={handleSyncAllDrive}
          >
            {syncingDrive ? 'Membuat Folder Drive...' : 'Buat / Sinkronkan ke Google Drive'}
          </Button>
        ) : null}
      </div>

      {data.induksiList.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {data.induksiList.map((ind) => (
            <div
              key={ind.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <span className="font-bold text-slate-800">{ind.code}</span>
              {ind.driveFolderId ? (
                <>
                  <Badge tone="brand">Terbuat di Drive</Badge>
                  {ind.taskFolderUrl ? (
                    <a
                      href={ind.taskFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-brand-700 font-semibold hover:underline"
                    >
                      Buka Folder Tugas
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : null}
                </>
              ) : (
                <Badge tone="warning">Belum di Drive</Badge>
              )}
            </div>
          ))}
        </div>
      ) : null}

      <FolderTreeExplorer tree={tree} />
    </div>
  );
}
