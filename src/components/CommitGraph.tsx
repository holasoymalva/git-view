import React, { useState } from 'react';
import {
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  Tag,
  Search,
  Copy,
  RotateCcw,
  GitPullRequest,
  Layers,
  CornerDownRight,
  RefreshCw,
} from 'lucide-react';
import type { CommitNode, RepoStatus } from '../types/git';

const LANE_COLORS = [
  '#00d4aa', // Teal (GitKraken signature)
  '#38bdf8', // Sky
  '#a78bfa', // Violet
  '#f59e0b', // Amber
  '#f472b6', // Pink
  '#34d399', // Emerald
  '#fb7185', // Rose
  '#60a5fa', // Blue
];

const ROW_HEIGHT = 32;
const LANE_WIDTH = 18;
const GRAPH_PAD_LEFT = 14;

interface CommitGraphProps {
  commits: CommitNode[];
  maxLanes: number;
  status: RepoStatus;
  selectedCommitHash: string | 'WIP';
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectCommit: (hash: string | 'WIP') => void;
  onAction: (action: string, commit: CommitNode) => void;
}

export const CommitGraph: React.FC<CommitGraphProps> = ({
  commits,
  maxLanes,
  status,
  selectedCommitHash,
  searchQuery,
  onSearchChange,
  onSelectCommit,
  onAction,
}) => {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; commit: CommitNode } | null>(null);

  const graphWidth = Math.max(72, GRAPH_PAD_LEFT * 2 + Math.max(maxLanes, 1) * LANE_WIDTH);
  const totalChanges = status.stagedCount + status.unstagedCount + status.conflictCount;

  const laneX = (lane: number) => GRAPH_PAD_LEFT + lane * LANE_WIDTH;

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
      onClick={() => contextMenu && setContextMenu(null)}
    >
      <div className="graph-toolbar">
        <div style={{ position: 'relative', flex: 1, maxWidth: 360 }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            placeholder="Filter commits by message, author or SHA..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{ width: '100%', paddingLeft: 28, height: 28, fontSize: 12 }}
          />
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{commits.length} commits</span>
      </div>

      <div className="graph-scroll">
        {/* WIP / Working Tree Row */}
        <div
          className={`graph-row wip-row ${selectedCommitHash === 'WIP' ? 'selected' : ''}`}
          onClick={() => onSelectCommit('WIP')}
        >
          <svg width={graphWidth} height={ROW_HEIGHT} style={{ flexShrink: 0 }}>
            <line
              x1={laneX(0)}
              y1={ROW_HEIGHT / 2}
              x2={laneX(0)}
              y2={ROW_HEIGHT}
              stroke="#f59e0b"
              strokeWidth={2}
              strokeDasharray="3 3"
            />
            <circle
              cx={laneX(0)}
              cy={ROW_HEIGHT / 2}
              r={5.5}
              fill="var(--bg-app)"
              stroke="#f59e0b"
              strokeWidth={2.5}
            />
          </svg>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <span className="ref-pill tag">WIP</span>
            <span style={{ fontWeight: 600, color: 'var(--amber)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {totalChanges > 0
                ? `Working Tree — ${status.stagedCount} staged, ${status.unstagedCount} modified${status.conflictCount ? `, ${status.conflictCount} conflicts` : ''}`
                : 'Working Tree clean (ready to stage & commit)'}
            </span>
          </div>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 12 }}>{status.branch}</span>
        </div>

        {/* Commit Rows */}
        {commits.map((commit) => {
          const color = LANE_COLORS[commit.colorIndex % LANE_COLORS.length];
          const cy = ROW_HEIGHT / 2;
          const cx = laneX(commit.lane);
          const isSelected = selectedCommitHash === commit.hash;

          return (
            <div
              key={commit.hash}
              className={`graph-row ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectCommit(commit.hash)}
              onContextMenu={(e) => {
                e.preventDefault();
                onSelectCommit(commit.hash);
                setContextMenu({ x: e.clientX, y: e.clientY, commit });
              }}
            >
              <svg width={graphWidth} height={ROW_HEIGHT} style={{ flexShrink: 0, overflow: 'visible' }}>
                {/* Passing active lanes */}
                {commit.activeLanes.map((al) => {
                  const x = laneX(al.lane);
                  const stroke = LANE_COLORS[al.colorIndex % LANE_COLORS.length];
                  if (al.lane === commit.lane) {
                    return <line key={`in-${al.lane}`} x1={x} y1={0} x2={x} y2={cy} stroke={stroke} strokeWidth={2} />;
                  }
                  return <line key={`pass-${al.lane}`} x1={x} y1={0} x2={x} y2={ROW_HEIGHT} stroke={stroke} strokeWidth={2} opacity={0.85} />;
                })}

                {/* Edges from this commit down to parent lanes */}
                {commit.edgesToParents.map((edge, idx) => {
                  const x1 = laneX(edge.fromLane);
                  const x2 = laneX(edge.toLane);
                  const stroke = LANE_COLORS[edge.colorIndex % LANE_COLORS.length];
                  if (x1 === x2) {
                    return <line key={`e-${idx}`} x1={x1} y1={cy} x2={x2} y2={ROW_HEIGHT} stroke={stroke} strokeWidth={2} />;
                  }
                  const d = `M ${x1} ${cy} C ${x1} ${ROW_HEIGHT}, ${x2} ${cy}, ${x2} ${ROW_HEIGHT}`;
                  return <path key={`e-${idx}`} d={d} fill="none" stroke={stroke} strokeWidth={2} />;
                })}

                {/* Commit dot */}
                {commit.parents.length > 1 ? (
                  <circle cx={cx} cy={cy} r={5} fill="var(--bg-app)" stroke={color} strokeWidth={2.4} />
                ) : (
                  <circle cx={cx} cy={cy} r={4.2} fill={color} stroke="var(--bg-app)" strokeWidth={1.5} />
                )}
              </svg>

              {/* Refs + Subject */}
              <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, overflow: 'hidden' }}>
                {commit.refs.map((r, i) => (
                  <span
                    key={`${r.type}-${r.name}-${i}`}
                    className={`ref-pill ${r.isCurrent ? 'current' : r.type}`}
                    title={r.name}
                  >
                    {r.type === 'tag' ? <Tag size={10} /> : <GitBranch size={10} />}
                    {r.name}
                  </span>
                ))}
                <span
                  style={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    color: 'var(--text-primary)',
                    fontWeight: commit.refs.some((r) => r.isCurrent) ? 600 : 400,
                  }}
                >
                  {commit.subject}
                </span>
              </div>

              {/* Meta: Author, Date, Short SHA */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  marginLeft: 12,
                  flexShrink: 0,
                  fontSize: 11,
                  color: 'var(--text-muted)',
                }}
              >
                <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {commit.authorName}
                </span>
                <span style={{ width: 88, textAlign: 'right', whiteSpace: 'nowrap' }}>{commit.relativeDate}</span>
                <span style={{ fontFamily: 'var(--font-mono)', width: 58, textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {commit.shortHash}
                </span>
              </div>
            </div>
          );
        })}

        {commits.length === 0 && (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
            No commits found. Stage files in the Working Tree and create your first commit!
          </div>
        )}
      </div>

      {/* Commit Context Menu */}
      {contextMenu && (
        <div
          className="context-menu"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 230),
            top: Math.min(contextMenu.y, window.innerHeight - 360),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {contextMenu.commit.shortHash} — {contextMenu.commit.subject.slice(0, 26)}
          </div>
          <div className="context-menu-sep" />
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('create-branch', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <GitBranch size={13} /> Create branch here
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('checkout', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <CornerDownRight size={13} /> Checkout commit (detached)
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('create-tag', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <Tag size={13} /> Create tag here
          </button>
          <div className="context-menu-sep" />
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('interactive-rebase', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <Layers size={13} /> Interactive Rebase from here...
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('rebase-onto', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <GitPullRequest size={13} /> Rebase current branch onto this
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('merge', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <GitMerge size={13} /> Merge commit into current
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('cherry-pick', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <GitCommitHorizontal size={13} /> Cherry-pick commit
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('revert', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <RotateCcw size={13} /> Revert commit
          </button>
          <div className="context-menu-sep" />
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('reset-soft', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <RefreshCw size={13} /> Reset Soft to here
          </button>
          <button
            className="context-menu-item"
            onClick={() => {
              onAction('reset-mixed', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <RefreshCw size={13} /> Reset Mixed to here
          </button>
          <button
            className="context-menu-item danger"
            onClick={() => {
              onAction('reset-hard', contextMenu.commit);
              setContextMenu(null);
            }}
          >
            <RefreshCw size={13} /> Reset Hard to here
          </button>
          <div className="context-menu-sep" />
          <button
            className="context-menu-item"
            onClick={() => {
              navigator.clipboard?.writeText(contextMenu.commit.hash);
              setContextMenu(null);
            }}
          >
            <Copy size={13} /> Copy full SHA
          </button>
        </div>
      )}
    </div>
  );
};
