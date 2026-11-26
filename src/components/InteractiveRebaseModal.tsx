import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Layers, X } from 'lucide-react';
import type { RebaseActionType, RebaseCommitItem } from '../types/git';

interface InteractiveRebaseModalProps {
  baseHash: string;
  initialCommits: RebaseCommitItem[];
  onRun: (plan: Array<{ hash: string; action: RebaseActionType; message?: string }>) => Promise<void>;
  onClose: () => void;
}

interface RowState extends RebaseCommitItem {
  action: RebaseActionType;
  newMessage: string;
}

export const InteractiveRebaseModal: React.FC<InteractiveRebaseModalProps> = ({
  baseHash,
  initialCommits,
  onRun,
  onClose,
}) => {
  const [rows, setRows] = useState<RowState[]>(() =>
    initialCommits.map((c) => ({ ...c, action: 'pick', newMessage: c.subject }))
  );
  const [running, setRunning] = useState(false);

  const move = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= rows.length) return;
    const copy = [...rows];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setRows(copy);
  };

  const updateRow = (idx: number, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleExecute = async () => {
    setRunning(true);
    try {
      await onRun(
        rows.map((r) => ({
          hash: r.hash,
          action: r.action,
          message: r.action === 'reword' || r.action === 'squash' ? r.newMessage : undefined,
        }))
      );
      onClose();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={16} color="var(--accent)" />
            Visual Interactive Rebase (onto {baseHash.slice(0, 7)})
          </span>
          <button className="btn btn-xs btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Commits are applied from top (oldest) to bottom (newest). Reorder, squash, reword, fixup, or drop commits before running.
          </div>

          {rows.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              No commits found between {baseHash.slice(0, 7)} and HEAD.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {rows.map((row, idx) => (
                <div
                  key={row.hash}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    padding: 10,
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: row.action === 'drop' ? 'rgba(248, 113, 113, 0.08)' : 'var(--bg-elevated)',
                    opacity: row.action === 'drop' ? 0.65 : 1,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <button
                        className="btn btn-xs btn-ghost"
                        disabled={idx === 0}
                        onClick={() => move(idx, -1)}
                        title="Move up"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        className="btn btn-xs btn-ghost"
                        disabled={idx === rows.length - 1}
                        onClick={() => move(idx, 1)}
                        title="Move down"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>

                    <select
                      value={row.action}
                      onChange={(e) => updateRow(idx, { action: e.target.value as RebaseActionType })}
                      style={{ width: 105, fontWeight: 600 }}
                    >
                      <option value="pick">pick</option>
                      <option value="reword">reword</option>
                      <option value="squash" disabled={idx === 0}>
                        squash
                      </option>
                      <option value="fixup" disabled={idx === 0}>
                        fixup
                      </option>
                      <option value="drop">drop</option>
                    </select>

                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--accent)' }}>
                      {row.shortHash}
                    </span>

                    <span style={{ flex: 1, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {row.subject}
                    </span>

                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{row.authorName}</span>
                  </div>

                  {(row.action === 'reword' || row.action === 'squash') && (
                    <input
                      type="text"
                      value={row.newMessage}
                      onChange={(e) => updateRow(idx, { newMessage: e.target.value })}
                      placeholder="New commit message..."
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: 12 }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={running || rows.length === 0}
            onClick={handleExecute}
          >
            {running ? 'Rebasing...' : 'Start Interactive Rebase'}
          </button>
        </div>
      </div>
    </div>
  );
};
