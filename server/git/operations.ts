import fs from 'node:fs/promises';
import path from 'node:path';
import { runGit } from './runner.js';

export async function stageFiles(cwd: string, paths: string[]) {
  if (paths.length === 0) {
    await runGit(['add', '-A'], { cwd });
  } else {
    await runGit(['add', '--', ...paths], { cwd });
  }
}

export async function unstageFiles(cwd: string, paths: string[]) {
  if (paths.length === 0) {
    try {
      await runGit(['reset', 'HEAD'], { cwd });
    } catch {
      // Unborn HEAD
      await runGit(['rm', '--cached', '-r', '.'], { cwd });
    }
  } else {
    try {
      await runGit(['reset', 'HEAD', '--', ...paths], { cwd });
    } catch {
      await runGit(['rm', '--cached', '--', ...paths], { cwd });
    }
  }
}

export async function discardFile(cwd: string, filePath: string, untracked?: boolean) {
  if (untracked) {
    await fs.rm(path.join(cwd, filePath), { recursive: true, force: true });
  } else {
    await runGit(['checkout', '--', filePath], { cwd });
  }
}

export async function applyPatch(
  cwd: string,
  patch: string,
  options: { cached?: boolean; reverse?: boolean } = {}
) {
  const args = ['apply', '--unidiff-zero', '--whitespace=nowarn'];
  if (options.cached) args.push('--cached');
  if (options.reverse) args.push('--reverse');
  await runGit(args, { cwd, input: patch });
}

export async function createCommit(
  cwd: string,
  message: string,
  options: { amend?: boolean; author?: string } = {}
) {
  const args = ['commit', '-m', message];
  if (options.amend) args.push('--amend');
  if (options.author) args.push(`--author=${options.author}`);
  return runGit(args, { cwd });
}

export async function checkoutRef(cwd: string, ref: string, createBranch?: string) {
  if (createBranch) {
    return runGit(['checkout', '-b', createBranch, ref], { cwd });
  }
  return runGit(['checkout', ref], { cwd });
}

export async function createBranch(cwd: string, name: string, startPoint = 'HEAD', checkout = true) {
  if (checkout) {
    return runGit(['checkout', '-b', name, startPoint], { cwd });
  }
  return runGit(['branch', name, startPoint], { cwd });
}

export async function deleteBranch(cwd: string, name: string, force = false) {
  return runGit(['branch', force ? '-D' : '-d', name], { cwd });
}

export async function renameBranch(cwd: string, oldName: string, newName: string) {
  return runGit(['branch', '-m', oldName, newName], { cwd });
}

export async function mergeBranch(cwd: string, branch: string, options: { noFf?: boolean; squash?: boolean } = {}) {
  const args = ['merge'];
  if (options.noFf) args.push('--no-ff');
  if (options.squash) args.push('--squash');
  args.push(branch);
  return runGit(args, { cwd });
}

export async function abortMerge(cwd: string) {
  return runGit(['merge', '--abort'], { cwd });
}

export async function rebaseOnto(cwd: string, target: string) {
  return runGit(['rebase', target], { cwd });
}

export async function cherryPick(cwd: string, hash: string) {
  return runGit(['cherry-pick', hash], { cwd });
}

export async function revertCommit(cwd: string, hash: string) {
  return runGit(['revert', '--no-edit', hash], { cwd });
}

export async function resetTo(cwd: string, hash: string, mode: 'soft' | 'mixed' | 'hard' = 'mixed') {
  return runGit(['reset', `--${mode}`, hash], { cwd });
}

export async function fetchAll(cwd: string, prune = true) {
  const args = ['fetch', '--all'];
  if (prune) args.push('--prune');
  return runGit(args, { cwd });
}

export async function pullCurrent(cwd: string, rebase = false) {
  const args = ['pull'];
  if (rebase) args.push('--rebase');
  return runGit(args, { cwd });
}

export async function pushCurrent(cwd: string, options: { forceWithLease?: boolean; setUpstream?: boolean; remote?: string; branch?: string } = {}) {
  const args = ['push'];
  if (options.forceWithLease) args.push('--force-with-lease');
  if (options.setUpstream && options.remote && options.branch) {
    args.push('-u', options.remote, options.branch);
  }
  return runGit(args, { cwd });
}

export async function saveStash(cwd: string, message?: string, includeUntracked = true) {
  const args = ['stash', 'push'];
  if (includeUntracked) args.push('-u');
  if (message?.trim()) args.push('-m', message.trim());
  return runGit(args, { cwd });
}

export async function applyStash(cwd: string, ref: string, pop = false) {
  return runGit(['stash', pop ? 'pop' : 'apply', ref], { cwd });
}

export async function dropStash(cwd: string, ref: string) {
  return runGit(['stash', 'drop', ref], { cwd });
}

export async function createTag(cwd: string, name: string, target = 'HEAD', message?: string) {
  if (message?.trim()) {
    return runGit(['tag', '-a', name, target, '-m', message.trim()], { cwd });
  }
  return runGit(['tag', name, target], { cwd });
}

export async function deleteTag(cwd: string, name: string) {
  return runGit(['tag', '-d', name], { cwd });
}

export async function addRemote(cwd: string, name: string, url: string) {
  return runGit(['remote', 'add', name, url], { cwd });
}

export async function removeRemote(cwd: string, name: string) {
  return runGit(['remote', 'remove', name], { cwd });
}

export async function getReflog(cwd: string, limit = 25) {
  const sep = '\x1f';
  const { stdout } = await runGit(['reflog', `-n`, String(limit), `--format=%H${sep}%h${sep}%gd${sep}%gs${sep}%cr`], { cwd });
  return stdout
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const [hash, shortHash, selector, action, date] = line.split(sep);
      return { hash, shortHash, selector, action, date };
    });
}

export async function undoLastHeadMove(cwd: string) {
  return runGit(['reset', '--mixed', 'HEAD@{1}'], { cwd });
}
