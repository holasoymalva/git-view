import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runGit } from './runner.js';

export interface ConflictBlock {
  id: number;
  startLine: number;
  endLine: number;
  currentLabel: string;
  incomingLabel: string;
  currentContent: string;
  baseContent?: string;
  incomingContent: string;
}

export interface ConflictFileData {
  path: string;
  raw: string;
  base: string;
  ours: string;
  theirs: string;
  blocks: ConflictBlock[];
}

export async function getConflictFile(cwd: string, filePath: string): Promise<ConflictFileData> {
  const abs = path.join(cwd, filePath);
  const raw = await fs.readFile(abs, 'utf8').catch(() => '');

  const readStage = async (stage: 1 | 2 | 3): Promise<string> => {
    try {
      const { stdout } = await runGit(['show', `:${stage}:${filePath}`], { cwd });
      return stdout;
    } catch {
      return '';
    }
  };

  const [base, ours, theirs] = await Promise.all([readStage(1), readStage(2), readStage(3)]);

  // Parse conflict markers in raw working tree file
  const lines = raw.split('\n');
  const blocks: ConflictBlock[] = [];
  let i = 0;
  let blockId = 0;

  while (i < lines.length) {
    if (lines[i].startsWith('<<<<<<<')) {
      const startLine = i;
      const currentLabel = lines[i].slice(7).trim() || 'HEAD';
      const currentLines: string[] = [];
      const baseLines: string[] = [];
      const incomingLines: string[] = [];
      let state: 'current' | 'base' | 'incoming' = 'current';
      let hasBase = false;
      i++;

      while (i < lines.length && !lines[i].startsWith('>>>>>>>')) {
        if (lines[i].startsWith('|||||||')) {
          state = 'base';
          hasBase = true;
        } else if (lines[i].startsWith('=======')) {
          state = 'incoming';
        } else if (state === 'current') {
          currentLines.push(lines[i]);
        } else if (state === 'base') {
          baseLines.push(lines[i]);
        } else {
          incomingLines.push(lines[i]);
        }
        i++;
      }

      const incomingLabel = lines[i]?.startsWith('>>>>>>>') ? lines[i].slice(7).trim() || 'Incoming' : 'Incoming';
      blocks.push({
        id: blockId++,
        startLine,
        endLine: i,
        currentLabel,
        incomingLabel,
        currentContent: currentLines.join('\n'),
        baseContent: hasBase ? baseLines.join('\n') : undefined,
        incomingContent: incomingLines.join('\n'),
      });
    }
    i++;
  }

  return { path: filePath, raw, base, ours, theirs, blocks };
}

export async function resolveConflictFile(cwd: string, filePath: string, content: string, stage = true) {
  const abs = path.join(cwd, filePath);
  await fs.writeFile(abs, content, 'utf8');
  if (stage) {
    await runGit(['add', '--', filePath], { cwd });
  }
}

// --- Visual Interactive Rebase ---

export interface RebaseCommitItem {
  hash: string;
  shortHash: string;
  subject: string;
  authorName: string;
  relativeDate: string;
}

export type RebaseActionType = 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';

export interface RebasePlanEntry {
  hash: string;
  action: RebaseActionType;
  message?: string;
}

export async function getRebaseCommits(cwd: string, baseHash: string): Promise<RebaseCommitItem[]> {
  const sep = '\x1f';
  const { stdout } = await runGit(
    ['log', '--reverse', `--format=%H${sep}%h${sep}%s${sep}%an${sep}%cr`, `${baseHash}..HEAD`],
    { cwd }
  );
  return stdout
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const [hash, shortHash, subject, authorName, relativeDate] = line.split(sep);
      return { hash, shortHash, subject, authorName, relativeDate };
    });
}

export async function runInteractiveRebase(cwd: string, baseHash: string, plan: RebasePlanEntry[]) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'git-view-rebase-'));
  const todoFile = path.join(tmpDir, 'todo.txt');
  const msgQueueFile = path.join(tmpDir, 'messages.json');
  const seqScript = path.join(tmpDir, 'seq-editor.mjs');
  const msgScript = path.join(tmpDir, 'msg-editor.mjs');

  try {
    const todoLines = plan
      .filter((p) => p.action !== 'drop')
      .map((p) => `${p.action} ${p.hash}`);

    const todoContent = todoLines.length > 0 ? todoLines.join('\n') + '\n' : 'noop\n';
    await fs.writeFile(todoFile, todoContent, 'utf8');

    const messages = plan
      .filter((p) => (p.action === 'reword' || p.action === 'squash') && p.message !== undefined)
      .map((p) => p.message!);
    await fs.writeFile(msgQueueFile, JSON.stringify(messages), 'utf8');

    await fs.writeFile(
      seqScript,
      `import fs from 'node:fs';\nfs.copyFileSync(${JSON.stringify(todoFile)}, process.argv[2]);\n`,
      'utf8'
    );
    await fs.writeFile(
      msgScript,
      `import fs from 'node:fs';
const qPath = ${JSON.stringify(msgQueueFile)};
const q = JSON.parse(fs.readFileSync(qPath, 'utf8'));
if (q.length > 0) {
  const next = q.shift();
  fs.writeFileSync(qPath, JSON.stringify(q), 'utf8');
  fs.writeFileSync(process.argv[2], next + '\\n', 'utf8');
}
`,
      'utf8'
    );

    const nodeCmd = JSON.stringify(process.execPath);
    return await runGit(['rebase', '-i', baseHash], {
      cwd,
      env: {
        GIT_SEQUENCE_EDITOR: `${nodeCmd} ${JSON.stringify(seqScript)}`,
        GIT_EDITOR: `${nodeCmd} ${JSON.stringify(msgScript)}`,
      },
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function rebaseControl(cwd: string, action: 'continue' | 'abort' | 'skip') {
  return runGit(['rebase', `--${action}`], {
    cwd,
    env: { GIT_EDITOR: 'true' },
  });
}

// --- Git Worktrees ---

export interface WorktreeInfo {
  path: string;
  head: string;
  branch: string;
  bare: boolean;
  detached: boolean;
  isMain: boolean;
}

export async function listWorktrees(cwd: string): Promise<WorktreeInfo[]> {
  const { stdout } = await runGit(['worktree', 'list', '--porcelain'], { cwd });
  const entries: WorktreeInfo[] = [];
  const blocks = stdout.trim().split(/\n\n+/);

  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    if (!block.trim()) continue;
    let wtPath = '';
    let head = '';
    let branch = '';
    let bare = false;
    let detached = false;

    for (const line of block.split('\n')) {
      if (line.startsWith('worktree ')) wtPath = line.slice(9).trim();
      else if (line.startsWith('HEAD ')) head = line.slice(5).trim();
      else if (line.startsWith('branch ')) branch = line.slice(7).trim().replace(/^refs\/heads\//, '');
      else if (line === 'bare') bare = true;
      else if (line === 'detached') detached = true;
    }

    if (wtPath) {
      entries.push({ path: wtPath, head, branch, bare, detached, isMain: idx === 0 });
    }
  }
  return entries;
}

export async function addWorktree(cwd: string, targetPath: string, branch: string, createBranch = false) {
  const args = ['worktree', 'add'];
  if (createBranch) {
    args.push('-b', branch, targetPath);
  } else {
    args.push(targetPath, branch);
  }
  return runGit(args, { cwd });
}

export async function removeWorktree(cwd: string, targetPath: string, force = false) {
  const args = ['worktree', 'remove'];
  if (force) args.push('--force');
  args.push(targetPath);
  return runGit(args, { cwd });
}

// --- Git Flow (pure Git implementation, zero external dependency) ---

export interface GitFlowConfig {
  initialized: boolean;
  mainBranch: string;
  developBranch: string;
  featurePrefix: string;
  releasePrefix: string;
  hotfixPrefix: string;
}

async function getGitConfigValue(cwd: string, key: string): Promise<string | null> {
  try {
    const { stdout } = await runGit(['config', '--local', '--get', key], { cwd });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function getGitFlowConfig(cwd: string): Promise<GitFlowConfig> {
  const [mainBranch, developBranch, featurePrefix, releasePrefix, hotfixPrefix] = await Promise.all([
    getGitConfigValue(cwd, 'gitflow.branch.master'),
    getGitConfigValue(cwd, 'gitflow.branch.develop'),
    getGitConfigValue(cwd, 'gitflow.prefix.feature'),
    getGitConfigValue(cwd, 'gitflow.prefix.release'),
    getGitConfigValue(cwd, 'gitflow.prefix.hotfix'),
  ]);

  return {
    initialized: Boolean(mainBranch && developBranch),
    mainBranch: mainBranch ?? 'main',
    developBranch: developBranch ?? 'develop',
    featurePrefix: featurePrefix ?? 'feature/',
    releasePrefix: releasePrefix ?? 'release/',
    hotfixPrefix: hotfixPrefix ?? 'hotfix/',
  };
}

export async function initGitFlow(cwd: string, config: Partial<GitFlowConfig>) {
  const mainBranch = config.mainBranch || 'main';
  const developBranch = config.developBranch || 'develop';
  const featurePrefix = config.featurePrefix || 'feature/';
  const releasePrefix = config.releasePrefix || 'release/';
  const hotfixPrefix = config.hotfixPrefix || 'hotfix/';

  await runGit(['config', '--local', 'gitflow.branch.master', mainBranch], { cwd });
  await runGit(['config', '--local', 'gitflow.branch.develop', developBranch], { cwd });
  await runGit(['config', '--local', 'gitflow.prefix.feature', featurePrefix], { cwd });
  await runGit(['config', '--local', 'gitflow.prefix.release', releasePrefix], { cwd });
  await runGit(['config', '--local', 'gitflow.prefix.hotfix', hotfixPrefix], { cwd });

  // Create develop branch if it doesn't exist yet
  try {
    await runGit(['show-ref', '--verify', `refs/heads/${developBranch}`], { cwd });
  } catch {
    await runGit(['branch', developBranch], { cwd });
  }

  return getGitFlowConfig(cwd);
}

export async function runGitFlowAction(
  cwd: string,
  kind: 'feature' | 'release' | 'hotfix',
  action: 'start' | 'finish',
  name: string
) {
  const cfg = await getGitFlowConfig(cwd);
  const prefix =
    kind === 'feature' ? cfg.featurePrefix : kind === 'release' ? cfg.releasePrefix : cfg.hotfixPrefix;
  const fullBranch = name.startsWith(prefix) ? name : `${prefix}${name}`;

  if (action === 'start') {
    const base = kind === 'hotfix' ? cfg.mainBranch : cfg.developBranch;
    await runGit(['checkout', '-b', fullBranch, base], { cwd });
    return { message: `Started ${kind} branch ${fullBranch} from ${base}` };
  }

  // Finish action
  if (kind === 'feature') {
    await runGit(['checkout', cfg.developBranch], { cwd });
    await runGit(['merge', '--no-ff', fullBranch, '-m', `Merge branch '${fullBranch}' into ${cfg.developBranch}`], { cwd });
    await runGit(['branch', '-d', fullBranch], { cwd });
    return { message: `Finished feature ${fullBranch} into ${cfg.developBranch}` };
  }

  // Release or Hotfix merges into both main and develop and tags
  await runGit(['checkout', cfg.mainBranch], { cwd });
  await runGit(['merge', '--no-ff', fullBranch, '-m', `Merge ${kind} '${fullBranch}' into ${cfg.mainBranch}`], { cwd });
  const tagName = name.startsWith(prefix) ? name.slice(prefix.length) : name;
  await runGit(['tag', '-a', tagName, '-m', `${kind} ${tagName}`], { cwd }).catch(() => {});
  await runGit(['checkout', cfg.developBranch], { cwd });
  await runGit(['merge', '--no-ff', fullBranch, '-m', `Merge ${kind} '${fullBranch}' into ${cfg.developBranch}`], { cwd });
  await runGit(['branch', '-d', fullBranch], { cwd });
  return { message: `Finished ${kind} ${fullBranch} (merged into ${cfg.mainBranch} & ${cfg.developBranch})` };
}

// --- Submodules ---

export interface SubmoduleInfo {
  status: 'clean' | 'uninitialized' | 'modified' | 'conflict';
  commit: string;
  path: string;
  describe: string;
}

export async function listSubmodules(cwd: string): Promise<SubmoduleInfo[]> {
  try {
    const { stdout } = await runGit(['submodule', 'status'], { cwd });
    return stdout
      .split('\n')
      .filter((l) => l.trim())
      .map((line) => {
        const prefix = line[0];
        const rest = line.slice(1).trim().split(/\s+/);
        const status: SubmoduleInfo['status'] =
          prefix === '-'
            ? 'uninitialized'
            : prefix === '+'
              ? 'modified'
              : prefix === 'U'
                ? 'conflict'
                : 'clean';
        return {
          status,
          commit: rest[0] || '',
          path: rest[1] || '',
          describe: rest.slice(2).join(' ').replace(/^\(|\)$/g, ''),
        };
      });
  } catch {
    return [];
  }
}

export async function updateSubmodules(cwd: string) {
  return runGit(['submodule', 'update', '--init', '--recursive'], { cwd });
}

export async function syncSubmodules(cwd: string) {
  return runGit(['submodule', 'sync', '--recursive'], { cwd });
}

// --- Profiles & Workspaces Store (~/.git-view/config.json) ---

export interface UserProfile {
  id: string;
  name: string;
  gitName: string;
  gitEmail: string;
  signingKey?: string;
  githubToken?: string;
  gitlabToken?: string;
  gitlabUrl?: string;
}

export interface WorkspaceEntry {
  id: string;
  name: string;
  description?: string;
  repos: string[];
}

export interface AiSettings {
  provider: 'ollama' | 'openai' | 'gemini' | 'anthropic';
  apiKey?: string;
  model: string;
  baseUrl?: string;
}

export interface AppConfig {
  activeProfileId: string;
  profiles: UserProfile[];
  workspaces: WorkspaceEntry[];
  recentRepos: string[];
  ai: AiSettings;
  theme: 'dark' | 'light';
}

const CONFIG_DIR = path.join(os.homedir(), '.git-view');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

const DEFAULT_CONFIG: AppConfig = {
  activeProfileId: 'default',
  profiles: [
    {
      id: 'default',
      name: 'Default Profile',
      gitName: '',
      gitEmail: '',
      gitlabUrl: 'https://gitlab.com',
    },
  ],
  workspaces: [],
  recentRepos: [],
  ai: {
    provider: 'ollama',
    model: 'llama3.2',
    baseUrl: 'http://127.0.0.1:11434',
  },
  theme: 'dark',
};

export async function loadAppConfig(): Promise<AppConfig> {
  try {
    const text = await fs.readFile(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(text) as Partial<AppConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      ai: { ...DEFAULT_CONFIG.ai, ...(parsed.ai ?? {}) },
      profiles: parsed.profiles && parsed.profiles.length > 0 ? parsed.profiles : DEFAULT_CONFIG.profiles,
      workspaces: parsed.workspaces ?? [],
      recentRepos: parsed.recentRepos ?? [],
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export async function saveAppConfig(config: AppConfig): Promise<AppConfig> {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  return config;
}

export async function addRecentRepo(repoPath: string): Promise<void> {
  const cfg = await loadAppConfig();
  const normalized = path.normalize(repoPath);
  cfg.recentRepos = [normalized, ...cfg.recentRepos.filter((r) => r !== normalized)].slice(0, 15);
  await saveAppConfig(cfg);
}

export async function applyProfileToRepo(cwd: string, profile: UserProfile): Promise<void> {
  if (profile.gitName.trim()) {
    await runGit(['config', '--local', 'user.name', profile.gitName.trim()], { cwd });
  }
  if (profile.gitEmail.trim()) {
    await runGit(['config', '--local', 'user.email', profile.gitEmail.trim()], { cwd });
  }
  if (profile.signingKey?.trim()) {
    await runGit(['config', '--local', 'user.signingkey', profile.signingKey.trim()], { cwd });
  }
}
