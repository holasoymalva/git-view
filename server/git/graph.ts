import { runGit } from './runner.js';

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

function parseDecorations(raw: string): CommitRef[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const inner = trimmed.startsWith('(') && trimmed.endsWith(')') ? trimmed.slice(1, -1) : trimmed;
  if (!inner.trim()) return [];

  const refs: CommitRef[] = [];
  for (const part of inner.split(',')) {
    const item = part.trim();
    if (!item) continue;
    if (item.startsWith('HEAD -> ')) {
      const branch = item.slice('HEAD -> '.length).trim();
      refs.push({ name: branch, type: 'local', isCurrent: true });
    } else if (item === 'HEAD') {
      refs.push({ name: 'HEAD', type: 'head', isCurrent: true });
    } else if (item.startsWith('tag: ')) {
      refs.push({ name: item.slice('tag: '.length).trim(), type: 'tag' });
    } else if (item.includes('/')) {
      if (item.endsWith('/HEAD')) continue;
      refs.push({ name: item, type: 'remote' });
    } else {
      refs.push({ name: item, type: 'local' });
    }
  }
  return refs;
}

export async function getCommitGraph(
  cwd: string,
  options: { limit?: number; search?: string; branch?: string } = {}
): Promise<{ commits: CommitNode[]; maxLanes: number }> {
  const limit = Math.min(Math.max(options.limit ?? 300, 10), 2000);
  const FIELD_SEP = '\x1f';
  const REC_SEP = '\x1e';

  const args = [
    'log',
    options.branch ? options.branch : '--all',
    '--topo-order',
    `-n`,
    String(limit),
    `--format=${['%H', '%h', '%P', '%an', '%ae', '%aI', '%ar', '%s', '%b', '%D'].join(FIELD_SEP)}${REC_SEP}`,
  ];

  if (options.search && options.search.trim()) {
    args.push('--regexp-ignore-case', `--grep=${options.search.trim()}`);
  }

  let stdout = '';
  try {
    const res = await runGit(args, { cwd });
    stdout = res.stdout;
  } catch {
    // Empty repository with no commits yet
    return { commits: [], maxLanes: 1 };
  }

  const rawRecords = stdout.split(REC_SEP).filter((r) => r.trim().length > 0);

  // Lane allocation algorithm (GitKraken-style deterministic branch tracks)
  interface LaneSlot {
    expectedHash: string;
    colorIndex: number;
  }

  const lanes: Array<LaneSlot | null> = [];
  let nextColor = 0;
  let maxLanes = 1;

  const findFreeLane = (): number => {
    const idx = lanes.findIndex((l) => l === null);
    if (idx !== -1) return idx;
    lanes.push(null);
    return lanes.length - 1;
  };

  const commits: CommitNode[] = [];

  for (const record of rawRecords) {
    const clean = record.replace(/^\r?\n/, '');
    const parts = clean.split(FIELD_SEP);
    if (parts.length < 10) continue;

    const [hash, shortHash, parentsRaw, authorName, authorEmail, authorDate, relativeDate, subject, body, decoRaw] = parts;
    const parents = parentsRaw.trim() ? parentsRaw.trim().split(' ') : [];

    // Find lane expecting this commit
    let laneIdx = lanes.findIndex((l) => l !== null && l.expectedHash === hash);
    let colorIndex: number;

    if (laneIdx === -1) {
      laneIdx = findFreeLane();
      colorIndex = nextColor++ % 8;
      lanes[laneIdx] = { expectedHash: hash, colorIndex };
    } else {
      colorIndex = lanes[laneIdx]!.colorIndex;
    }

    // Snapshot of currently active lanes passing through this row
    const activeLanes: Array<{ lane: number; colorIndex: number }> = [];
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i] !== null) {
        activeLanes.push({ lane: i, colorIndex: lanes[i]!.colorIndex });
      }
    }

    // Collapse duplicate lanes also expecting this same commit (branches converging)
    for (let i = 0; i < lanes.length; i++) {
      if (i !== laneIdx && lanes[i]?.expectedHash === hash) {
        lanes[i] = null;
      }
    }

    const edgesToParents: GraphEdge[] = [];

    if (parents.length === 0) {
      lanes[laneIdx] = null;
    } else {
      // First parent continues down the same lane unless another lane already expects it
      const firstParent = parents[0];
      const existingFirst = lanes.findIndex((l, idx) => idx !== laneIdx && l?.expectedHash === firstParent);
      if (existingFirst !== -1) {
        edgesToParents.push({
          fromLane: laneIdx,
          toLane: existingFirst,
          colorIndex,
        });
        lanes[laneIdx] = null;
      } else {
        lanes[laneIdx] = { expectedHash: firstParent, colorIndex };
        edgesToParents.push({
          fromLane: laneIdx,
          toLane: laneIdx,
          colorIndex,
        });
      }

      // Additional parents (merge commits) branch out to existing or new lanes
      for (let p = 1; p < parents.length; p++) {
        const parentHash = parents[p];
        const existingIdx = lanes.findIndex((l) => l?.expectedHash === parentHash);
        if (existingIdx !== -1) {
          edgesToParents.push({
            fromLane: laneIdx,
            toLane: existingIdx,
            colorIndex: lanes[existingIdx]!.colorIndex,
            isMerge: true,
          });
        } else {
          const newLane = findFreeLane();
          const newColor = nextColor++ % 8;
          lanes[newLane] = { expectedHash: parentHash, colorIndex: newColor };
          edgesToParents.push({
            fromLane: laneIdx,
            toLane: newLane,
            colorIndex: newColor,
            isMerge: true,
          });
        }
      }
    }

    // Trim trailing null lanes
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) {
      lanes.pop();
    }

    maxLanes = Math.max(maxLanes, lanes.length, laneIdx + 1, ...edgesToParents.map((e) => Math.max(e.fromLane, e.toLane) + 1));

    commits.push({
      hash,
      shortHash,
      parents,
      authorName,
      authorEmail,
      authorDate,
      relativeDate,
      subject,
      body: body.trim(),
      refs: parseDecorations(decoRaw),
      lane: laneIdx,
      colorIndex,
      activeLanes,
      edgesToParents,
    });
  }

  return { commits, maxLanes };
}

export async function getBranches(cwd: string): Promise<{ local: BranchInfo[]; remote: BranchInfo[] }> {
  const sep = '\x1f';
  const format = [
    '%(refname:short)',
    '%(refname)',
    '%(objectname:short)',
    '%(HEAD)',
    '%(upstream:short)',
    '%(upstream:track)',
  ].join(sep);

  const { stdout } = await runGit(['for-each-ref', `--format=${format}`, 'refs/heads', 'refs/remotes'], { cwd });

  const local: BranchInfo[] = [];
  const remote: BranchInfo[] = [];

  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue;
    const [name, fullName, commit, headMark, upstream, track] = line.split(sep);
    if (name.endsWith('/HEAD')) continue;

    let ahead = 0;
    let behind = 0;
    if (track) {
      const aheadMatch = track.match(/ahead (\d+)/);
      const behindMatch = track.match(/behind (\d+)/);
      if (aheadMatch) ahead = Number(aheadMatch[1]);
      if (behindMatch) behind = Number(behindMatch[1]);
    }

    const isRemote = fullName.startsWith('refs/remotes/');
    const info: BranchInfo = {
      name,
      fullName,
      commit,
      isCurrent: headMark === '*',
      isRemote,
      remote: isRemote ? name.split('/')[0] : undefined,
      upstream: upstream || undefined,
      ahead,
      behind,
    };

    if (isRemote) remote.push(info);
    else local.push(info);
  }

  return { local, remote };
}

export async function getTags(cwd: string): Promise<TagInfo[]> {
  const sep = '\x1f';
  const format = ['%(refname:short)', '%(objectname:short)', '%(creatordate:short)', '%(contents:subject)'].join(sep);
  const { stdout } = await runGit(['tag', '-l', '--sort=-creatordate', `--format=${format}`], { cwd });

  return stdout
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const [name, commit, date, message] = line.split(sep);
      return { name, commit, date: date || '', message: message || '' };
    });
}

export async function getRemotes(cwd: string): Promise<RemoteInfo[]> {
  const { stdout } = await runGit(['remote', '-v'], { cwd });
  const map = new Map<string, RemoteInfo>();
  for (const line of stdout.split('\n')) {
    const match = line.match(/^(\S+)\s+(\S+)\s+\((fetch|push)\)$/);
    if (!match) continue;
    const [, name, url, kind] = match;
    const existing = map.get(name) ?? { name, fetchUrl: '', pushUrl: '' };
    if (kind === 'fetch') existing.fetchUrl = url;
    else existing.pushUrl = url;
    map.set(name, existing);
  }
  return Array.from(map.values());
}

export async function getStashes(cwd: string): Promise<StashInfo[]> {
  const sep = '\x1f';
  let stdout = '';
  try {
    const res = await runGit(['stash', 'list', `--format=%gd${sep}%gs${sep}%cr`], { cwd });
    stdout = res.stdout;
  } catch {
    return [];
  }

  return stdout
    .split('\n')
    .filter((l) => l.trim())
    .map((line, index) => {
      const [ref, msg, date] = line.split(sep);
      const branchMatch = msg?.match(/^(?:WIP on|On) ([^:]+):\s*(.*)$/);
      return {
        index,
        ref: ref || `stash@{${index}}`,
        branch: branchMatch ? branchMatch[1] : '',
        message: branchMatch ? branchMatch[2] : msg || '',
        date: date || '',
      };
    });
}
