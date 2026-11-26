import React, { useState } from 'react';
import {
  Sparkles,
  Plus,
  Minus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  GitCommitHorizontal,
} from 'lucide-react';
import type { CommitDetails, FileDiff, FileStatusItem, RepoStatus } from '../types/git';

interface RightPanelProps {
  mode: 'WIP' | 'COMMIT';
  status: RepoStatus;
  commitDetails: CommitDetails | null;
  activeDiffPath: string | null;
  onSelectWorkingFile: (file: FileStatusItem, staged: boolean) => void;
  onSelectConflictFile: (file: FileStatusItem) => void;
  onSelectCommitFile: (file: FileDiff) => void;
  onStage: (paths: string[]) => void;
  onUnstage: (paths: string[]) => void;
  onDiscard: (file: FileStatusItem) => void;
  onCommit: (message: string, amend: boolean) => Promise<void>;
  onGenerateAiCommit: () => Promise<string>;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  mode,
  status,
  commitDetails,
  activeDiffPath,
  onSelectWorkingFile,
  onSelectConflictFile,
  onSelectCommitFile,
  onStage,
  onUnstage,
  onDiscard,
  onCommit,
  onGenerateAiCommit,
}) => {
  const [commitMsg, setCommitMsg] = useState('');
  const [amend, setAmend] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  const conflicted = status.files.filter((f) => f.conflicted);
  const unstaged = status.files.filter((f) => f.unstaged && !f.conflicted);
  const staged = status.files.filter((f) => f.staged && !f.conflicted);

  const handleCommitSubmit = async () => {
    if (!commitMsg.trim()) return;
    setCommitting(true);
    try {
      await onCommit(commitMsg.trim(), amend);
      setCommitMsg('');
      setAmend(false);
    } finally {
      setCommitting(false);
    }
  };

  const handleAiClick = async () => {
    setAiLoading(true);
    try {
      const generated = await onGenerateAiCommit();
      if (generated) setCommitMsg(generated);
    } finally {
      setAiLoading(false);
    }
  };

  if (mode === 'COMMIT' && commitDetails) {
    return (
      <aside className="right-panel">
        <div className="panel-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <GitCommitHorizontal size={15} color="var(--accent)" />
            Commit {commitDetails.shortHash}
          </span>
          <span className="pill-count">{commitDetails.files.length} files</span>
        </div>

        <div style={{ padding: 12, borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{commitDetails.subject}</div>
          {commitDetails.body && (
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--text-secondary)' }}>
              {commitDetails.body}
            </pre>
          )}
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
            <div>
              Author: <strong style={{ color: 'var(--text-secondary)' }}>{commitDetails.authorName}</strong> &lt;{commitDetails.authorEmail}&gt;
            </div>
            <div>Date: {new Date(commitDetails.authorDate).toLocaleString()}</div>
            <div style={{ fontFamily: 'var(--font-mono)' }}>SHA: {commitDetails.hash}</div>
            {commitDetails.parents.length > 0 && (
              <div style={{ fontFamily: 'var(--font-mono)' }}>
                Parents: {commitDetails.parents.map((p) => p.slice(0, 7)).join(', ')}
              </div>
            )}
          </div>
        </div>

        <div className="file-section">
          <div className="file-group-title">
            <span>Changed Files</span>
            <span>{commitDetails.files.length}</span>
          </div>
          {commitDetails.files.map((f) => (
            <div
              key={f.path}
              className={`file-row ${activeDiffPath === f.path ? 'active' : ''}`}
              onClick={() => onSelectCommitFile(f)}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
                <FileCode2 size={13} color="var(--text-muted)" />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.path}</span>
              </span>
              <span style={{ display: 'flex', gap: 6, fontSize: 11, fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
                <span style={{ color: 'var(--green)' }}>+{f.additions}</span>
                <span style={{ color: 'var(--red)' }}>-{f.deletions}</span>
              </span>
            </div>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className="right-panel">
      <div className="panel-header">
        <span>Working Tree</span>
        <span className="pill-count">{status.files.length} files</span>
      </div>

      <div className="file-section">
        {/* Conflicted Files */}
        {conflicted.length > 0 && (
          <>
            <div className="file-group-title" style={{ color: 'var(--red)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <AlertTriangle size={12} /> Merge Conflicts ({conflicted.length})
              </span>
            </div>
            {conflicted.map((file) => (
              <div
                key={`conf-${file.path}`}
                className={`file-row ${activeDiffPath === file.path ? 'active' : ''}`}
                onClick={() => onSelectConflictFile(file)}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
                  <span className="status-badge status-C">C</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.path}</span>
                </span>
                <button className="btn btn-xs btn-danger">Resolve</button>
              </div>
            ))}
          </>
        )}

        {/* Unstaged Files */}
        <div className="file-group-title">
          <span>Unstaged Files ({unstaged.length})</span>
          {unstaged.length > 0 && (
            <button className="btn btn-xs" onClick={() => onStage([])}>
              Stage All
            </button>
          )}
        </div>
        {unstaged.length === 0 ? (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)' }}>No unstaged changes</div>
        ) : (
          unstaged.map((file) => {
            const code = file.untracked ? 'U' : file.worktreeStatus || 'M';
            return (
              <div
                key={`u-${file.path}`}
                className={`file-row ${activeDiffPath === file.path ? 'active' : ''}`}
                onClick={() => onSelectWorkingFile(file, false)}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
                  <span className={`status-badge status-${code === '?' ? 'U' : code}`}>{code === '?' ? 'U' : code}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.path}>
                    {file.path}
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 3, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn btn-xs btn-ghost"
                    title="Stage file"
                    onClick={() => onStage([file.path])}
                  >
                    <Plus size={12} color="var(--green)" />
                  </button>
                  <button
                    className="btn btn-xs btn-ghost"
                    title="Discard changes"
                    onClick={() => onDiscard(file)}
                  >
                    <Trash2 size={12} color="var(--red)" />
                  </button>
                </div>
              </div>
            );
          })
        )}

        {/* Staged Files */}
        <div className="file-group-title">
          <span>Staged Files ({staged.length})</span>
          {staged.length > 0 && (
            <button className="btn btn-xs" onClick={() => onUnstage([])}>
              Unstage All
            </button>
          )}
        </div>
        {staged.length === 0 ? (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)' }}>No staged files</div>
        ) : (
          staged.map((file) => {
            const code = file.indexStatus || 'M';
            return (
              <div
                key={`s-${file.path}`}
                className={`file-row ${activeDiffPath === file.path ? 'active' : ''}`}
                onClick={() => onSelectWorkingFile(file, true)}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
                  <span className={`status-badge status-${code}`}>{code}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.path}>
                    {file.path}
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 3, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn btn-xs btn-ghost"
                    title="Unstage file"
                    onClick={() => onUnstage([file.path])}
                  >
                    <Minus size={12} color="var(--amber)" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Commit Composer */}
      <div className="commit-box">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
            Commit Message
          </span>
          <button
            className="btn btn-xs"
            onClick={handleAiClick}
            disabled={aiLoading || (staged.length === 0 && unstaged.length === 0)}
            title="Generate Conventional Commit message with AI (Ollama / OpenAI / Gemini / Anthropic)"
          >
            <Sparkles size={12} color="var(--purple)" />
            {aiLoading ? 'Generating...' : 'AI Message'}
          </button>
        </div>

        <textarea
          rows={4}
          placeholder="feat(scope): summary of changes&#10;&#10;Optional detailed description..."
          value={commitMsg}
          onChange={(e) => setCommitMsg(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              handleCommitSubmit();
            }
          }}
          style={{ width: '100%', resize: 'vertical', fontFamily: 'var(--font-mono)', fontSize: 12 }}
        />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input type="checkbox" checked={amend} onChange={(e) => setAmend(e.target.checked)} />
            Amend last commit
          </label>
          <button
            className="btn btn-primary"
            disabled={committing || !commitMsg.trim() || (!amend && staged.length === 0)}
            onClick={handleCommitSubmit}
          >
            <CheckCircle2 size={13} />
            {committing ? 'Committing...' : amend ? 'Amend Commit' : `Commit (${staged.length})`}
          </button>
        </div>
      </div>
    </aside>
  );
};
