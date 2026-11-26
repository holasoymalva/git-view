import React, { useState } from 'react';
import { FolderOpen, GitBranchPlus, Download, X, Clock } from 'lucide-react';
import type { AppConfig, WorkspaceEntry } from '../types/git';

interface OpenRepoModalProps {
  config: AppConfig;
  onOpenLocal: (path: string) => Promise<void>;
  onInitRepo: (path: string) => Promise<void>;
  onCloneRepo: (url: string, targetDir: string) => Promise<void>;
  onOpenWorkspace: (ws: WorkspaceEntry) => void;
  onClose: () => void;
}

export const OpenRepoModal: React.FC<OpenRepoModalProps> = ({
  config,
  onOpenLocal,
  onInitRepo,
  onCloneRepo,
  onOpenWorkspace,
  onClose,
}) => {
  const [tab, setTab] = useState<'open' | 'clone' | 'init'>('open');
  const [localPath, setLocalPath] = useState('');
  const [cloneUrl, setCloneUrl] = useState('');
  const [cloneTarget, setCloneTarget] = useState('');
  const [initPath, setInitPath] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(620px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Open, Clone, or Initialize Repository</span>
          <button className="btn btn-xs btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, padding: '8px 18px 0', borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
          <button className={`btn btn-ghost ${tab === 'open' ? 'btn-primary' : ''}`} onClick={() => setTab('open')}>
            <FolderOpen size={13} /> Open Local
          </button>
          <button className={`btn btn-ghost ${tab === 'clone' ? 'btn-primary' : ''}`} onClick={() => setTab('clone')}>
            <Download size={13} /> Clone Remote
          </button>
          <button className={`btn btn-ghost ${tab === 'init' ? 'btn-primary' : ''}`} onClick={() => setTab('init')}>
            <GitBranchPlus size={13} /> Init New Repo
          </button>
        </div>

        <div className="modal-body">
          {tab === 'open' && (
            <>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  style={{ flex: 1, fontFamily: 'var(--font-mono)' }}
                  placeholder="/path/to/your/git-repository"
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && localPath.trim() && run(() => onOpenLocal(localPath.trim()))}
                />
                <button
                  className="btn btn-primary"
                  disabled={busy || !localPath.trim()}
                  onClick={() => run(() => onOpenLocal(localPath.trim()))}
                >
                  Open
                </button>
              </div>

              {config.workspaces.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
                    Workspaces
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {config.workspaces.map((ws) => (
                      <div
                        key={ws.id}
                        className="sidebar-item"
                        onClick={() => {
                          onOpenWorkspace(ws);
                          onClose();
                        }}
                      >
                        <span>
                          <strong>{ws.name}</strong> ({ws.repos.length} repos)
                        </span>
                        <span className="pill-count">Open All</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {config.recentRepos.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Clock size={11} /> Recent Repositories
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {config.recentRepos.map((rp) => (
                      <div
                        key={rp}
                        className="sidebar-item"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
                        onClick={() => run(() => onOpenLocal(rp))}
                      >
                        {rp}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'clone' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Repository URL (HTTPS or SSH)</span>
                <input
                  value={cloneUrl}
                  onChange={(e) => setCloneUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo.git"
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Destination Directory</span>
                <input
                  value={cloneTarget}
                  onChange={(e) => setCloneTarget(e.target.value)}
                  placeholder="/Users/you/projects/repo"
                />
              </label>
              <div>
                <button
                  className="btn btn-primary"
                  disabled={busy || !cloneUrl.trim() || !cloneTarget.trim()}
                  onClick={() => run(() => onCloneRepo(cloneUrl.trim(), cloneTarget.trim()))}
                >
                  {busy ? 'Cloning...' : 'Clone & Open'}
                </button>
              </div>
            </div>
          )}

          {tab === 'init' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Directory to Initialize</span>
                <input
                  value={initPath}
                  onChange={(e) => setInitPath(e.target.value)}
                  placeholder="/Users/you/projects/my-new-repo"
                />
              </label>
              <div>
                <button
                  className="btn btn-primary"
                  disabled={busy || !initPath.trim()}
                  onClick={() => run(() => onInitRepo(initPath.trim()))}
                >
                  {busy ? 'Initializing...' : 'Initialize Git Repository'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
