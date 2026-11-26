import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GitError, isGitRepo, resolveRepoRoot, runGit } from './git/runner.js';
import { getBranches, getCommitGraph, getRemotes, getStashes, getTags } from './git/graph.js';
import { getCommitDetails, getFileDiff, getRepoStatus } from './git/status.js';
import * as ops from './git/operations.js';
import * as pro from './git/pro.js';
import * as hosting from './integrations/hosting.js';
import { generateAiCommitMessage } from './integrations/ai.js';
import { executeTerminalCommand } from './terminal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.GIT_VIEW_PORT || 4789);
const HOST = process.env.GIT_VIEW_HOST || '127.0.0.1';
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJson(res: http.ServerResponse, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

async function requireRepo(url: URL, body?: Record<string, unknown>): Promise<string> {
  const rawRepo = (body?.repo as string | undefined) || url.searchParams.get('repo') || '';
  if (!rawRepo) throw new Error('Missing "repo" parameter');
  return resolveRepoRoot(rawRepo);
}

async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const method = req.method || 'GET';
  const pathname = url.pathname;
  const body = method === 'POST' || method === 'PUT' || method === 'DELETE' ? await readJsonBody(req) : {};

  // Health & bootstrap
  if (method === 'GET' && pathname === '/api/health') {
    const initialRepo = process.env.GIT_VIEW_INITIAL_REPO || process.cwd();
    const initialIsGit = await isGitRepo(initialRepo);
    const resolvedInitial = initialIsGit ? await resolveRepoRoot(initialRepo) : null;
    const config = await pro.loadAppConfig();
    return sendJson(res, 200, {
      ok: true,
      platform: process.platform,
      initialRepo: resolvedInitial,
      config,
    });
  }

  // Config / Profiles / Workspaces
  if (method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, await pro.loadAppConfig());
  }
  if (method === 'PUT' && pathname === '/api/config') {
    const saved = await pro.saveAppConfig(body as unknown as pro.AppConfig);
    return sendJson(res, 200, saved);
  }
  if (method === 'POST' && pathname === '/api/profile/apply') {
    const cwd = await requireRepo(url, body);
    const profile = body.profile as pro.UserProfile;
    await pro.applyProfileToRepo(cwd, profile);
    return sendJson(res, 200, { ok: true });
  }

  // Open / Init / Clone Repo
  if (method === 'POST' && pathname === '/api/repo/open') {
    const target = String(body.path || '');
    const root = await resolveRepoRoot(target);
    await pro.addRecentRepo(root);
    return sendJson(res, 200, { path: root, name: path.basename(root) });
  }
  if (method === 'POST' && pathname === '/api/repo/init') {
    const target = path.resolve(String(body.path || ''));
    await fs.mkdir(target, { recursive: true });
    await runGit(['init'], { cwd: target });
    await pro.addRecentRepo(target);
    return sendJson(res, 200, { path: target, name: path.basename(target) });
  }
  if (method === 'POST' && pathname === '/api/repo/clone') {
    const repoUrl = String(body.url || '').trim();
    const targetDir = path.resolve(String(body.targetDir || '').trim());
    if (!repoUrl || !targetDir) throw new Error('url and targetDir are required');
    await hosting.cloneRepository(repoUrl, targetDir);
    const root = await resolveRepoRoot(targetDir);
    await pro.addRecentRepo(root);
    return sendJson(res, 200, { path: root, name: path.basename(root) });
  }

  // Full Repo Snapshot (fast single round-trip for UI refresh)
  if (method === 'GET' && pathname === '/api/repo/summary') {
    const cwd = await requireRepo(url);
    const limit = Number(url.searchParams.get('limit') || 300);
    const search = url.searchParams.get('search') || '';
    const branch = url.searchParams.get('branch') || '';

    const [graph, status, branches, tags, remotes, stashes, worktrees, submodules, gitFlow, hostingInfo] =
      await Promise.all([
        getCommitGraph(cwd, { limit, search, branch }),
        getRepoStatus(cwd),
        getBranches(cwd),
        getTags(cwd),
        getRemotes(cwd),
        getStashes(cwd),
        pro.listWorktrees(cwd),
        pro.listSubmodules(cwd),
        pro.getGitFlowConfig(cwd),
        hosting.detectRepoHosting(cwd),
      ]);

    return sendJson(res, 200, {
      repoPath: cwd,
      repoName: path.basename(cwd),
      graph,
      status,
      branches,
      tags,
      remotes,
      stashes,
      worktrees,
      submodules,
      gitFlow,
      hosting: hostingInfo,
    });
  }

  // Diffs & Commit Details
  if (method === 'GET' && pathname === '/api/diff/file') {
    const cwd = await requireRepo(url);
    const filePath = url.searchParams.get('path') || '';
    const staged = url.searchParams.get('staged') === 'true';
    const untracked = url.searchParams.get('untracked') === 'true';
    return sendJson(res, 200, await getFileDiff(cwd, filePath, { staged, untracked }));
  }
  if (method === 'GET' && pathname === '/api/commit') {
    const cwd = await requireRepo(url);
    const hash = url.searchParams.get('hash') || '';
    return sendJson(res, 200, await getCommitDetails(cwd, hash));
  }

  // Staging, Patching & Committing
  if (method === 'POST' && pathname === '/api/stage') {
    const cwd = await requireRepo(url, body);
    await ops.stageFiles(cwd, (body.paths as string[]) || []);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/unstage') {
    const cwd = await requireRepo(url, body);
    await ops.unstageFiles(cwd, (body.paths as string[]) || []);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/discard') {
    const cwd = await requireRepo(url, body);
    await ops.discardFile(cwd, String(body.path || ''), Boolean(body.untracked));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/patch') {
    const cwd = await requireRepo(url, body);
    await ops.applyPatch(cwd, String(body.patch || ''), {
      cached: Boolean(body.cached),
      reverse: Boolean(body.reverse),
    });
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/commit') {
    const cwd = await requireRepo(url, body);
    const result = await ops.createCommit(cwd, String(body.message || ''), {
      amend: Boolean(body.amend),
    });
    return sendJson(res, 200, { ok: true, output: result.stdout });
  }

  // Branch, Merge, Rebase, Cherry-pick, Revert, Reset
  if (method === 'POST' && pathname === '/api/checkout') {
    const cwd = await requireRepo(url, body);
    await ops.checkoutRef(cwd, String(body.ref || ''), body.createBranch as string | undefined);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/branch/create') {
    const cwd = await requireRepo(url, body);
    await ops.createBranch(cwd, String(body.name || ''), String(body.startPoint || 'HEAD'), body.checkout !== false);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/branch/delete') {
    const cwd = await requireRepo(url, body);
    await ops.deleteBranch(cwd, String(body.name || ''), Boolean(body.force));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/branch/rename') {
    const cwd = await requireRepo(url, body);
    await ops.renameBranch(cwd, String(body.oldName || ''), String(body.newName || ''));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/merge') {
    const cwd = await requireRepo(url, body);
    const resMerge = await ops.mergeBranch(cwd, String(body.branch || ''), {
      noFf: Boolean(body.noFf),
      squash: Boolean(body.squash),
    });
    return sendJson(res, 200, { ok: true, output: resMerge.stdout });
  }
  if (method === 'POST' && pathname === '/api/merge/abort') {
    const cwd = await requireRepo(url, body);
    await ops.abortMerge(cwd);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/rebase') {
    const cwd = await requireRepo(url, body);
    await ops.rebaseOnto(cwd, String(body.target || ''));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/cherry-pick') {
    const cwd = await requireRepo(url, body);
    await ops.cherryPick(cwd, String(body.hash || ''));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/revert') {
    const cwd = await requireRepo(url, body);
    await ops.revertCommit(cwd, String(body.hash || ''));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/reset') {
    const cwd = await requireRepo(url, body);
    await ops.resetTo(cwd, String(body.hash || ''), (body.mode as 'soft' | 'mixed' | 'hard') || 'mixed');
    return sendJson(res, 200, { ok: true });
  }

  // Remotes, Fetch, Pull, Push
  if (method === 'POST' && pathname === '/api/fetch') {
    const cwd = await requireRepo(url, body);
    const r = await ops.fetchAll(cwd, body.prune !== false);
    return sendJson(res, 200, { ok: true, output: r.stdout + r.stderr });
  }
  if (method === 'POST' && pathname === '/api/pull') {
    const cwd = await requireRepo(url, body);
    const r = await ops.pullCurrent(cwd, Boolean(body.rebase));
    return sendJson(res, 200, { ok: true, output: r.stdout + r.stderr });
  }
  if (method === 'POST' && pathname === '/api/push') {
    const cwd = await requireRepo(url, body);
    const r = await ops.pushCurrent(cwd, {
      forceWithLease: Boolean(body.forceWithLease),
      setUpstream: Boolean(body.setUpstream),
      remote: body.remote as string | undefined,
      branch: body.branch as string | undefined,
    });
    return sendJson(res, 200, { ok: true, output: r.stdout + r.stderr });
  }
  if (method === 'POST' && pathname === '/api/remote/add') {
    const cwd = await requireRepo(url, body);
    await ops.addRemote(cwd, String(body.name || ''), String(body.url || ''));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/remote/remove') {
    const cwd = await requireRepo(url, body);
    await ops.removeRemote(cwd, String(body.name || ''));
    return sendJson(res, 200, { ok: true });
  }

  // Stash & Tags & Undo/Reflog
  if (method === 'POST' && pathname === '/api/stash/save') {
    const cwd = await requireRepo(url, body);
    await ops.saveStash(cwd, body.message as string | undefined, body.includeUntracked !== false);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/stash/apply') {
    const cwd = await requireRepo(url, body);
    await ops.applyStash(cwd, String(body.ref || 'stash@{0}'), Boolean(body.pop));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/stash/drop') {
    const cwd = await requireRepo(url, body);
    await ops.dropStash(cwd, String(body.ref || 'stash@{0}'));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/tag/create') {
    const cwd = await requireRepo(url, body);
    await ops.createTag(cwd, String(body.name || ''), String(body.target || 'HEAD'), body.message as string | undefined);
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/tag/delete') {
    const cwd = await requireRepo(url, body);
    await ops.deleteTag(cwd, String(body.name || ''));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'GET' && pathname === '/api/reflog') {
    const cwd = await requireRepo(url);
    return sendJson(res, 200, { entries: await ops.getReflog(cwd) });
  }
  if (method === 'POST' && pathname === '/api/undo') {
    const cwd = await requireRepo(url, body);
    await ops.undoLastHeadMove(cwd);
    return sendJson(res, 200, { ok: true });
  }

  // PRO: 3-Way Merge Conflict Editor
  if (method === 'GET' && pathname === '/api/conflict/file') {
    const cwd = await requireRepo(url);
    const filePath = url.searchParams.get('path') || '';
    return sendJson(res, 200, await pro.getConflictFile(cwd, filePath));
  }
  if (method === 'POST' && pathname === '/api/conflict/resolve') {
    const cwd = await requireRepo(url, body);
    await pro.resolveConflictFile(cwd, String(body.path || ''), String(body.content || ''), body.stage !== false);
    return sendJson(res, 200, { ok: true });
  }

  // PRO: Visual Interactive Rebase
  if (method === 'GET' && pathname === '/api/rebase/commits') {
    const cwd = await requireRepo(url);
    const base = url.searchParams.get('base') || '';
    return sendJson(res, 200, { commits: await pro.getRebaseCommits(cwd, base) });
  }
  if (method === 'POST' && pathname === '/api/rebase/interactive') {
    const cwd = await requireRepo(url, body);
    const base = String(body.base || '');
    const plan = (body.plan as pro.RebasePlanEntry[]) || [];
    const r = await pro.runInteractiveRebase(cwd, base, plan);
    return sendJson(res, 200, { ok: true, output: r.stdout + r.stderr });
  }
  if (method === 'POST' && pathname === '/api/rebase/control') {
    const cwd = await requireRepo(url, body);
    const action = body.action as 'continue' | 'abort' | 'skip';
    await pro.rebaseControl(cwd, action);
    return sendJson(res, 200, { ok: true });
  }

  // PRO: Worktrees
  if (method === 'POST' && pathname === '/api/worktree/add') {
    const cwd = await requireRepo(url, body);
    await pro.addWorktree(cwd, String(body.targetPath || ''), String(body.branch || ''), Boolean(body.createBranch));
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/worktree/remove') {
    const cwd = await requireRepo(url, body);
    await pro.removeWorktree(cwd, String(body.targetPath || ''), Boolean(body.force));
    return sendJson(res, 200, { ok: true });
  }

  // PRO: Git Flow
  if (method === 'POST' && pathname === '/api/gitflow/init') {
    const cwd = await requireRepo(url, body);
    return sendJson(res, 200, await pro.initGitFlow(cwd, body as Partial<pro.GitFlowConfig>));
  }
  if (method === 'POST' && pathname === '/api/gitflow/action') {
    const cwd = await requireRepo(url, body);
    const resFlow = await pro.runGitFlowAction(
      cwd,
      body.kind as 'feature' | 'release' | 'hotfix',
      body.action as 'start' | 'finish',
      String(body.name || '')
    );
    return sendJson(res, 200, resFlow);
  }

  // PRO: Submodules
  if (method === 'POST' && pathname === '/api/submodules/update') {
    const cwd = await requireRepo(url, body);
    const r = await pro.updateSubmodules(cwd);
    return sendJson(res, 200, { ok: true, output: r.stdout + r.stderr });
  }
  if (method === 'POST' && pathname === '/api/submodules/sync') {
    const cwd = await requireRepo(url, body);
    const r = await pro.syncSubmodules(cwd);
    return sendJson(res, 200, { ok: true, output: r.stdout + r.stderr });
  }

  // Hosting: GitHub / GitLab PRs & Issues
  if (method === 'GET' && pathname === '/api/hosting/prs') {
    const cwd = await requireRepo(url);
    return sendJson(res, 200, await hosting.listPullRequests(cwd));
  }
  if (method === 'POST' && pathname === '/api/hosting/prs') {
    const cwd = await requireRepo(url, body);
    const created = await hosting.createPullRequest(cwd, {
      title: String(body.title || ''),
      body: String(body.body || ''),
      head: String(body.head || ''),
      base: String(body.base || ''),
      draft: Boolean(body.draft),
    });
    return sendJson(res, 200, { ok: true, pr: created });
  }
  if (method === 'GET' && pathname === '/api/hosting/issues') {
    const cwd = await requireRepo(url);
    return sendJson(res, 200, await hosting.listIssues(cwd));
  }

  // AI Commit Message Generator
  if (method === 'POST' && pathname === '/api/ai/commit-message') {
    const cwd = await requireRepo(url, body);
    return sendJson(res, 200, await generateAiCommitMessage(cwd));
  }

  // Integrated Terminal
  if (method === 'POST' && pathname === '/api/terminal/exec') {
    const cwd = await requireRepo(url, body);
    const cmd = String(body.command || '').trim();
    if (!cmd) throw new Error('Command is empty');
    return sendJson(res, 200, await executeTerminalCommand(cwd, cmd));
  }

  return sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` });
}

async function serveStatic(res: http.ServerResponse, pathname: string) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.join(DIST_DIR, safePath);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
  } catch {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not Found — run "pnpm build" to generate static UI assets.');
  }
}

export function createServer() {
  return http.createServer(async (req, res) => {
    // Allow local dev CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

    if (url.pathname.startsWith('/api/')) {
      try {
        await handleApi(req, res, url);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const status = err instanceof GitError ? 400 : 500;
        sendJson(res, status, { error: message });
      }
      return;
    }

    await serveStatic(res, url.pathname);
  });
}

if (process.env.GIT_VIEW_NO_LISTEN !== '1') {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`GitView server running at http://${HOST}:${PORT}`);
  });
}
