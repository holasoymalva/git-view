import React, { useState } from 'react';
import { Workflow, X } from 'lucide-react';
import type { GitFlowConfig } from '../types/git';

interface GitFlowModalProps {
  config: GitFlowConfig;
  onInit: (cfg: Partial<GitFlowConfig>) => Promise<void>;
  onRunAction: (kind: 'feature' | 'release' | 'hotfix', action: 'start' | 'finish', name: string) => Promise<void>;
  onClose: () => void;
}

export const GitFlowModal: React.FC<GitFlowModalProps> = ({ config, onInit, onRunAction, onClose }) => {
  const [mainBranch, setMainBranch] = useState(config.mainBranch);
  const [developBranch, setDevelopBranch] = useState(config.developBranch);
  const [featurePrefix, setFeaturePrefix] = useState(config.featurePrefix);
  const [releasePrefix, setReleasePrefix] = useState(config.releasePrefix);
  const [hotfixPrefix, setHotfixPrefix] = useState(config.hotfixPrefix);

  const [kind, setKind] = useState<'feature' | 'release' | 'hotfix'>('feature');
  const [action, setAction] = useState<'start' | 'finish'>('start');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(520px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Workflow size={16} color="var(--accent)" /> Git Flow Manager
          </span>
          <button className="btn btn-xs btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {!config.initialized ? (
            <>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Initialize Git Flow conventions directly in this repository (no external git-flow binary required).
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Production Branch</span>
                  <input value={mainBranch} onChange={(e) => setMainBranch(e.target.value)} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Development Branch</span>
                  <input value={developBranch} onChange={(e) => setDevelopBranch(e.target.value)} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Feature Prefix</span>
                  <input value={featurePrefix} onChange={(e) => setFeaturePrefix(e.target.value)} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Release Prefix</span>
                  <input value={releasePrefix} onChange={(e) => setReleasePrefix(e.target.value)} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Hotfix Prefix</span>
                  <input value={hotfixPrefix} onChange={(e) => setHotfixPrefix(e.target.value)} />
                </label>
              </div>
              <div>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onInit({ mainBranch, developBranch, featurePrefix, releasePrefix, hotfixPrefix });
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Initialize Git Flow
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Configured: <code>{config.mainBranch}</code> / <code>{config.developBranch}</code>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Flow Type</span>
                  <select value={kind} onChange={(e) => setKind(e.target.value as 'feature' | 'release' | 'hotfix')}>
                    <option value="feature">Feature ({config.featurePrefix})</option>
                    <option value="release">Release ({config.releasePrefix})</option>
                    <option value="hotfix">Hotfix ({config.hotfixPrefix})</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11 }}>Action</span>
                  <select value={action} onChange={(e) => setAction(e.target.value as 'start' | 'finish')}>
                    <option value="start">Start</option>
                    <option value="finish">Finish &amp; Merge</option>
                  </select>
                </label>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11 }}>Name (e.g. user-auth or 1.2.0)</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="my-feature" />
              </label>
              <div>
                <button
                  className="btn btn-primary"
                  disabled={busy || !name.trim()}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onRunAction(kind, action, name.trim());
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? 'Running...' : `${action === 'start' ? 'Start' : 'Finish'} ${kind}`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
