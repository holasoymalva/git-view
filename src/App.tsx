import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  FolderOpen,
  Plus,
  X,
  RefreshCw,
  ArrowDownToLine,
  ArrowUpFromLine,
  Archive,
  ArchiveRestore,
  Undo2,
  Terminal,
  Settings,
  Command,
  Sun,
  Moon,
  User,
  AlertTriangle,
  GitPullRequest,
} from 'lucide-react';
import { api } from './api/client';
import type {
  AppConfig,
  CommitDetails,
  CommitNode,
  ConflictFileData,
  FileDiff,
  FileStatusItem,
  RebaseCommitItem,
  RepoSummary,
  UserProfile,
  WorkspaceEntry,
} from './types/git';
import { LeftSidebar } from './components/LeftSidebar';
import { CommitGraph } from './components/CommitGraph';
import { RightPanel } from './components/RightPanel';
import { DiffViewer } from './components/DiffViewer';
import { MergeConflictEditor } from './components/MergeConflictEditor';
import { InteractiveRebaseModal } from './components/InteractiveRebaseModal';
import { SettingsModal } from './components/SettingsModal';
import { OpenRepoModal } from './components/OpenRepoModal';
import { HostingModal } from './components/HostingModal';
import { GitFlowModal } from './components/GitFlowModal';
import { TerminalDrawer } from './components/TerminalDrawer';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';

interface OpenTab {
  path: string;
  name: string;
}

export const App: React.FC = () => {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [summary, setSummary] = useState<RepoSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const [selectedCommitHash, setSelectedCommitHash] = useState<string | 'WIP'>('WIP');
  const [commitDetails, setCommitDetails] = useState<CommitDetails | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Center pane overlay: DiffViewer or MergeConflictEditor
  const [activeDiff, setActiveDiff] = useState<{
    diff: FileDiff;
    mode: 'working-unstaged' | 'working-staged' | 'commit';
    file?: FileStatusItem;
  } | null>(null);
  const [activeConflict, setActiveConflict] = useState<ConflictFileData | null>(null);

  // Modals & drawers
  const [showOpenRepo, setShowOpenRepo] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHosting, setShowHosting] = useState(false);
  const [showGitFlow, setShowGitFlow] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [rebaseModal, setRebaseModal] = useState<{ baseHash: string; commits: RebaseCommitItem[] } | null>(null);

  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }, []);

  const refreshSummary = useCallback(
    async (repoPath?: string, search = searchQuery) => {
      const target = repoPath ?? activeRepo;
      if (!target) return;
      setLoading(true);
      try {
        const data = await api.getSummary(target, { search });
        setSummary(data);
      } catch (e: unknown) {
        notify(e instanceof Error ? e.message : String(e), true);
      } finally {
        setLoading(false);
      }
    },
    [activeRepo, searchQuery, notify]
  );

  // Bootstrap app
  useEffect(() => {
    api
      .health()
      .then(async (h) => {
        setConfig(h.config);
        document.documentElement.setAttribute('data-theme', h.config.theme || 'dark');
        if (h.initialRepo) {
          const opened = await api.openRepo(h.initialRepo);
          setTabs([opened]);
          setActiveRepo(opened.path);
        } else if (h.config.recentRepos.length > 0) {
          try {
            const opened = await api.openRepo(h.config.recentRepos[0]);
            setTabs([opened]);
            setActiveRepo(opened.path);
          } catch {
            setShowOpenRepo(true);
          }
        } else {
          setShowOpenRepo(true);
        }
      })
      .catch((e) => notify(`Failed to connect to GitView server: ${e.message}`, true));
  }, [notify]);

  useEffect(() => {
    if (activeRepo) {
      setActiveDiff(null);
      setActiveConflict(null);
      setSelectedCommitHash('WIP');
      setCommitDetails(null);
      refreshSummary(activeRepo, searchQuery);
    }
  }, [activeRepo]);

  // Debounced search refresh
  useEffect(() => {
    if (!activeRepo) return;
    const t = setTimeout(() => {
      refreshSummary(activeRepo, searchQuery);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowPalette((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '`') {
        e.preventDefault();
        setShowTerminal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openRepoPath = async (repoPath: string) => {
    try {
      const opened = await api.openRepo(repoPath);
      setTabs((prev) => (prev.some((t) => t.path === opened.path) ? prev : [...prev, opened]));
      setActiveRepo(opened.path);
      const updatedCfg = await api.getConfig();
      setConfig(updatedCfg);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : String(e), true);
    }
  };

  const openWorkspace = async (ws: WorkspaceEntry) => {
    let lastOpened: string | null = null;
    for (const rp of ws.repos) {
      try {
        const opened = await api.openRepo(rp);
        setTabs((prev) => (prev.some((t) => t.path === opened.path) ? prev : [...prev, opened]));
        lastOpened = opened.path;
      } catch {
        // skip invalid repo in workspace
      }
    }
    if (lastOpened) {
      setActiveRepo(lastOpened);
      notify(`Opened workspace "${ws.name}"`);
    }
  };

  const closeTab = (path: string) => {
    setTabs((prev) => {
      const next = prev.filter((t) => t.path !== path);
      if (activeRepo === path) {
        setActiveRepo(next[0]?.path ?? null);
        if (next.length === 0) setSummary(null);
      }
      return next;
    });
  };

  const runAction = async (fn: () => Promise<unknown>, successMsg?: string) => {
    try {
      await fn();
      if (successMsg) notify(successMsg);
      await refreshSummary();
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : String(e), true);
      await refreshSummary();
    }
  };

  const handleSelectCommit = async (hash: string | 'WIP') => {
    setSelectedCommitHash(hash);
    setActiveDiff(null);
    setActiveConflict(null);
    if (hash === 'WIP' || !activeRepo) {
      setCommitDetails(null);
      return;
    }
    try {
      const details = await api.getCommit(activeRepo, hash);
      setCommitDetails(details);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : String(e), true);
    }
  };

  const handleSelectWorkingFile = async (file: FileStatusItem, staged: boolean) => {
    if (!activeRepo) return;
    setActiveConflict(null);
    try {
      const diff = await api.getFileDiff(activeRepo, file.path, staged, file.untracked && !staged);
      setActiveDiff({ diff, mode: staged ? 'working-staged' : 'working-unstaged', file });
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : String(e), true);
    }
  };

  const handleSelectConflictFile = async (file: FileStatusItem) => {
    if (!activeRepo) return;
    setActiveDiff(null);
    try {
      const data = await api.getConflictFile(activeRepo, file.path);
      setActiveConflict(data);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : String(e), true);
    }
  };

  const handlePatchHunk = async (patch: string, action: 'stage' | 'unstage' | 'discard') => {
    if (!activeRepo || !activeDiff?.file) return;
    await runAction(async () => {
      if (action === 'stage') await api.applyPatch(activeRepo, patch, { cached: true });
      else if (action === 'unstage') await api.applyPatch(activeRepo, patch, { cached: true, reverse: true });
      else await api.applyPatch(activeRepo, patch, { reverse: true });

      // Reload diff for the same file
      const isStaged = activeDiff.mode === 'working-staged';
      const updated = await api.getFileDiff(activeRepo, activeDiff.file!.path, isStaged, false);
      if (updated.hunks.length === 0) setActiveDiff(null);
      else setActiveDiff({ ...activeDiff, diff: updated });
    });
  };

  const handleGraphContextAction = async (action: string, commit: CommitNode) => {
    if (!activeRepo) return;
    if (action === 'create-branch') {
      const name = window.prompt(`Create branch at ${commit.shortHash}:`);
      if (name?.trim()) await runAction(() => api.createBranch(activeRepo, name.trim(), commit.hash, true), `Branch ${name} created`);
    } else if (action === 'checkout') {
      await runAction(() => api.checkout(activeRepo, commit.hash), `Checked out ${commit.shortHash}`);
    } else if (action === 'create-tag') {
      const name = window.prompt(`Tag name at ${commit.shortHash}:`);
      if (name?.trim()) await runAction(() => api.createTag(activeRepo, name.trim(), commit.hash), `Tag ${name} created`);
    } else if (action === 'interactive-rebase') {
      try {
        const res = await api.getRebaseCommits(activeRepo, commit.hash);
        setRebaseModal({ baseHash: commit.hash, commits: res.commits });
      } catch (e: unknown) {
        notify(e instanceof Error ? e.message : String(e), true);
      }
    } else if (action === 'rebase-onto') {
      await runAction(() => api.rebase(activeRepo, commit.hash), `Rebased onto ${commit.shortHash}`);
    } else if (action === 'merge') {
      await runAction(() => api.merge(activeRepo, commit.hash), `Merged ${commit.shortHash}`);
    } else if (action === 'cherry-pick') {
      await runAction(() => api.cherryPick(activeRepo, commit.hash), `Cherry-picked ${commit.shortHash}`);
    } else if (action === 'revert') {
      await runAction(() => api.revert(activeRepo, commit.hash), `Reverted ${commit.shortHash}`);
    } else if (action === 'reset-soft' || action === 'reset-mixed' || action === 'reset-hard') {
      const mode = action.replace('reset-', '') as 'soft' | 'mixed' | 'hard';
      if (mode === 'hard' && !window.confirm(`Hard reset to ${commit.shortHash}? Uncommitted changes will be lost.`)) return;
      await runAction(() => api.reset(activeRepo, commit.hash, mode), `Reset (${mode}) to ${commit.shortHash}`);
    }
  };

  const toggleTheme = async () => {
    if (!config) return;
    const nextTheme = config.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    const updated = await api.saveConfig({ ...config, theme: nextTheme });
    setConfig(updated);
  };

  const activeProfile = config?.profiles.find((p) => p.id === config.activeProfileId) ?? config?.profiles[0];

  const paletteCommands: PaletteCommand[] = useMemo(() => {
    if (!activeRepo) return [];
    return [
      { id: 'fetch', category: 'Remote', label: 'Fetch All (Prune)', run: () => runAction(() => api.fetch(activeRepo), 'Fetched all remotes') },
      { id: 'pull', category: 'Remote', label: 'Pull Current Branch', run: () => runAction(() => api.pull(activeRepo), 'Pulled latest changes') },
      { id: 'pull-rebase', category: 'Remote', label: 'Pull with Rebase', run: () => runAction(() => api.pull(activeRepo, true), 'Pulled with rebase') },
      { id: 'push', category: 'Remote', label: 'Push Current Branch', run: () => runAction(() => api.push(activeRepo), 'Pushed to remote') },
      {
        id: 'branch',
        category: 'Branch',
        label: 'Create New Branch',
        run: () => {
          const name = window.prompt('New branch name:');
          if (name?.trim()) runAction(() => api.createBranch(activeRepo, name.trim()), `Created branch ${name}`);
        },
      },
      {
        id: 'stash',
        category: 'Stash',
        label: 'Stash Working Changes',
        run: () => {
          const msg = window.prompt('Stash message (optional):') ?? undefined;
          runAction(() => api.saveStash(activeRepo, msg), 'Changes stashed');
        },
      },
      { id: 'pop', category: 'Stash', label: 'Pop Latest Stash', run: () => runAction(() => api.applyStash(activeRepo, 'stash@{0}', true), 'Popped stash') },
      { id: 'undo', category: 'History', label: 'Undo Last HEAD Move (Reflog)', run: () => runAction(() => api.undo(activeRepo), 'Undid last HEAD move') },
      { id: 'prs', category: 'Hosting', label: 'Open GitHub / GitLab Pull Requests & Issues', run: () => setShowHosting(true) },
      { id: 'gitflow', category: 'Workflow', label: 'Open Git Flow Manager', run: () => setShowGitFlow(true) },
      { id: 'terminal', category: 'Tools', label: 'Toggle Integrated Terminal', shortcut: 'Ctrl+`', run: () => setShowTerminal((v) => !v) },
      { id: 'settings', category: 'App', label: 'Open Settings (Profiles, Workspaces, AI)', run: () => setShowSettings(true) },
      { id: 'open', category: 'App', label: 'Open / Clone / Init Repository', run: () => setShowOpenRepo(true) },
    ];
  }, [activeRepo]);

  return (
    <div className="app-shell">
      {/* Top Multi-Repo Tab Bar */}
      <div className="tab-bar">
        <div className="brand-chip">
          <GitBranch size={16} />
          <span>GitView</span>
        </div>

        <div className="repo-tabs">
          {tabs.map((t) => (
            <div
              key={t.path}
              className={`repo-tab ${t.path === activeRepo ? 'active' : ''}`}
              onClick={() => setActiveRepo(t.path)}
              title={t.path}
            >
              <span>{t.name}</span>
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.path);
                }}
                style={{ display: 'inline-flex', opacity: 0.7 }}
              >
                <X size={12} />
              </span>
            </div>
          ))}
          <button className="btn btn-xs btn-ghost" onClick={() => setShowOpenRepo(true)} title="Open, Clone, or Init Repo">
            <Plus size={14} />
          </button>
        </div>

        <div className="toolbar-group">
          <button className="btn btn-xs btn-ghost" onClick={() => setShowPalette(true)} title="Command Palette (Cmd/Ctrl+K)">
            <Command size={12} /> Palette
          </button>
          <button
            className="btn btn-xs btn-ghost"
            onClick={() => setShowSettings(true)}
            title="Active Profile & Workspaces"
          >
            <User size={12} /> {activeProfile?.name ?? 'Default'}
          </button>
          <button className="btn btn-xs btn-ghost" onClick={toggleTheme} title="Toggle Dark/Light Theme">
            {config?.theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
          </button>
          <button className="btn btn-xs btn-ghost" onClick={() => setShowSettings(true)} title="Settings">
            <Settings size={13} />
          </button>
        </div>
      </div>

      {/* Action Toolbar (GitKraken Style) */}
      {summary && activeRepo && (
        <div className="toolbar">
          <div className="toolbar-group">
            <button className="btn" onClick={() => setShowOpenRepo(true)} title="Open Repository">
              <FolderOpen size={14} /> Repos
            </button>
            <button
              className="btn"
              onClick={() => runAction(() => api.undo(activeRepo), 'Undid last HEAD move')}
              title="Undo last HEAD move (git reset HEAD@{1})"
            >
              <Undo2 size={14} /> Undo
            </button>
          </div>

          <div className="toolbar-group">
            <button className="btn" onClick={() => runAction(() => api.fetch(activeRepo), 'Fetched all remotes')}>
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> Fetch
            </button>
            <button className="btn" onClick={() => runAction(() => api.pull(activeRepo), 'Pulled changes')}>
              <ArrowDownToLine size={14} /> Pull {summary.status.behind > 0 ? `(${summary.status.behind})` : ''}
            </button>
            <button className="btn btn-primary" onClick={() => runAction(() => api.push(activeRepo), 'Pushed changes')}>
              <ArrowUpFromLine size={14} /> Push {summary.status.ahead > 0 ? `(${summary.status.ahead})` : ''}
            </button>
            <button
              className="btn"
              onClick={() => {
                const name = window.prompt('New branch name:');
                if (name?.trim()) runAction(() => api.createBranch(activeRepo, name.trim()), `Created & checked out ${name}`);
              }}
            >
              <GitBranch size={14} /> Branch
            </button>
            <button
              className="btn"
              onClick={() => {
                const msg = window.prompt('Stash message (optional):') ?? undefined;
                runAction(() => api.saveStash(activeRepo, msg), 'Saved stash');
              }}
            >
              <Archive size={14} /> Stash
            </button>
            <button
              className="btn"
              disabled={summary.stashes.length === 0}
              onClick={() => runAction(() => api.applyStash(activeRepo, 'stash@{0}', true), 'Popped latest stash')}
            >
              <ArchiveRestore size={14} /> Pop
            </button>
          </div>

          <div className="toolbar-group">
            <button className="btn" onClick={() => setShowHosting(true)}>
              <GitPullRequest size={14} /> PRs / Issues
            </button>
            <button
              className={`btn ${showTerminal ? 'btn-primary' : ''}`}
              onClick={() => setShowTerminal((v) => !v)}
              title="Integrated Terminal (Ctrl+`)"
            >
              <Terminal size={14} /> Terminal
            </button>
          </div>
        </div>
      )}

      {/* Merge / Rebase In-Progress Alert Banner */}
      {summary && activeRepo && (summary.status.isMerging || summary.status.isRebasing) && (
        <div className="banner-alert">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={15} />
            {summary.status.isMerging
              ? `Merge in progress (${summary.status.conflictCount} conflicts remaining). Resolve conflicts in the right panel, then commit.`
              : `Rebase in progress (${summary.status.conflictCount} conflicts remaining). Resolve conflicts, then continue rebase.`}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {summary.status.isRebasing && (
              <>
                <button
                  className="btn btn-xs btn-primary"
                  onClick={() => runAction(() => api.rebaseControl(activeRepo, 'continue'), 'Rebase continued')}
                >
                  Continue Rebase
                </button>
                <button
                  className="btn btn-xs"
                  onClick={() => runAction(() => api.rebaseControl(activeRepo, 'skip'), 'Skipped commit')}
                >
                  Skip
                </button>
                <button
                  className="btn btn-xs btn-danger"
                  onClick={() => runAction(() => api.rebaseControl(activeRepo, 'abort'), 'Rebase aborted')}
                >
                  Abort Rebase
                </button>
              </>
            )}
            {summary.status.isMerging && (
              <button
                className="btn btn-xs btn-danger"
                onClick={() => runAction(() => api.abortMerge(activeRepo), 'Merge aborted')}
              >
                Abort Merge
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main 3-Pane Workspace */}
      {summary && activeRepo ? (
        <div className="workspace-body">
          <LeftSidebar
            summary={summary}
            onCheckout={(ref) => runAction(() => api.checkout(activeRepo, ref), `Checked out ${ref}`)}
            onCreateBranch={() => {
              const name = window.prompt('New branch name:');
              if (name?.trim()) runAction(() => api.createBranch(activeRepo, name.trim()), `Created branch ${name}`);
            }}
            onDeleteBranch={(name) => {
              if (window.confirm(`Delete branch "${name}"?`)) {
                runAction(() => api.deleteBranch(activeRepo, name, false), `Deleted branch ${name}`);
              }
            }}
            onMergeBranch={(name) => runAction(() => api.merge(activeRepo, name), `Merged ${name}`)}
            onAddRemote={() => {
              const name = window.prompt('Remote name (e.g. upstream):');
              const url = name ? window.prompt('Remote URL:') : null;
              if (name?.trim() && url?.trim()) {
                runAction(() => api.addRemote(activeRepo, name.trim(), url.trim()), `Added remote ${name}`);
              }
            }}
            onCreateTag={() => {
              const name = window.prompt('New tag name (at HEAD):');
              if (name?.trim()) runAction(() => api.createTag(activeRepo, name.trim()), `Created tag ${name}`);
            }}
            onDeleteTag={(name) => runAction(() => api.deleteTag(activeRepo, name), `Deleted tag ${name}`)}
            onApplyStash={(ref, pop) => runAction(() => api.applyStash(activeRepo, ref, pop), `${pop ? 'Popped' : 'Applied'} ${ref}`)}
            onDropStash={(ref) => runAction(() => api.dropStash(activeRepo, ref), `Dropped ${ref}`)}
            onOpenWorktree={(p) => openRepoPath(p)}
            onAddWorktree={() => {
              const targetPath = window.prompt('New worktree directory path:');
              const branch = targetPath ? window.prompt('Branch name for worktree:') : null;
              if (targetPath?.trim() && branch?.trim()) {
                const createNew = window.confirm('Create this as a brand new branch? (Cancel to use existing branch)');
                runAction(() => api.addWorktree(activeRepo, targetPath.trim(), branch.trim(), createNew), 'Worktree added');
              }
            }}
            onRemoveWorktree={(p) => {
              if (window.confirm(`Remove worktree at ${p}?`)) {
                runAction(() => api.removeWorktree(activeRepo, p, false), 'Worktree removed');
              }
            }}
            onUpdateSubmodules={() => runAction(() => api.updateSubmodules(activeRepo), 'Submodules updated')}
            onSyncSubmodules={() => runAction(() => api.syncSubmodules(activeRepo), 'Submodules synced')}
            onOpenGitFlow={() => setShowGitFlow(true)}
            onOpenHosting={() => setShowHosting(true)}
          />

          <main className="center-pane">
            {activeConflict ? (
              <MergeConflictEditor
                conflict={activeConflict}
                onClose={() => setActiveConflict(null)}
                onSaveResolved={async (content) => {
                  await runAction(
                    () => api.resolveConflictFile(activeRepo, activeConflict.path, content, true),
                    `Resolved & staged ${activeConflict.path}`
                  );
                  setActiveConflict(null);
                }}
              />
            ) : activeDiff ? (
              <DiffViewer
                diff={activeDiff.diff}
                mode={activeDiff.mode}
                onClose={() => setActiveDiff(null)}
                onPatchHunk={handlePatchHunk}
              />
            ) : (
              <CommitGraph
                commits={summary.graph.commits}
                maxLanes={summary.graph.maxLanes}
                status={summary.status}
                selectedCommitHash={selectedCommitHash}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onSelectCommit={handleSelectCommit}
                onAction={handleGraphContextAction}
              />
            )}
          </main>

          <RightPanel
            mode={selectedCommitHash === 'WIP' ? 'WIP' : 'COMMIT'}
            status={summary.status}
            commitDetails={commitDetails}
            activeDiffPath={activeDiff?.diff.path ?? activeConflict?.path ?? null}
            onSelectWorkingFile={handleSelectWorkingFile}
            onSelectConflictFile={handleSelectConflictFile}
            onSelectCommitFile={(f) => {
              setActiveConflict(null);
              setActiveDiff({ diff: f, mode: 'commit' });
            }}
            onStage={(paths) => runAction(() => api.stage(activeRepo, paths))}
            onUnstage={(paths) => runAction(() => api.unstage(activeRepo, paths))}
            onDiscard={(file) => {
              if (window.confirm(`Discard all changes in ${file.path}?`)) {
                runAction(() => api.discard(activeRepo, file.path, file.untracked), `Discarded ${file.path}`);
              }
            }}
            onCommit={async (message, amend) => {
              await runAction(() => api.commit(activeRepo, message, amend), amend ? 'Commit amended' : 'Commit created');
              setActiveDiff(null);
            }}
            onGenerateAiCommit={async () => {
              try {
                const res = await api.generateAiCommit(activeRepo);
                notify(`Generated commit message (${res.provider})`);
                return res.message;
              } catch (e: unknown) {
                notify(e instanceof Error ? e.message : String(e), true);
                return '';
              }
            }}
          />
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <GitBranch size={44} color="var(--accent)" />
          <h2 style={{ margin: 0 }}>Welcome to GitView</h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            Lightweight, cross-platform, 100% open-source Git client.
          </p>
          <button className="btn btn-primary" onClick={() => setShowOpenRepo(true)}>
            <FolderOpen size={15} /> Open, Clone, or Init Repository
          </button>
        </div>
      )}

      {/* Bottom Integrated Terminal */}
      {showTerminal && activeRepo && (
        <TerminalDrawer
          repoPath={activeRepo}
          onRefreshRepo={() => refreshSummary()}
          onClose={() => setShowTerminal(false)}
        />
      )}

      {/* Modals */}
      {showOpenRepo && config && (
        <OpenRepoModal
          config={config}
          onOpenLocal={openRepoPath}
          onInitRepo={async (p) => {
            const res = await api.initRepo(p);
            await openRepoPath(res.path);
          }}
          onCloneRepo={async (url, dir) => {
            const res = await api.cloneRepo(url, dir);
            await openRepoPath(res.path);
          }}
          onOpenWorkspace={openWorkspace}
          onClose={() => setShowOpenRepo(false)}
        />
      )}

      {showSettings && config && (
        <SettingsModal
          config={config}
          activeRepoPath={activeRepo}
          onSaveConfig={async (nextCfg) => {
            const saved = await api.saveConfig(nextCfg);
            setConfig(saved);
            notify('Settings saved');
          }}
          onApplyProfileToRepo={async (profile: UserProfile) => {
            if (!activeRepo) return;
            await runAction(() => api.applyProfile(activeRepo, profile), `Applied profile "${profile.name}" to repo`);
          }}
          onOpenWorkspace={openWorkspace}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showHosting && summary && activeRepo && (
        <HostingModal
          repoPath={activeRepo}
          currentBranch={summary.status.branch}
          localBranches={summary.branches.local}
          onClose={() => setShowHosting(false)}
          onNotify={notify}
        />
      )}

      {showGitFlow && summary && activeRepo && (
        <GitFlowModal
          config={summary.gitFlow}
          onInit={async (cfg) => {
            await runAction(() => api.initGitFlow(activeRepo, cfg), 'Git Flow initialized');
          }}
          onRunAction={async (kind, action, name) => {
            await runAction(() => api.gitFlowAction(activeRepo, kind, action, name), `Git Flow ${kind} ${action} complete`);
          }}
          onClose={() => setShowGitFlow(false)}
        />
      )}

      {rebaseModal && activeRepo && (
        <InteractiveRebaseModal
          baseHash={rebaseModal.baseHash}
          initialCommits={rebaseModal.commits}
          onRun={async (plan) => {
            await runAction(
              () => api.runInteractiveRebase(activeRepo, rebaseModal.baseHash, plan),
              'Interactive rebase completed'
            );
          }}
          onClose={() => setRebaseModal(null)}
        />
      )}

      {showPalette && <CommandPalette commands={paletteCommands} onClose={() => setShowPalette(false)} />}

      {/* Toast Notification */}
      {toast && (
        <div className={`toast ${toast.isError ? 'error' : 'success'}`}>
          <span>{toast.text}</span>
          <button className="btn btn-xs btn-ghost" onClick={() => setToast(null)}>
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  );
};
