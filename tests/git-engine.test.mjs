import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { getCommitGraph, getBranches, getTags, getStashes } from '../dist-server/git/graph.js';
import { getRepoStatus, getFileDiff } from '../dist-server/git/status.js';
import * as ops from '../dist-server/git/operations.js';
import * as pro from '../dist-server/git/pro.js';
import { parseRemoteUrl } from '../dist-server/integrations/hosting.js';

let tmpRepo = '';

function git(args, cwd = tmpRepo) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

describe('GitView Core & Pro Git Engine', () => {
  before(async () => {
    tmpRepo = await fs.mkdtemp(path.join(os.tmpdir(), 'git-view-test-'));
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Test User']);
    git(['config', 'user.email', 'test@example.com']);

    await fs.writeFile(path.join(tmpRepo, 'hello.txt'), 'line 1\nline 2\nline 3\n', 'utf8');
    await ops.stageFiles(tmpRepo, ['hello.txt']);
    await ops.createCommit(tmpRepo, 'feat: initial commit');
  });

  after(async () => {
    await fs.rm(tmpRepo, { recursive: true, force: true });
  });

  it('parses commit graph, branches, and status accurately', async () => {
    const graph = await getCommitGraph(tmpRepo);
    assert.equal(graph.commits.length, 1);
    assert.equal(graph.commits[0].subject, 'feat: initial commit');
    assert.equal(graph.commits[0].lane, 0);

    const branches = await getBranches(tmpRepo);
    assert.equal(branches.local.length, 1);
    assert.equal(branches.local[0].name, 'main');
    assert.equal(branches.local[0].isCurrent, true);
  });

  it('handles hunk diffs, stashing, and tagging', async () => {
    await fs.writeFile(path.join(tmpRepo, 'hello.txt'), 'line 1\nline 2 modified\nline 3\n', 'utf8');
    const status = await getRepoStatus(tmpRepo);
    assert.equal(status.unstagedCount, 1);

    const diff = await getFileDiff(tmpRepo, 'hello.txt', { staged: false });
    assert.equal(diff.hunks.length, 1);
    assert.equal(diff.additions, 1);
    assert.equal(diff.deletions, 1);

    // Stage via raw hunk patch!
    await ops.applyPatch(tmpRepo, diff.hunks[0].rawPatch, { cached: true });
    const afterStage = await getRepoStatus(tmpRepo);
    assert.equal(afterStage.stagedCount, 1);

    // Stash & pop
    await ops.saveStash(tmpRepo, 'wip test');
    const stashes = await getStashes(tmpRepo);
    assert.equal(stashes.length, 1);
    await ops.applyStash(tmpRepo, 'stash@{0}', true);

    await ops.stageFiles(tmpRepo, ['hello.txt']);
    await ops.createCommit(tmpRepo, 'fix: update line 2');

    // Create tag
    await ops.createTag(tmpRepo, 'v1.0.0', 'HEAD', 'Release 1.0');
    const tags = await getTags(tmpRepo);
    assert.equal(tags[0].name, 'v1.0.0');
  });

  it('detects and resolves 3-way merge conflicts cleanly', async () => {
    await ops.createBranch(tmpRepo, 'feature-a', 'HEAD', true);
    await fs.writeFile(path.join(tmpRepo, 'hello.txt'), 'line 1\nfeature A change\nline 3\n', 'utf8');
    await ops.stageFiles(tmpRepo, ['hello.txt']);
    await ops.createCommit(tmpRepo, 'feat: feature A change');

    await ops.checkoutRef(tmpRepo, 'main');
    await fs.writeFile(path.join(tmpRepo, 'hello.txt'), 'line 1\nmain branch change\nline 3\n', 'utf8');
    await ops.stageFiles(tmpRepo, ['hello.txt']);
    await ops.createCommit(tmpRepo, 'feat: main branch change');

    let mergeFailed = false;
    try {
      await ops.mergeBranch(tmpRepo, 'feature-a');
    } catch {
      mergeFailed = true;
    }
    assert.equal(mergeFailed, true);

    const status = await getRepoStatus(tmpRepo);
    assert.equal(status.isMerging, true);
    assert.equal(status.conflictCount, 1);

    const conflict = await pro.getConflictFile(tmpRepo, 'hello.txt');
    assert.equal(conflict.blocks.length, 1);
    assert.equal(conflict.blocks[0].currentContent, 'main branch change');
    assert.equal(conflict.blocks[0].incomingContent, 'feature A change');

    await pro.resolveConflictFile(tmpRepo, 'hello.txt', 'line 1\nmerged both changes\nline 3\n', true);
    await ops.createCommit(tmpRepo, 'merge: resolve hello.txt conflict');

    const postStatus = await getRepoStatus(tmpRepo);
    assert.equal(postStatus.isMerging, false);
    assert.equal(postStatus.conflictCount, 0);
  });

  it('initializes and executes Git Flow feature workflow', async () => {
    const cfg = await pro.initGitFlow(tmpRepo, { mainBranch: 'main', developBranch: 'develop' });
    assert.equal(cfg.initialized, true);

    await pro.runGitFlowAction(tmpRepo, 'feature', 'start', 'auth');
    const st1 = await getRepoStatus(tmpRepo);
    assert.equal(st1.branch, 'feature/auth');

    await fs.writeFile(path.join(tmpRepo, 'auth.ts'), 'export const auth = true;\n', 'utf8');
    await ops.stageFiles(tmpRepo, ['auth.ts']);
    await ops.createCommit(tmpRepo, 'feat(auth): add auth module');

    await pro.runGitFlowAction(tmpRepo, 'feature', 'finish', 'auth');
    const st2 = await getRepoStatus(tmpRepo);
    assert.equal(st2.branch, 'develop');
  });

  it('parses GitHub and GitLab remote URLs (HTTPS and SSH)', () => {
    const ghSsh = parseRemoteUrl('git@github.com:octocat/hello-world.git');
    assert.equal(ghSsh.provider, 'github');
    assert.equal(ghSsh.owner, 'octocat');
    assert.equal(ghSsh.repo, 'hello-world');

    const glHttp = parseRemoteUrl('https://gitlab.com/my-org/my-project.git');
    assert.equal(glHttp.provider, 'gitlab');
    assert.equal(glHttp.owner, 'my-org');
    assert.equal(glHttp.repo, 'my-project');
  });
});
