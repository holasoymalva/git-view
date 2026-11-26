import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  Globe,
  Tag,
  Archive,
  FolderGit2,
  Package,
  Workflow,
  GitPullRequest,
  Plus,
  Trash2,
  Play,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  ExternalLink,
} from 'lucide-react';
import type { RepoSummary } from '../types/git';

interface LeftSidebarProps {
  summary: RepoSummary;
  onCheckout: (ref: string) => void;
  onCreateBranch: () => void;
  onDeleteBranch: (name: string) => void;
  onMergeBranch: (name: string) => void;
  onAddRemote: () => void;
  onDeleteTag: (name: string) => void;
  onCreateTag: () => void;
  onApplyStash: (ref: string, pop: boolean) => void;
  onDropStash: (ref: string) => void;
  onOpenWorktree: (path: string) => void;
  onAddWorktree: () => void;
  onRemoveWorktree: (path: string) => void;
  onUpdateSubmodules: () => void;
  onSyncSubmodules: () => void;
  onOpenGitFlow: () => void;
  onOpenHosting: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  summary,
  onCheckout,
  onCreateBranch,
  onDeleteBranch,
  onMergeBranch,
  onAddRemote,
  onDeleteTag,
  onCreateTag,
  onApplyStash,
  onDropStash,
  onOpenWorktree,
  onAddWorktree,
  onRemoveWorktree,
  onUpdateSubmodules,
  onSyncSubmodules,
  onOpenGitFlow,
  onOpenHosting,
}) => {
  const [open, setOpen] = useState<Record<string, boolean>>({
    local: true,
    remote: true,
    tags: false,
    stashes: true,
    worktrees: false,
    submodules: false,
    gitflow: false,
    hosting: true,
  });

  const toggle = (key: string) => setOpen((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <aside className="left-sidebar">
      {/* LOCAL BRANCHES */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('local')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.local ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <GitBranch size={12} /> Local ({summary.branches.local.length})
          </span>
          <span
            title="New branch"
            onClick={(e) => {
              e.stopPropagation();
              onCreateBranch();
            }}
          >
            <Plus size={13} />
          </span>
        </button>
        {open.local && (
          <div className="sidebar-list">
            {summary.branches.local.map((b) => (
              <div
                key={b.name}
                className={`sidebar-item ${b.isCurrent ? 'current' : ''}`}
                onDoubleClick={() => !b.isCurrent && onCheckout(b.name)}
                title={`${b.name} (${b.commit}) — Double-click to checkout`}
              >
                <span className="sidebar-item-label">
                  <GitBranch size={12} />
                  <span>{b.name}</span>
                  {(b.ahead > 0 || b.behind > 0) && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, opacity: 0.8 }}>
                      {b.ahead > 0 && (
                        <>
                          <ArrowUp size={9} />
                          {b.ahead}
                        </>
                      )}
                      {b.behind > 0 && (
                        <>
                          <ArrowDown size={9} />
                          {b.behind}
                        </>
                      )}
                    </span>
                  )}
                </span>
                {!b.isCurrent && (
                  <div className="sidebar-item-actions">
                    <button
                      className="btn btn-xs btn-ghost"
                      title="Checkout"
                      onClick={() => onCheckout(b.name)}
                    >
                      <Play size={10} />
                    </button>
                    <button
                      className="btn btn-xs btn-ghost"
                      title={`Merge ${b.name} into current`}
                      onClick={() => onMergeBranch(b.name)}
                    >
                      M
                    </button>
                    <button
                      className="btn btn-xs btn-ghost"
                      title="Delete branch"
                      onClick={() => onDeleteBranch(b.name)}
                    >
                      <Trash2 size={10} color="var(--red)" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* REMOTES */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('remote')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.remote ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Globe size={12} /> Remotes ({summary.remotes.length})
          </span>
          <span
            title="Add remote"
            onClick={(e) => {
              e.stopPropagation();
              onAddRemote();
            }}
          >
            <Plus size={13} />
          </span>
        </button>
        {open.remote && (
          <div className="sidebar-list">
            {summary.remotes.length === 0 && (
              <div style={{ padding: '4px 8px', fontSize: 11, color: 'var(--text-muted)' }}>No remotes configured</div>
            )}
            {summary.remotes.map((r) => (
              <div key={r.name} style={{ marginBottom: 4 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--blue)', padding: '3px 8px' }} title={r.fetchUrl}>
                  {r.name}
                </div>
                {summary.branches.remote
                  .filter((rb) => rb.remote === r.name)
                  .map((rb) => (
                    <div
                      key={rb.name}
                      className="sidebar-item"
                      style={{ paddingLeft: 18 }}
                      onDoubleClick={() => onCheckout(rb.name)}
                    >
                      <span className="sidebar-item-label">
                        <GitBranch size={11} />
                        {rb.name.slice(r.name.length + 1)}
                      </span>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PULL REQUESTS & ISSUES (GitHub / GitLab) */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('hosting')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.hosting ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <GitPullRequest size={12} /> PRs &amp; Issues
          </span>
          <span className="pill-count">{summary.hosting.provider !== 'unknown' ? summary.hosting.provider : 'local'}</span>
        </button>
        {open.hosting && (
          <div className="sidebar-list">
            <button className="btn" style={{ width: '100%', justifyContent: 'center' }} onClick={onOpenHosting}>
              <GitPullRequest size={13} />
              {summary.hosting.provider !== 'unknown'
                ? `Open ${summary.hosting.provider.toUpperCase()} PRs & Issues`
                : 'Connect GitHub / GitLab'}
            </button>
          </div>
        )}
      </div>

      {/* STASHES */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('stashes')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.stashes ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Archive size={12} /> Stashes ({summary.stashes.length})
          </span>
        </button>
        {open.stashes && (
          <div className="sidebar-list">
            {summary.stashes.length === 0 ? (
              <div style={{ padding: '4px 8px', fontSize: 11, color: 'var(--text-muted)' }}>No stashes</div>
            ) : (
              summary.stashes.map((s) => (
                <div key={s.ref} className="sidebar-item" title={`${s.ref}: ${s.message}`}>
                  <span className="sidebar-item-label">
                    <Archive size={11} />
                    <span>{s.message || s.ref}</span>
                  </span>
                  <div className="sidebar-item-actions">
                    <button className="btn btn-xs btn-ghost" title="Pop stash" onClick={() => onApplyStash(s.ref, true)}>
                      Pop
                    </button>
                    <button className="btn btn-xs btn-ghost" title="Drop stash" onClick={() => onDropStash(s.ref)}>
                      <Trash2 size={10} color="var(--red)" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* TAGS */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('tags')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.tags ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Tag size={12} /> Tags ({summary.tags.length})
          </span>
          <span
            title="Create tag"
            onClick={(e) => {
              e.stopPropagation();
              onCreateTag();
            }}
          >
            <Plus size={13} />
          </span>
        </button>
        {open.tags && (
          <div className="sidebar-list">
            {summary.tags.map((t) => (
              <div key={t.name} className="sidebar-item">
                <span className="sidebar-item-label">
                  <Tag size={11} color="var(--amber)" /> {t.name}
                </span>
                <div className="sidebar-item-actions">
                  <button className="btn btn-xs btn-ghost" onClick={() => onDeleteTag(t.name)}>
                    <Trash2 size={10} color="var(--red)" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* WORKTREES (PRO) */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('worktrees')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.worktrees ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <FolderGit2 size={12} /> Worktrees ({summary.worktrees.length})
          </span>
          <span
            title="Add worktree"
            onClick={(e) => {
              e.stopPropagation();
              onAddWorktree();
            }}
          >
            <Plus size={13} />
          </span>
        </button>
        {open.worktrees && (
          <div className="sidebar-list">
            {summary.worktrees.map((wt) => (
              <div key={wt.path} className={`sidebar-item ${wt.path === summary.repoPath ? 'current' : ''}`} title={wt.path}>
                <span className="sidebar-item-label" onClick={() => onOpenWorktree(wt.path)}>
                  <FolderGit2 size={11} /> {wt.branch || '(detached)'}
                </span>
                <div className="sidebar-item-actions">
                  <button className="btn btn-xs btn-ghost" title="Open in tab" onClick={() => onOpenWorktree(wt.path)}>
                    <ExternalLink size={10} />
                  </button>
                  {!wt.isMain && (
                    <button className="btn btn-xs btn-ghost" title="Remove worktree" onClick={() => onRemoveWorktree(wt.path)}>
                      <Trash2 size={10} color="var(--red)" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SUBMODULES */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('submodules')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.submodules ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Package size={12} /> Submodules ({summary.submodules.length})
          </span>
        </button>
        {open.submodules && (
          <div className="sidebar-list">
            <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
              <button className="btn btn-xs" style={{ flex: 1 }} onClick={onUpdateSubmodules}>
                <RefreshCw size={10} /> Update
              </button>
              <button className="btn btn-xs" style={{ flex: 1 }} onClick={onSyncSubmodules}>
                Sync
              </button>
            </div>
            {summary.submodules.length === 0 ? (
              <div style={{ padding: '4px 8px', fontSize: 11, color: 'var(--text-muted)' }}>No submodules</div>
            ) : (
              summary.submodules.map((sm) => (
                <div key={sm.path} className="sidebar-item">
                  <span className="sidebar-item-label">{sm.path}</span>
                  <span className="pill-count">{sm.status}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* GIT FLOW */}
      <div className="sidebar-section">
        <button className="sidebar-section-header" onClick={() => toggle('gitflow')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {open.gitflow ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Workflow size={12} /> Git Flow
          </span>
          <span className="pill-count">{summary.gitFlow.initialized ? 'ON' : 'OFF'}</span>
        </button>
        {open.gitflow && (
          <div className="sidebar-list">
            <button className="btn" style={{ width: '100%', justifyContent: 'center' }} onClick={onOpenGitFlow}>
              <Workflow size={13} /> {summary.gitFlow.initialized ? 'Git Flow Actions' : 'Initialize Git Flow'}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
