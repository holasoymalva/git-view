import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { ConflictFileData } from '../types/git';

interface MergeConflictEditorProps {
  conflict: ConflictFileData;
  onSaveResolved: (content: string) => Promise<void>;
  onClose: () => void;
}

type Choice = 'unresolved' | 'current' | 'incoming' | 'both';

function buildMergedOutput(raw: string, choices: Record<number, Choice>): string {
  const lines = raw.split('\n');
  const out: string[] = [];
  let i = 0;
  let blockId = 0;

  while (i < lines.length) {
    if (lines[i].startsWith('<<<<<<<')) {
      const currentLines: string[] = [];
      const incomingLines: string[] = [];
      const rawBlockLines: string[] = [lines[i]];
      let state: 'current' | 'base' | 'incoming' = 'current';
      i++;
      while (i < lines.length && !lines[i].startsWith('>>>>>>>')) {
        rawBlockLines.push(lines[i]);
        if (lines[i].startsWith('|||||||')) state = 'base';
        else if (lines[i].startsWith('=======')) state = 'incoming';
        else if (state === 'current') currentLines.push(lines[i]);
        else if (state === 'incoming') incomingLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) rawBlockLines.push(lines[i]);

      const choice = choices[blockId] ?? 'unresolved';
      if (choice === 'current') {
        out.push(...currentLines);
      } else if (choice === 'incoming') {
        out.push(...incomingLines);
      } else if (choice === 'both') {
        out.push(...currentLines, ...incomingLines);
      } else {
        out.push(...rawBlockLines);
      }
      blockId++;
      i++;
    } else {
      out.push(lines[i]);
      i++;
    }
  }

  return out.join('\n');
}

export const MergeConflictEditor: React.FC<MergeConflictEditorProps> = ({
  conflict,
  onSaveResolved,
  onClose,
}) => {
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [outputText, setOutputText] = useState(conflict.raw);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setChoices({});
    setOutputText(conflict.raw);
  }, [conflict]);

  const setChoice = (id: number, choice: Choice) => {
    const next = { ...choices, [id]: choice };
    setChoices(next);
    setOutputText(buildMergedOutput(conflict.raw, next));
  };

  const applyAll = (choice: Choice) => {
    const next: Record<number, Choice> = {};
    for (const b of conflict.blocks) next[b.id] = choice;
    setChoices(next);
    setOutputText(buildMergedOutput(conflict.raw, next));
  };

  const hasMarkersRemaining =
    outputText.includes('<<<<<<<') || outputText.includes('=======') || outputText.includes('>>>>>>>');

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveResolved(outputText);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="diff-container">
      <div className="graph-toolbar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={15} color="var(--red)" />
          <strong>3-Way Merge Conflict Editor:</strong>
          <span style={{ fontFamily: 'var(--font-mono)' }}>{conflict.path}</span>
          <span className="pill-count">{conflict.blocks.length} conflicts</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-xs" onClick={() => applyAll('current')}>
            Accept All Current
          </button>
          <button className="btn btn-xs" onClick={() => applyAll('incoming')}>
            Accept All Incoming
          </button>
          <button className="btn btn-xs" onClick={() => applyAll('both')}>
            Accept All Both
          </button>
          <button
            className="btn btn-xs btn-primary"
            disabled={saving || hasMarkersRemaining}
            onClick={handleSave}
            title={hasMarkersRemaining ? 'Resolve all conflict markers before saving' : 'Save and stage resolved file'}
          >
            <Check size={12} /> {saving ? 'Saving...' : 'Save & Mark Resolved'}
          </button>
          <button className="btn btn-xs btn-ghost" onClick={onClose}>
            <X size={13} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateRows: '1fr 1fr', minHeight: 0 }}>
        {/* Top: Conflict Blocks side-by-side (Current vs Incoming) */}
        <div style={{ overflow: 'auto', padding: 12, borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {conflict.blocks.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: 12 }}>
              No conflict markers found in working file. You can edit the output below and mark resolved.
            </div>
          ) : (
            conflict.blocks.map((block) => {
              const choice = choices[block.id] ?? 'unresolved';
              return (
                <div
                  key={block.id}
                  style={{
                    border: '1px solid var(--border-strong)',
                    borderRadius: 8,
                    overflow: 'hidden',
                    background: 'var(--bg-panel)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      background: 'var(--bg-elevated)',
                      borderBottom: '1px solid var(--border)',
                      fontSize: 12,
                    }}
                  >
                    <strong>Conflict #{block.id + 1}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className={`btn btn-xs ${choice === 'current' ? 'btn-primary' : ''}`}
                        onClick={() => setChoice(block.id, 'current')}
                      >
                        Current ({block.currentLabel})
                      </button>
                      <button
                        className={`btn btn-xs ${choice === 'incoming' ? 'btn-primary' : ''}`}
                        onClick={() => setChoice(block.id, 'incoming')}
                      >
                        Incoming ({block.incomingLabel})
                      </button>
                      <button
                        className={`btn btn-xs ${choice === 'both' ? 'btn-primary' : ''}`}
                        onClick={() => setChoice(block.id, 'both')}
                      >
                        Keep Both
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                    <div style={{ borderRight: '1px solid var(--border)', padding: 10 }}>
                      <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700, marginBottom: 4 }}>
                        Current ({block.currentLabel})
                      </div>
                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: 12, whiteSpace: 'pre-wrap' }}>
                        {block.currentContent || '(empty)'}
                      </pre>
                    </div>
                    <div style={{ padding: 10 }}>
                      <div style={{ fontSize: 11, color: 'var(--blue)', fontWeight: 700, marginBottom: 4 }}>
                        Incoming ({block.incomingLabel})
                      </div>
                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: 12, whiteSpace: 'pre-wrap' }}>
                        {block.incomingContent || '(empty)'}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom: Editable Output */}
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, padding: 12, gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <strong>Output (Editable Final File)</strong>
            {hasMarkersRemaining ? (
              <span style={{ color: 'var(--amber)' }}>Unresolved conflict markers remaining</span>
            ) : (
              <span style={{ color: 'var(--green)' }}>Clean — ready to mark resolved</span>
            )}
          </div>
          <textarea
            value={outputText}
            onChange={(e) => setOutputText(e.target.value)}
            style={{
              flex: 1,
              width: '100%',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              lineHeight: 1.5,
              resize: 'none',
            }}
          />
        </div>
      </div>
    </div>
  );
};
