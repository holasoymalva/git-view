import React, { useEffect, useState } from 'react';
import { ExternalLink, GitPullRequest, CircleDot, Plus, RefreshCw, X } from 'lucide-react';
import { api } from '../api/client';
import type { BranchInfo, DetectedHosting, IssueItem, PullRequestItem } from '../types/git';

interface HostingModalProps {
  repoPath: string;
  currentBranch: string;
  localBranches: BranchInfo[];
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const HostingModal: React.FC<HostingModalProps> = ({
  repoPath,
  currentBranch,
  localBranches,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'prs' | 'issues' | 'new-pr'>('prs');
  const [hosting, setHosting] = useState<DetectedHosting | null>(null);
  const [prs, setPrs] = useState<PullRequestItem[]>([]);
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prTitle, setPrTitle] = useState('');
  const [prBody, setPrBody] = useState('');
  const [prHead, setPrHead] = useState(currentBranch);
  const [prBase, setPrBase] = useState(
    localBranches.find((b) => b.name === 'main' || b.name === 'master')?.name ?? 'main'
  );
  const [prDraft, setPrDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [prRes, issueRes] = await Promise.all([api.listPRs(repoPath), api.listIssues(repoPath)]);
      setHosting(prRes.hosting);
      setPrs(prRes.pullRequests);
      setIssues(issueRes.issues);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [repoPath]);

  const handleCreatePr = async () => {
    if (!prTitle.trim() || !prHead || !prBase) return;
    setSubmitting(true);
    try {
      await api.createPR(repoPath, {
        title: prTitle.trim(),
        body: prBody,
        head: prHead,
        base: prBase,
        draft: prDraft,
      });
      onNotify('Pull Request created successfully');
      setPrTitle('');
      setPrBody('');
      setTab('prs');
      await loadData();
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : String(e), true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(780px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <GitPullRequest size={16} color="var(--accent)" />
            {hosting && hosting.provider !== 'unknown'
              ? `${hosting.provider.toUpperCase()}: ${hosting.owner}/${hosting.repo}`
              : 'GitHub & GitLab Integration'}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-xs" onClick={loadData} disabled={loading}>
              <RefreshCw size={12} /> Refresh
            </button>
            <button className="btn btn-xs btn-ghost" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, padding: '8px 18px 0', borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
          <button className={`btn btn-ghost ${tab === 'prs' ? 'btn-primary' : ''}`} onClick={() => setTab('prs')}>
            <GitPullRequest size={13} /> Pull Requests ({prs.length})
          </button>
          <button className={`btn btn-ghost ${tab === 'issues' ? 'btn-primary' : ''}`} onClick={() => setTab('issues')}>
            <CircleDot size={13} /> Issues ({issues.length})
          </button>
          <button className={`btn btn-ghost ${tab === 'new-pr' ? 'btn-primary' : ''}`} onClick={() => setTab('new-pr')}>
            <Plus size={13} /> Create PR / MR
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div style={{ padding: 10, borderRadius: 6, background: 'rgba(248,113,113,0.14)', color: 'var(--red)', fontSize: 12 }}>
              {error}
              <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                Tip: Add your GitHub or GitLab Personal Access Token in Settings &rarr; Profiles &amp; Tokens.
              </div>
            </div>
          )}

          {hosting?.provider === 'unknown' && (
            <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)' }}>
              No GitHub or GitLab remote detected on this repository. Add an <code>origin</code> remote pointing to GitHub or GitLab.
            </div>
          )}

          {tab === 'prs' && hosting?.provider !== 'unknown' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {loading && <div style={{ color: 'var(--text-muted)' }}>Loading pull requests...</div>}
              {!loading && prs.length === 0 && !error && (
                <div style={{ color: 'var(--text-muted)', padding: 16, textAlign: 'center' }}>No open pull requests.</div>
              )}
              {prs.map((pr) => (
                <div
                  key={pr.number}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>
                      #{pr.number} {pr.title}{' '}
                      {pr.draft && <span className="pill-count">Draft</span>}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                      by {pr.author} &middot; <code>{pr.sourceBranch}</code> &rarr; <code>{pr.targetBranch}</code>
                    </div>
                  </div>
                  <a href={pr.url} target="_blank" rel="noreferrer" className="btn btn-xs" style={{ textDecoration: 'none' }}>
                    <ExternalLink size={11} /> Open
                  </a>
                </div>
              ))}
            </div>
          )}

          {tab === 'issues' && hosting?.provider !== 'unknown' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {!loading && issues.length === 0 && !error && (
                <div style={{ color: 'var(--text-muted)', padding: 16, textAlign: 'center' }}>No open issues.</div>
              )}
              {issues.map((issue) => (
                <div
                  key={issue.number}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>
                      #{issue.number} {issue.title}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                      <span>by {issue.author}</span>
                      {issue.labels.map((l) => (
                        <span key={l} className="pill-count">
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>
                  <a href={issue.url} target="_blank" rel="noreferrer" className="btn btn-xs" style={{ textDecoration: 'none' }}>
                    <ExternalLink size={11} /> Open
                  </a>
                </div>
              ))}
            </div>
          )}

          {tab === 'new-pr' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Source Branch (head)</span>
                  <select value={prHead} onChange={(e) => setPrHead(e.target.value)}>
                    {localBranches.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Target Branch (base)</span>
                  <select value={prBase} onChange={(e) => setPrBase(e.target.value)}>
                    {localBranches.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Title</span>
                <input value={prTitle} onChange={(e) => setPrTitle(e.target.value)} placeholder="feat: add new feature" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Description</span>
                <textarea rows={5} value={prBody} onChange={(e) => setPrBody(e.target.value)} placeholder="Describe your changes..." />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input type="checkbox" checked={prDraft} onChange={(e) => setPrDraft(e.target.checked)} />
                Create as Draft
              </label>
              <div>
                <button className="btn btn-primary" disabled={submitting || !prTitle.trim()} onClick={handleCreatePr}>
                  {submitting ? 'Creating...' : 'Create Pull Request'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
