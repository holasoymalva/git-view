import React, { useState } from 'react';
import { Columns2, Rows2, X, Plus, Minus, Undo2 } from 'lucide-react';
import type { DiffHunk, DiffLine, FileDiff } from '../types/git';

interface DiffViewerProps {
  diff: FileDiff;
  mode: 'working-unstaged' | 'working-staged' | 'commit';
  onClose: () => void;
  onPatchHunk?: (patch: string, action: 'stage' | 'unstage' | 'discard') => void;
}

function buildSingleLinePatch(fileHeader: string, hunk: DiffHunk, targetIndex: number, isStaged: boolean): string | null {
  const target = hunk.lines[targetIndex];
  if (!target || (target.type !== 'add' && target.type !== 'del')) return null;

  const patchLines: string[] = [];
  let oldCount = 0;
  let newCount = 0;

  for (let i = 0; i < hunk.lines.length; i++) {
    const l = hunk.lines[i];
    if (l.type === 'meta') continue;
    if (i === targetIndex) {
      if (l.type === 'add') {
        patchLines.push('+' + l.content);
        newCount++;
      } else {
        patchLines.push('-' + l.content);
        oldCount++;
      }
    } else if (l.type === 'context') {
      patchLines.push(' ' + l.content);
      oldCount++;
      newCount++;
    } else if (l.type === 'del') {
      // Unselected deletion stays as context when staging, omitted when unstaging
      if (!isStaged) {
        patchLines.push(' ' + l.content);
        oldCount++;
        newCount++;
      }
    } else if (l.type === 'add') {
      // Unselected addition stays as context when unstaging, omitted when staging
      if (isStaged) {
        patchLines.push(' ' + l.content);
        oldCount++;
        newCount++;
      }
    }
  }

  const header = `@@ -${hunk.oldStart},${oldCount} +${hunk.newStart},${newCount} @@`;
  return `${fileHeader}${header}\n${patchLines.join('\n')}\n`;
}

function buildSplitRows(lines: DiffLine[]) {
  const rows: Array<{ left?: DiffLine; right?: DiffLine }> = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.type === 'context' || l.type === 'meta') {
      rows.push({ left: l, right: l });
      i++;
    } else if (l.type === 'del') {
      const dels: DiffLine[] = [];
      const adds: DiffLine[] = [];
      while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++]);
      while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++]);
      const count = Math.max(dels.length, adds.length);
      for (let k = 0; k < count; k++) {
        rows.push({ left: dels[k], right: adds[k] });
      }
    } else {
      rows.push({ right: l });
      i++;
    }
  }
  return rows;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({ diff, mode, onClose, onPatchHunk }) => {
  const [splitView, setSplitView] = useState(false);

  const canPatch = mode !== 'commit' && !diff.isNew && !diff.isBinary && Boolean(onPatchHunk);

  return (
    <div className="diff-container">
      <div className="graph-toolbar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {diff.path}
          </span>
          <span style={{ fontSize: 11, color: 'var(--green)' }}>+{diff.additions}</span>
          <span style={{ fontSize: 11, color: 'var(--red)' }}>-{diff.deletions}</span>
          <span className="pill-count">
            {mode === 'working-staged' ? 'Staged' : mode === 'working-unstaged' ? 'Unstaged' : 'Commit Diff'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className={`btn btn-xs ${!splitView ? 'btn-primary' : ''}`}
            onClick={() => setSplitView(false)}
            title="Unified diff"
          >
            <Rows2 size={12} /> Unified
          </button>
          <button
            className={`btn btn-xs ${splitView ? 'btn-primary' : ''}`}
            onClick={() => setSplitView(true)}
            title="Side-by-side diff"
          >
            <Columns2 size={12} /> Split
          </button>
          <button className="btn btn-xs btn-ghost" onClick={onClose} title="Back to Commit Graph">
            <X size={14} /> Close
          </button>
        </div>
      </div>

      <div className="diff-body">
        {diff.isBinary ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
            Binary file — textual diff unavailable.
          </div>
        ) : diff.hunks.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
            No textual differences in this file.
          </div>
        ) : (
          diff.hunks.map((hunk, hIdx) => (
            <div key={hIdx}>
              <div className="diff-hunk-header">
                <span>{hunk.header}</span>
                {canPatch && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    {mode === 'working-unstaged' && (
                      <>
                        <button
                          className="btn btn-xs btn-primary"
                          onClick={() => onPatchHunk?.(hunk.rawPatch, 'stage')}
                        >
                          <Plus size={11} /> Stage Hunk
                        </button>
                        <button
                          className="btn btn-xs btn-danger"
                          onClick={() => onPatchHunk?.(hunk.rawPatch, 'discard')}
                        >
                          <Undo2 size={11} /> Discard Hunk
                        </button>
                      </>
                    )}
                    {mode === 'working-staged' && (
                      <button
                        className="btn btn-xs"
                        onClick={() => onPatchHunk?.(hunk.rawPatch, 'unstage')}
                      >
                        <Minus size={11} /> Unstage Hunk
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!splitView ? (
                <div>
                  {hunk.lines.map((line, lIdx) => (
                    <div key={lIdx} className={`diff-line ${line.type}`}>
                      <span className="diff-gutter">{line.oldLine ?? ''}</span>
                      <span className="diff-gutter">{line.newLine ?? ''}</span>
                      <span className="diff-sign">
                        {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                      </span>
                      <span className="diff-code">{line.content}</span>
                      {canPatch && (line.type === 'add' || line.type === 'del') && (
                        <button
                          className="btn btn-xs btn-ghost"
                          style={{ marginRight: 6, opacity: 0.75 }}
                          title={mode === 'working-unstaged' ? 'Stage this single line' : 'Unstage this single line'}
                          onClick={() => {
                            const patch = buildSingleLinePatch(
                              diff.fileHeader,
                              hunk,
                              lIdx,
                              mode === 'working-staged'
                            );
                            if (patch) {
                              onPatchHunk?.(patch, mode === 'working-unstaged' ? 'stage' : 'unstage');
                            }
                          }}
                        >
                          {mode === 'working-unstaged' ? '+ Line' : '- Line'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  {buildSplitRows(hunk.lines).map((row, rIdx) => (
                    <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid rgba(148,163,184,0.04)' }}>
                      <div className={`diff-line ${row.left?.type ?? ''}`} style={{ borderRight: '1px solid var(--border)' }}>
                        <span className="diff-gutter">{row.left?.oldLine ?? ''}</span>
                        <span className="diff-sign">{row.left?.type === 'del' ? '-' : ' '}</span>
                        <span className="diff-code" style={{ overflowX: 'hidden', textOverflow: 'ellipsis' }}>
                          {row.left?.content ?? ''}
                        </span>
                      </div>
                      <div className={`diff-line ${row.right?.type ?? ''}`}>
                        <span className="diff-gutter">{row.right?.newLine ?? ''}</span>
                        <span className="diff-sign">{row.right?.type === 'add' ? '+' : ' '}</span>
                        <span className="diff-code" style={{ overflowX: 'hidden', textOverflow: 'ellipsis' }}>
                          {row.right?.content ?? ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
