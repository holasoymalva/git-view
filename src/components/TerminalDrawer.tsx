import React, { useRef, useState } from 'react';
import { Terminal, Trash2, X } from 'lucide-react';
import { api } from '../api/client';

interface TerminalDrawerProps {
  repoPath: string;
  onRefreshRepo: () => void;
  onClose: () => void;
}

interface TermEntry {
  id: number;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export const TerminalDrawer: React.FC<TerminalDrawerProps> = ({ repoPath, onRefreshRepo, onClose }) => {
  const [input, setInput] = useState('');
  const [entries, setEntries] = useState<TermEntry[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [running, setRunning] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const runCmd = async (rawCmd: string) => {
    const cmd = rawCmd.trim();
    if (!cmd || running) return;
    setRunning(true);
    setInput('');
    setHistory((prev) => [cmd, ...prev.slice(0, 49)]);
    setHistIdx(-1);

    try {
      const res = await api.execTerminal(repoPath, cmd);
      setEntries((prev) => [...prev, { id: Date.now(), command: cmd, ...res }]);
      if (cmd.startsWith('git ')) {
        onRefreshRepo();
      }
      setTimeout(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
      }, 20);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="terminal-drawer">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '5px 12px',
          background: '#11161f',
          borderBottom: '1px solid var(--border)',
          fontFamily: 'var(--font-sans)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <Terminal size={13} color="var(--accent)" />
          <strong>Integrated Terminal</strong>
          <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{repoPath}</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-xs btn-ghost" onClick={() => runCmd('git status -sb')}>
            git status
          </button>
          <button className="btn btn-xs btn-ghost" onClick={() => runCmd('git log --oneline -n 10')}>
            git log
          </button>
          <button className="btn btn-xs btn-ghost" onClick={() => setEntries([])} title="Clear">
            <Trash2 size={12} />
          </button>
          <button className="btn btn-xs btn-ghost" onClick={onClose} title="Close terminal">
            <X size={13} />
          </button>
        </div>
      </div>

      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '8px 12px' }}>
        {entries.length === 0 && (
          <div style={{ color: '#64748b' }}>
            Type any git or shell command and press Enter. Git commands automatically refresh the graph.
          </div>
        )}
        {entries.map((e) => (
          <div key={e.id} style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#00d4aa' }}>
              <span>$ {e.command}</span>
              <span style={{ fontSize: 10, color: e.exitCode === 0 ? '#64748b' : '#f87171' }}>
                exit {e.exitCode} ({e.durationMs}ms)
              </span>
            </div>
            {e.stdout && <pre style={{ margin: '3px 0 0', whiteSpace: 'pre-wrap', color: '#e2e8f0' }}>{e.stdout}</pre>}
            {e.stderr && <pre style={{ margin: '3px 0 0', whiteSpace: 'pre-wrap', color: '#fca5a5' }}>{e.stderr}</pre>}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderTop: '1px solid #1e293b' }}>
        <span style={{ color: '#00d4aa', fontWeight: 700 }}>$</span>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={running}
          placeholder={running ? 'Running...' : 'Enter command (e.g. git status, git log --graph)...'}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runCmd(input);
            else if (e.key === 'ArrowUp' && history.length > 0) {
              e.preventDefault();
              const next = Math.min(histIdx + 1, history.length - 1);
              setHistIdx(next);
              setInput(history[next]);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const next = histIdx - 1;
              setHistIdx(next);
              setInput(next >= 0 ? history[next] : '');
            }
          }}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            color: '#f8fafc',
            fontFamily: 'var(--font-mono)',
            padding: 2,
          }}
        />
      </div>
    </div>
  );
};
