import fs from 'node:fs/promises';
import path from 'node:path';
import { runGit } from './runner.js';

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

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function getRepoStatus(cwd: string): Promise<RepoStatus> {
  const { stdout } = await runGit(['status', '--porcelain=v2', '--branch', '-uall'], { cwd });

  let branch = 'HEAD';
  let headCommit = '';
  let upstream: string | undefined;
  let ahead = 0;
  let behind = 0;
  const files: FileStatusItem[] = [];

  for (const line of stdout.split('\n')) {
    if (!line) continue;
    if (line.startsWith('# branch.oid ')) {
      headCommit = line.slice('# branch.oid '.length).trim();
    } else if (line.startsWith('# branch.head ')) {
      branch = line.slice('# branch.head '.length).trim();
    } else if (line.startsWith('# branch.upstream ')) {
      upstream = line.slice('# branch.upstream '.length).trim();
    } else if (line.startsWith('# branch.ab ')) {
      const m = line.match(/\+(\d+)\s+-(\d+)/);
      if (m) {
        ahead = Number(m[1]);
        behind = Number(m[2]);
      }
    } else if (line.startsWith('1 ')) {
      // Ordinary changed entry
      const parts = line.split(' ');
      const xy = parts[1];
      const filePath = parts.slice(8).join(' ');
      files.push({
        path: filePath,
        indexStatus: xy[0],
        worktreeStatus: xy[1],
        staged: xy[0] !== '.',
        unstaged: xy[1] !== '.',
        untracked: false,
        conflicted: false,
      });
    } else if (line.startsWith('2 ')) {
      // Renamed or copied entry
      const parts = line.split(' ');
      const xy = parts[1];
      const pathsPart = parts.slice(9).join(' ');
      const [newPath, origPath] = pathsPart.split('\t');
      files.push({
        path: newPath,
        origPath,
        indexStatus: xy[0],
        worktreeStatus: xy[1],
        staged: xy[0] !== '.',
        unstaged: xy[1] !== '.',
        untracked: false,
        conflicted: false,
      });
    } else if (line.startsWith('u ')) {
      // Unmerged (conflicted) entry
      const parts = line.split(' ');
      const xy = parts[1];
      const filePath = parts.slice(10).join(' ');
      files.push({
        path: filePath,
        indexStatus: xy[0],
        worktreeStatus: xy[1],
        staged: false,
        unstaged: true,
        untracked: false,
        conflicted: true,
      });
    } else if (line.startsWith('? ')) {
      const filePath = line.slice(2);
      files.push({
        path: filePath,
        indexStatus: '?',
        worktreeStatus: '?',
        staged: false,
        unstaged: true,
        untracked: true,
        conflicted: false,
      });
    }
  }

  let gitDir = path.join(cwd, '.git');
  try {
    const { stdout: gd } = await runGit(['rev-parse', '--git-dir'], { cwd });
    gitDir = path.resolve(cwd, gd.trim());
  } catch {
    // ignore
  }

  const [isMerging, isRebasingMerge, isRebasingApply, isCherryPicking] = await Promise.all([
    fileExists(path.join(gitDir, 'MERGE_HEAD')),
    fileExists(path.join(gitDir, 'rebase-merge')),
    fileExists(path.join(gitDir, 'rebase-apply')),
    fileExists(path.join(gitDir, 'CHERRY_PICK_HEAD')),
  ]);

  return {
    branch,
    headCommit,
    upstream,
    ahead,
    behind,
    isMerging,
    isRebasing: isRebasingMerge || isRebasingApply,
    isCherryPicking,
    files,
    stagedCount: files.filter((f) => f.staged).length,
    unstagedCount: files.filter((f) => f.unstaged && !f.conflicted).length,
    conflictCount: files.filter((f) => f.conflicted).length,
  };
}

export function parseUnifiedDiff(diffText: string, fallbackPath = ''): FileDiff[] {
  if (!diffText.trim()) return [];
  const rawFiles = diffText.split(/^diff --git /m).filter(Boolean);
  const results: FileDiff[] = [];

  for (const chunk of rawFiles) {
    const lines = (`diff --git ${chunk}`).split('\n');
    const headerLines: string[] = [];
    let i = 0;
    let oldPath = fallbackPath;
    let newPath = fallbackPath;
    let isBinary = false;
    let isNew = false;
    let isDeleted = false;

    const firstMatch = lines[0].match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (firstMatch) {
      oldPath = firstMatch[1];
      newPath = firstMatch[2];
    }

    while (i < lines.length && !lines[i].startsWith('@@')) {
      const line = lines[i];
      headerLines.push(line);
      if (line.startsWith('new file mode')) isNew = true;
      if (line.startsWith('deleted file mode')) isDeleted = true;
      if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) isBinary = true;
      if (line.startsWith('--- a/')) oldPath = line.slice(6);
      if (line.startsWith('+++ b/')) newPath = line.slice(6);
      i++;
    }

    const fileHeader = headerLines.join('\n') + '\n';
    const hunks: DiffHunk[] = [];
    let additions = 0;
    let deletions = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (!line.startsWith('@@')) {
        i++;
        continue;
      }
      const m = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/);
      const oldStart = m ? Number(m[1]) : 1;
      const oldLines = m ? (m[2] !== undefined ? Number(m[2]) : 1) : 0;
      const newStart = m ? Number(m[3]) : 1;
      const newLines = m ? (m[4] !== undefined ? Number(m[4]) : 1) : 0;

      const hunkLines: DiffLine[] = [];
      const rawHunkLines: string[] = [line];
      let oldCur = oldStart;
      let newCur = newStart;
      i++;

      while (i < lines.length && !lines[i].startsWith('@@')) {
        const l = lines[i];
        // Ignore trailing empty split element at end of file
        if (i === lines.length - 1 && l === '') {
          i++;
          break;
        }
        rawHunkLines.push(l);
        if (l.startsWith('+')) {
          additions++;
          hunkLines.push({ type: 'add', content: l.slice(1), newLine: newCur++ });
        } else if (l.startsWith('-')) {
          deletions++;
          hunkLines.push({ type: 'del', content: l.slice(1), oldLine: oldCur++ });
        } else if (l.startsWith('\\')) {
          hunkLines.push({ type: 'meta', content: l });
        } else {
          hunkLines.push({
            type: 'context',
            content: l.startsWith(' ') ? l.slice(1) : l,
            oldLine: oldCur++,
            newLine: newCur++,
          });
        }
        i++;
      }

      hunks.push({
        header: line,
        oldStart,
        oldLines,
        newStart,
        newLines,
        lines: hunkLines,
        rawPatch: fileHeader + rawHunkLines.join('\n') + '\n',
      });
    }

    results.push({
      path: newPath,
      oldPath,
      isBinary,
      isNew,
      isDeleted,
      hunks,
      fileHeader,
      additions,
      deletions,
    });
  }

  return results;
}

export async function getFileDiff(
  cwd: string,
  filePath: string,
  options: { staged?: boolean; untracked?: boolean } = {}
): Promise<FileDiff> {
  if (options.untracked) {
    const abs = path.join(cwd, filePath);
    const buf = await fs.readFile(abs);
    const isBinary = buf.includes(0);
    if (isBinary) {
      return {
        path: filePath,
        oldPath: filePath,
        isBinary: true,
        isNew: true,
        isDeleted: false,
        hunks: [],
        fileHeader: '',
        additions: 0,
        deletions: 0,
      };
    }
    const text = buf.toString('utf8');
    const contentLines = text.split('\n');
    if (contentLines.length > 0 && contentLines[contentLines.length - 1] === '') {
      contentLines.pop();
    }
    const diffLines: DiffLine[] = contentLines.map((content, idx) => ({
      type: 'add',
      content,
      newLine: idx + 1,
    }));
    const header = `@@ -0,0 +1,${contentLines.length} @@`;
    return {
      path: filePath,
      oldPath: filePath,
      isBinary: false,
      isNew: true,
      isDeleted: false,
      fileHeader: `diff --git a/${filePath} b/${filePath}\nnew file mode 100644\n--- /dev/null\n+++ b/${filePath}\n`,
      hunks: [
        {
          header,
          oldStart: 0,
          oldLines: 0,
          newStart: 1,
          newLines: contentLines.length,
          lines: diffLines,
          rawPatch: '',
        },
      ],
      additions: contentLines.length,
      deletions: 0,
    };
  }

  const args = ['diff', '--no-color', '-U3'];
  if (options.staged) args.push('--cached');
  args.push('--', filePath);

  const { stdout } = await runGit(args, { cwd });
  const parsed = parseUnifiedDiff(stdout, filePath);
  if (parsed.length > 0) return parsed[0];

  return {
    path: filePath,
    oldPath: filePath,
    isBinary: false,
    isNew: false,
    isDeleted: false,
    hunks: [],
    fileHeader: '',
    additions: 0,
    deletions: 0,
  };
}

export async function getCommitDetails(cwd: string, hash: string) {
  const sep = '\x1f';
  const { stdout: metaOut } = await runGit(
    ['show', '-s', `--format=${['%H', '%h', '%P', '%an', '%ae', '%aI', '%cn', '%ce', '%cI', '%s', '%b'].join(sep)}`, hash],
    { cwd }
  );
  const [fullHash, shortHash, parentsRaw, authorName, authorEmail, authorDate, committerName, committerEmail, commitDate, subject, body] =
    metaOut.trim().split(sep);

  const { stdout: diffOut } = await runGit(['show', '--format=', '--no-color', '-U3', '--first-parent', hash], { cwd });
  const files = parseUnifiedDiff(diffOut);

  return {
    hash: fullHash,
    shortHash,
    parents: parentsRaw ? parentsRaw.split(' ').filter(Boolean) : [],
    authorName,
    authorEmail,
    authorDate,
    committerName,
    committerEmail,
    commitDate,
    subject,
    body: (body ?? '').trim(),
    files,
  };
}
