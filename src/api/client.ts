import type {
  AppConfig,
  CommitDetails,
  ConflictFileData,
  DetectedHosting,
  FileDiff,
  GitFlowConfig,
  IssueItem,
  PullRequestItem,
  RebaseActionType,
  RebaseCommitItem,
  RepoSummary,
  UserProfile,
} from '../types/git';

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

function q(params: Record<string, string | number | boolean | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  return sp.toString();
}

export const api = {
  health: () =>
    apiFetch<{ ok: boolean; platform: string; initialRepo: string | null; config: AppConfig }>('/api/health'),

  getConfig: () => apiFetch<AppConfig>('/api/config'),
  saveConfig: (config: AppConfig) => apiFetch<AppConfig>('/api/config', { method: 'PUT', body: JSON.stringify(config) }),
  applyProfile: (repo: string, profile: UserProfile) =>
    apiFetch<{ ok: boolean }>('/api/profile/apply', { method: 'POST', body: JSON.stringify({ repo, profile }) }),

  openRepo: (path: string) =>
    apiFetch<{ path: string; name: string }>('/api/repo/open', { method: 'POST', body: JSON.stringify({ path }) }),
  initRepo: (path: string) =>
    apiFetch<{ path: string; name: string }>('/api/repo/init', { method: 'POST', body: JSON.stringify({ path }) }),
  cloneRepo: (url: string, targetDir: string) =>
    apiFetch<{ path: string; name: string }>('/api/repo/clone', {
      method: 'POST',
      body: JSON.stringify({ url, targetDir }),
    }),

  getSummary: (repo: string, opts?: { limit?: number; search?: string; branch?: string }) =>
    apiFetch<RepoSummary>(`/api/repo/summary?${q({ repo, ...opts })}`),

  getFileDiff: (repo: string, path: string, staged: boolean, untracked: boolean) =>
    apiFetch<FileDiff>(`/api/diff/file?${q({ repo, path, staged, untracked })}`),

  getCommit: (repo: string, hash: string) =>
    apiFetch<CommitDetails>(`/api/commit?${q({ repo, hash })}`),

  stage: (repo: string, paths: string[]) =>
    apiFetch<{ ok: boolean }>('/api/stage', { method: 'POST', body: JSON.stringify({ repo, paths }) }),
  unstage: (repo: string, paths: string[]) =>
    apiFetch<{ ok: boolean }>('/api/unstage', { method: 'POST', body: JSON.stringify({ repo, paths }) }),
  discard: (repo: string, path: string, untracked?: boolean) =>
    apiFetch<{ ok: boolean }>('/api/discard', { method: 'POST', body: JSON.stringify({ repo, path, untracked }) }),
  applyPatch: (repo: string, patch: string, opts: { cached?: boolean; reverse?: boolean }) =>
    apiFetch<{ ok: boolean }>('/api/patch', { method: 'POST', body: JSON.stringify({ repo, patch, ...opts }) }),

  commit: (repo: string, message: string, amend = false) =>
    apiFetch<{ ok: boolean; output: string }>('/api/commit', {
      method: 'POST',
      body: JSON.stringify({ repo, message, amend }),
    }),

  checkout: (repo: string, ref: string, createBranch?: string) =>
    apiFetch<{ ok: boolean }>('/api/checkout', { method: 'POST', body: JSON.stringify({ repo, ref, createBranch }) }),
  createBranch: (repo: string, name: string, startPoint = 'HEAD', checkout = true) =>
    apiFetch<{ ok: boolean }>('/api/branch/create', {
      method: 'POST',
      body: JSON.stringify({ repo, name, startPoint, checkout }),
    }),
  deleteBranch: (repo: string, name: string, force = false) =>
    apiFetch<{ ok: boolean }>('/api/branch/delete', { method: 'POST', body: JSON.stringify({ repo, name, force }) }),
  renameBranch: (repo: string, oldName: string, newName: string) =>
    apiFetch<{ ok: boolean }>('/api/branch/rename', { method: 'POST', body: JSON.stringify({ repo, oldName, newName }) }),

  merge: (repo: string, branch: string, opts?: { noFf?: boolean; squash?: boolean }) =>
    apiFetch<{ ok: boolean }>('/api/merge', { method: 'POST', body: JSON.stringify({ repo, branch, ...opts }) }),
  abortMerge: (repo: string) =>
    apiFetch<{ ok: boolean }>('/api/merge/abort', { method: 'POST', body: JSON.stringify({ repo }) }),
  rebase: (repo: string, target: string) =>
    apiFetch<{ ok: boolean }>('/api/rebase', { method: 'POST', body: JSON.stringify({ repo, target }) }),
  cherryPick: (repo: string, hash: string) =>
    apiFetch<{ ok: boolean }>('/api/cherry-pick', { method: 'POST', body: JSON.stringify({ repo, hash }) }),
  revert: (repo: string, hash: string) =>
    apiFetch<{ ok: boolean }>('/api/revert', { method: 'POST', body: JSON.stringify({ repo, hash }) }),
  reset: (repo: string, hash: string, mode: 'soft' | 'mixed' | 'hard') =>
    apiFetch<{ ok: boolean }>('/api/reset', { method: 'POST', body: JSON.stringify({ repo, hash, mode }) }),

  fetch: (repo: string) => apiFetch<{ ok: boolean; output: string }>('/api/fetch', { method: 'POST', body: JSON.stringify({ repo }) }),
  pull: (repo: string, rebase = false) =>
    apiFetch<{ ok: boolean; output: string }>('/api/pull', { method: 'POST', body: JSON.stringify({ repo, rebase }) }),
  push: (repo: string, opts?: { forceWithLease?: boolean; setUpstream?: boolean; remote?: string; branch?: string }) =>
    apiFetch<{ ok: boolean; output: string }>('/api/push', { method: 'POST', body: JSON.stringify({ repo, ...opts }) }),

  addRemote: (repo: string, name: string, url: string) =>
    apiFetch<{ ok: boolean }>('/api/remote/add', { method: 'POST', body: JSON.stringify({ repo, name, url }) }),
  removeRemote: (repo: string, name: string) =>
    apiFetch<{ ok: boolean }>('/api/remote/remove', { method: 'POST', body: JSON.stringify({ repo, name }) }),

  saveStash: (repo: string, message?: string) =>
    apiFetch<{ ok: boolean }>('/api/stash/save', { method: 'POST', body: JSON.stringify({ repo, message }) }),
  applyStash: (repo: string, ref: string, pop = false) =>
    apiFetch<{ ok: boolean }>('/api/stash/apply', { method: 'POST', body: JSON.stringify({ repo, ref, pop }) }),
  dropStash: (repo: string, ref: string) =>
    apiFetch<{ ok: boolean }>('/api/stash/drop', { method: 'POST', body: JSON.stringify({ repo, ref }) }),

  createTag: (repo: string, name: string, target = 'HEAD', message?: string) =>
    apiFetch<{ ok: boolean }>('/api/tag/create', { method: 'POST', body: JSON.stringify({ repo, name, target, message }) }),
  deleteTag: (repo: string, name: string) =>
    apiFetch<{ ok: boolean }>('/api/tag/delete', { method: 'POST', body: JSON.stringify({ repo, name }) }),

  undo: (repo: string) => apiFetch<{ ok: boolean }>('/api/undo', { method: 'POST', body: JSON.stringify({ repo }) }),

  // Pro: Conflicts
  getConflictFile: (repo: string, path: string) =>
    apiFetch<ConflictFileData>(`/api/conflict/file?${q({ repo, path })}`),
  resolveConflictFile: (repo: string, path: string, content: string, stage = true) =>
    apiFetch<{ ok: boolean }>('/api/conflict/resolve', {
      method: 'POST',
      body: JSON.stringify({ repo, path, content, stage }),
    }),

  // Pro: Interactive Rebase
  getRebaseCommits: (repo: string, base: string) =>
    apiFetch<{ commits: RebaseCommitItem[] }>(`/api/rebase/commits?${q({ repo, base })}`),
  runInteractiveRebase: (
    repo: string,
    base: string,
    plan: Array<{ hash: string; action: RebaseActionType; message?: string }>
  ) =>
    apiFetch<{ ok: boolean; output: string }>('/api/rebase/interactive', {
      method: 'POST',
      body: JSON.stringify({ repo, base, plan }),
    }),
  rebaseControl: (repo: string, action: 'continue' | 'abort' | 'skip') =>
    apiFetch<{ ok: boolean }>('/api/rebase/control', { method: 'POST', body: JSON.stringify({ repo, action }) }),

  // Pro: Worktrees
  addWorktree: (repo: string, targetPath: string, branch: string, createBranch: boolean) =>
    apiFetch<{ ok: boolean }>('/api/worktree/add', {
      method: 'POST',
      body: JSON.stringify({ repo, targetPath, branch, createBranch }),
    }),
  removeWorktree: (repo: string, targetPath: string, force = false) =>
    apiFetch<{ ok: boolean }>('/api/worktree/remove', {
      method: 'POST',
      body: JSON.stringify({ repo, targetPath, force }),
    }),

  // Pro: Git Flow
  initGitFlow: (repo: string, cfg: Partial<GitFlowConfig>) =>
    apiFetch<GitFlowConfig>('/api/gitflow/init', { method: 'POST', body: JSON.stringify({ repo, ...cfg }) }),
  gitFlowAction: (repo: string, kind: 'feature' | 'release' | 'hotfix', action: 'start' | 'finish', name: string) =>
    apiFetch<{ message: string }>('/api/gitflow/action', {
      method: 'POST',
      body: JSON.stringify({ repo, kind, action, name }),
    }),

  // Pro: Submodules
  updateSubmodules: (repo: string) =>
    apiFetch<{ ok: boolean; output: string }>('/api/submodules/update', { method: 'POST', body: JSON.stringify({ repo }) }),
  syncSubmodules: (repo: string) =>
    apiFetch<{ ok: boolean; output: string }>('/api/submodules/sync', { method: 'POST', body: JSON.stringify({ repo }) }),

  // Hosting
  listPRs: (repo: string) =>
    apiFetch<{ hosting: DetectedHosting; pullRequests: PullRequestItem[] }>(`/api/hosting/prs?${q({ repo })}`),
  createPR: (repo: string, payload: { title: string; body: string; head: string; base: string; draft?: boolean }) =>
    apiFetch<{ ok: boolean; pr: unknown }>('/api/hosting/prs', {
      method: 'POST',
      body: JSON.stringify({ repo, ...payload }),
    }),
  listIssues: (repo: string) =>
    apiFetch<{ hosting: DetectedHosting; issues: IssueItem[] }>(`/api/hosting/issues?${q({ repo })}`),

  // AI
  generateAiCommit: (repo: string) =>
    apiFetch<{ message: string; provider: string }>('/api/ai/commit-message', {
      method: 'POST',
      body: JSON.stringify({ repo }),
    }),

  // Terminal
  execTerminal: (repo: string, command: string) =>
    apiFetch<{ stdout: string; stderr: string; exitCode: number; durationMs: number }>('/api/terminal/exec', {
      method: 'POST',
      body: JSON.stringify({ repo, command }),
    }),
};
