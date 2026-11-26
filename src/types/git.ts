export interface CommitRef {
  name: string;
  type: 'head' | 'local' | 'remote' | 'tag';
  isCurrent?: boolean;
}

export interface GraphEdge {
  fromLane: number;
  toLane: number;
  colorIndex: number;
  isMerge?: boolean;
}

export interface CommitNode {
  hash: string;
  shortHash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: string;
  relativeDate: string;
  subject: string;
  body: string;
  refs: CommitRef[];
  lane: number;
  colorIndex: number;
  activeLanes: Array<{ lane: number; colorIndex: number }>;
  edgesToParents: GraphEdge[];
}

export interface BranchInfo {
  name: string;
  fullName: string;
  commit: string;
  isCurrent: boolean;
  isRemote: boolean;
  remote?: string;
  upstream?: string;
  ahead: number;
  behind: number;
}

export interface TagInfo {
  name: string;
  commit: string;
  date: string;
  message: string;
}

export interface RemoteInfo {
  name: string;
  fetchUrl: string;
  pushUrl: string;
}

export interface StashInfo {
  index: number;
  ref: string;
  message: string;
  branch: string;
  date: string;
}

export interface FileStatusItem {
  path: string;
  origPath?: string;
  indexStatus: string;
  worktreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
  conflicted: boolean;
}

export interface RepoStatus {
  branch: string;
  headCommit: string;
  upstream?: string;
  ahead: number;
  behind: number;
  isMerging: boolean;
  isRebasing: boolean;
  isCherryPicking: boolean;
  files: FileStatusItem[];
  stagedCount: number;
  unstagedCount: number;
  conflictCount: number;
}

export interface DiffLine {
  type: 'context' | 'add' | 'del' | 'meta';
  content: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
  rawPatch: string;
}

export interface FileDiff {
  path: string;
  oldPath: string;
  isBinary: boolean;
  isNew: boolean;
  isDeleted: boolean;
  hunks: DiffHunk[];
  fileHeader: string;
  additions: number;
  deletions: number;
}

export interface CommitDetails {
  hash: string;
  shortHash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: string;
  committerName: string;
  committerEmail: string;
  commitDate: string;
  subject: string;
  body: string;
  files: FileDiff[];
}

export interface WorktreeInfo {
  path: string;
  head: string;
  branch: string;
  bare: boolean;
  detached: boolean;
  isMain: boolean;
}

export interface SubmoduleInfo {
  status: 'clean' | 'uninitialized' | 'modified' | 'conflict';
  commit: string;
  path: string;
  describe: string;
}

export interface GitFlowConfig {
  initialized: boolean;
  mainBranch: string;
  developBranch: string;
  featurePrefix: string;
  releasePrefix: string;
  hotfixPrefix: string;
}

export interface DetectedHosting {
  provider: 'github' | 'gitlab' | 'unknown';
  owner: string;
  repo: string;
  remoteUrl: string;
  host: string;
}

export interface PullRequestItem {
  number: number;
  title: string;
  state: string;
  author: string;
  sourceBranch: string;
  targetBranch: string;
  url: string;
  createdAt: string;
  draft?: boolean;
}

export interface IssueItem {
  number: number;
  title: string;
  state: string;
  author: string;
  labels: string[];
  url: string;
  createdAt: string;
}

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

export interface RepoSummary {
  repoPath: string;
  repoName: string;
  graph: { commits: CommitNode[]; maxLanes: number };
  status: RepoStatus;
  branches: { local: BranchInfo[]; remote: BranchInfo[] };
  tags: TagInfo[];
  remotes: RemoteInfo[];
  stashes: StashInfo[];
  worktrees: WorktreeInfo[];
  submodules: SubmoduleInfo[];
  gitFlow: GitFlowConfig;
  hosting: DetectedHosting;
}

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

export interface RebaseCommitItem {
  hash: string;
  shortHash: string;
  subject: string;
  authorName: string;
  relativeDate: string;
}

export type RebaseActionType = 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';
