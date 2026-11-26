import { getRemotes } from '../git/graph.js';
import { runGit } from '../git/runner.js';
import { loadAppConfig } from '../git/pro.js';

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

export function parseRemoteUrl(url: string): DetectedHosting {
  const cleaned = url.trim().replace(/\.git$/, '');
  // SSH format: git@github.com:owner/repo
  const sshMatch = cleaned.match(/^git@([^:]+):([^/]+)\/(.+)$/);
  // HTTPS format: https://github.com/owner/repo
  const httpMatch = cleaned.match(/^https?:\/\/(?:[^@]+@)?([^/]+)\/([^/]+)\/(.+)$/);

  const match = sshMatch || httpMatch;
  if (!match) {
    return { provider: 'unknown', owner: '', repo: '', remoteUrl: url, host: '' };
  }

  const [, host, owner, repo] = match;
  const lowerHost = host.toLowerCase();
  const provider = lowerHost.includes('github')
    ? 'github'
    : lowerHost.includes('gitlab')
      ? 'gitlab'
      : 'unknown';

  return { provider, owner, repo, remoteUrl: url, host };
}

export async function detectRepoHosting(cwd: string): Promise<DetectedHosting> {
  const remotes = await getRemotes(cwd);
  const origin = remotes.find((r) => r.name === 'origin') ?? remotes[0];
  if (!origin) {
    return { provider: 'unknown', owner: '', repo: '', remoteUrl: '', host: '' };
  }
  return parseRemoteUrl(origin.fetchUrl || origin.pushUrl);
}

async function getActiveTokens() {
  const cfg = await loadAppConfig();
  const profile = cfg.profiles.find((p) => p.id === cfg.activeProfileId) ?? cfg.profiles[0];
  return {
    githubToken: profile?.githubToken || process.env.GITHUB_TOKEN || '',
    gitlabToken: profile?.gitlabToken || process.env.GITLAB_TOKEN || '',
    gitlabUrl: (profile?.gitlabUrl || 'https://gitlab.com').replace(/\/$/, ''),
  };
}

export async function listPullRequests(cwd: string): Promise<{ hosting: DetectedHosting; pullRequests: PullRequestItem[] }> {
  const hosting = await detectRepoHosting(cwd);
  if (hosting.provider === 'unknown') {
    return { hosting, pullRequests: [] };
  }
  const { githubToken, gitlabToken, gitlabUrl } = await getActiveTokens();

  if (hosting.provider === 'github') {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GitView-OSS',
    };
    if (githubToken) headers.Authorization = `Bearer ${githubToken}`;

    const res = await fetch(`https://api.github.com/repos/${hosting.owner}/${hosting.repo}/pulls?state=open&per_page=30`, {
      headers,
    });
    if (!res.ok) {
      throw new Error(`GitHub API error (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as Array<{
      number: number;
      title: string;
      state: string;
      draft?: boolean;
      html_url: string;
      created_at: string;
      user?: { login: string };
      head?: { ref: string };
      base?: { ref: string };
    }>;

    return {
      hosting,
      pullRequests: data.map((pr) => ({
        number: pr.number,
        title: pr.title,
        state: pr.state,
        author: pr.user?.login ?? 'unknown',
        sourceBranch: pr.head?.ref ?? '',
        targetBranch: pr.base?.ref ?? '',
        url: pr.html_url,
        createdAt: pr.created_at,
        draft: pr.draft,
      })),
    };
  }

  // GitLab Merge Requests
  const projectId = encodeURIComponent(`${hosting.owner}/${hosting.repo}`);
  const headers: Record<string, string> = {};
  if (gitlabToken) headers['PRIVATE-TOKEN'] = gitlabToken;

  const res = await fetch(`${gitlabUrl}/api/v4/projects/${projectId}/merge_requests?state=opened&per_page=30`, {
    headers,
  });
  if (!res.ok) {
    throw new Error(`GitLab API error (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as Array<{
    iid: number;
    title: string;
    state: string;
    draft?: boolean;
    web_url: string;
    created_at: string;
    author?: { username: string };
    source_branch: string;
    target_branch: string;
  }>;

  return {
    hosting,
    pullRequests: data.map((mr) => ({
      number: mr.iid,
      title: mr.title,
      state: mr.state,
      author: mr.author?.username ?? 'unknown',
      sourceBranch: mr.source_branch,
      targetBranch: mr.target_branch,
      url: mr.web_url,
      createdAt: mr.created_at,
      draft: mr.draft,
    })),
  };
}

export async function createPullRequest(
  cwd: string,
  payload: { title: string; body: string; head: string; base: string; draft?: boolean }
) {
  const hosting = await detectRepoHosting(cwd);
  const { githubToken, gitlabToken, gitlabUrl } = await getActiveTokens();

  if (hosting.provider === 'github') {
    if (!githubToken) throw new Error('GitHub token is required in Profile Settings to create a Pull Request.');
    const res = await fetch(`https://api.github.com/repos/${hosting.owner}/${hosting.repo}/pulls`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${githubToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'GitView-OSS',
      },
      body: JSON.stringify({
        title: payload.title,
        body: payload.body,
        head: payload.head,
        base: payload.base,
        draft: Boolean(payload.draft),
      }),
    });
    if (!res.ok) throw new Error(`GitHub PR creation failed (${res.status}): ${await res.text()}`);
    return res.json();
  }

  if (hosting.provider === 'gitlab') {
    if (!gitlabToken) throw new Error('GitLab token is required in Profile Settings to create a Merge Request.');
    const projectId = encodeURIComponent(`${hosting.owner}/${hosting.repo}`);
    const res = await fetch(`${gitlabUrl}/api/v4/projects/${projectId}/merge_requests`, {
      method: 'POST',
      headers: {
        'PRIVATE-TOKEN': gitlabToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: payload.draft ? `Draft: ${payload.title}` : payload.title,
        description: payload.body,
        source_branch: payload.head,
        target_branch: payload.base,
      }),
    });
    if (!res.ok) throw new Error(`GitLab MR creation failed (${res.status}): ${await res.text()}`);
    return res.json();
  }

  throw new Error('Could not detect a GitHub or GitLab remote for this repository.');
}

export async function listIssues(cwd: string): Promise<{ hosting: DetectedHosting; issues: IssueItem[] }> {
  const hosting = await detectRepoHosting(cwd);
  if (hosting.provider === 'unknown') return { hosting, issues: [] };
  const { githubToken, gitlabToken, gitlabUrl } = await getActiveTokens();

  if (hosting.provider === 'github') {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GitView-OSS',
    };
    if (githubToken) headers.Authorization = `Bearer ${githubToken}`;

    const res = await fetch(`https://api.github.com/repos/${hosting.owner}/${hosting.repo}/issues?state=open&per_page=30`, {
      headers,
    });
    if (!res.ok) throw new Error(`GitHub Issues API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as Array<{
      number: number;
      title: string;
      state: string;
      pull_request?: unknown;
      html_url: string;
      created_at: string;
      user?: { login: string };
      labels?: Array<{ name?: string }>;
    }>;

    return {
      hosting,
      issues: data
        .filter((i) => !i.pull_request)
        .map((i) => ({
          number: i.number,
          title: i.title,
          state: i.state,
          author: i.user?.login ?? 'unknown',
          labels: (i.labels ?? []).map((l) => l.name ?? '').filter(Boolean),
          url: i.html_url,
          createdAt: i.created_at,
        })),
    };
  }

  const projectId = encodeURIComponent(`${hosting.owner}/${hosting.repo}`);
  const headers: Record<string, string> = {};
  if (gitlabToken) headers['PRIVATE-TOKEN'] = gitlabToken;

  const res = await fetch(`${gitlabUrl}/api/v4/projects/${projectId}/issues?state=opened&per_page=30`, { headers });
  if (!res.ok) throw new Error(`GitLab Issues API error (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as Array<{
    iid: number;
    title: string;
    state: string;
    web_url: string;
    created_at: string;
    author?: { username: string };
    labels?: string[];
  }>;

  return {
    hosting,
    issues: data.map((i) => ({
      number: i.iid,
      title: i.title,
      state: i.state,
      author: i.author?.username ?? 'unknown',
      labels: i.labels ?? [],
      url: i.web_url,
      createdAt: i.created_at,
    })),
  };
}

export async function cloneRepository(url: string, targetDir: string) {
  return runGit(['clone', url, targetDir], { cwd: process.cwd(), timeoutMs: 180_000 });
}
