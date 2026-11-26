import React, { useState } from 'react';
import { FolderKanban, Plus, Sparkles, Trash2, User, X } from 'lucide-react';
import type { AppConfig, UserProfile, WorkspaceEntry } from '../types/git';

interface SettingsModalProps {
  config: AppConfig;
  activeRepoPath: string | null;
  onSaveConfig: (cfg: AppConfig) => Promise<void>;
  onApplyProfileToRepo: (profile: UserProfile) => Promise<void>;
  onOpenWorkspace: (ws: WorkspaceEntry) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  activeRepoPath,
  onSaveConfig,
  onApplyProfileToRepo,
  onOpenWorkspace,
  onClose,
}) => {
  const [tab, setTab] = useState<'profiles' | 'workspaces' | 'ai'>('profiles');
  const [draft, setDraft] = useState<AppConfig>(() => structuredClone(config));
  const [saving, setSaving] = useState(false);

  const selectedProfile = draft.profiles.find((p) => p.id === draft.activeProfileId) ?? draft.profiles[0];

  const updateProfile = (id: string, patch: Partial<UserProfile>) => {
    setDraft((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const addProfile = () => {
    const id = `profile-${Date.now()}`;
    setDraft((prev) => ({
      ...prev,
      activeProfileId: id,
      profiles: [
        ...prev.profiles,
        { id, name: 'Work Profile', gitName: '', gitEmail: '', gitlabUrl: 'https://gitlab.com' },
      ],
    }));
  };

  const deleteProfile = (id: string) => {
    if (draft.profiles.length <= 1) return;
    const remaining = draft.profiles.filter((p) => p.id !== id);
    setDraft((prev) => ({
      ...prev,
      profiles: remaining,
      activeProfileId: remaining[0].id,
    }));
  };

  const addWorkspace = () => {
    const id = `ws-${Date.now()}`;
    setDraft((prev) => ({
      ...prev,
      workspaces: [
        ...prev.workspaces,
        {
          id,
          name: 'New Workspace',
          description: '',
          repos: activeRepoPath ? [activeRepoPath] : [],
        },
      ],
    }));
  };

  const updateWorkspace = (id: string, patch: Partial<WorkspaceEntry>) => {
    setDraft((prev) => ({
      ...prev,
      workspaces: prev.workspaces.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  };

  const deleteWorkspace = (id: string) => {
    setDraft((prev) => ({ ...prev, workspaces: prev.workspaces.filter((w) => w.id !== id) }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConfig(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(820px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Settings — Profiles, Workspaces &amp; AI</span>
          <button className="btn btn-xs btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '0 18px', gap: 6, background: 'var(--bg-elevated)' }}>
          <button
            className={`btn btn-ghost ${tab === 'profiles' ? 'btn-primary' : ''}`}
            style={{ borderRadius: '6px 6px 0 0', marginTop: 6 }}
            onClick={() => setTab('profiles')}
          >
            <User size={13} /> Profiles &amp; Tokens
          </button>
          <button
            className={`btn btn-ghost ${tab === 'workspaces' ? 'btn-primary' : ''}`}
            style={{ borderRadius: '6px 6px 0 0', marginTop: 6 }}
            onClick={() => setTab('workspaces')}
          >
            <FolderKanban size={13} /> Multi-Repo Workspaces
          </button>
          <button
            className={`btn btn-ghost ${tab === 'ai' ? 'btn-primary' : ''}`}
            style={{ borderRadius: '6px 6px 0 0', marginTop: 6 }}
            onClick={() => setTab('ai')}
          >
            <Sparkles size={13} /> AI Commit Messages
          </button>
        </div>

        <div className="modal-body">
          {tab === 'profiles' && selectedProfile && (
            <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {draft.profiles.map((p) => (
                  <div
                    key={p.id}
                    className={`sidebar-item ${p.id === draft.activeProfileId ? 'current' : ''}`}
                    onClick={() => setDraft((prev) => ({ ...prev, activeProfileId: p.id }))}
                  >
                    <span>{p.name}</span>
                    {draft.profiles.length > 1 && (
                      <button
                        className="btn btn-xs btn-ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteProfile(p.id);
                        }}
                      >
                        <Trash2 size={11} color="var(--red)" />
                      </button>
                    )}
                  </div>
                ))}
                <button className="btn btn-xs" onClick={addProfile}>
                  <Plus size={12} /> Add Profile
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Profile Name</span>
                  <input
                    value={selectedProfile.name}
                    onChange={(e) => updateProfile(selectedProfile.id, { name: e.target.value })}
                  />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Git user.name</span>
                    <input
                      value={selectedProfile.gitName}
                      onChange={(e) => updateProfile(selectedProfile.id, { gitName: e.target.value })}
                      placeholder="Jane Doe"
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Git user.email</span>
                    <input
                      value={selectedProfile.gitEmail}
                      onChange={(e) => updateProfile(selectedProfile.id, { gitEmail: e.target.value })}
                      placeholder="jane@company.com"
                    />
                  </label>
                </div>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>GPG / SSH Signing Key (optional)</span>
                  <input
                    value={selectedProfile.signingKey ?? ''}
                    onChange={(e) => updateProfile(selectedProfile.id, { signingKey: e.target.value })}
                    placeholder="Key ID or ~/.ssh/id_ed25519.pub"
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>GitHub Personal Access Token</span>
                  <input
                    type="password"
                    value={selectedProfile.githubToken ?? ''}
                    onChange={(e) => updateProfile(selectedProfile.id, { githubToken: e.target.value })}
                    placeholder="ghp_... (for private repos, PRs & Issues)"
                  />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>GitLab Personal Access Token</span>
                    <input
                      type="password"
                      value={selectedProfile.gitlabToken ?? ''}
                      onChange={(e) => updateProfile(selectedProfile.id, { gitlabToken: e.target.value })}
                      placeholder="glpat-..."
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>GitLab Instance URL</span>
                    <input
                      value={selectedProfile.gitlabUrl ?? 'https://gitlab.com'}
                      onChange={(e) => updateProfile(selectedProfile.id, { gitlabUrl: e.target.value })}
                    />
                  </label>
                </div>

                {activeRepoPath && (
                  <div style={{ paddingTop: 6 }}>
                    <button className="btn" onClick={() => onApplyProfileToRepo(selectedProfile)}>
                      Apply Git Identity to Current Repo
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'workspaces' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Group multiple repositories into a Workspace and open all of them in tabs at once.
                </span>
                <button className="btn btn-primary btn-xs" onClick={addWorkspace}>
                  <Plus size={12} /> New Workspace
                </button>
              </div>

              {draft.workspaces.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  No workspaces yet. Create one to manage multi-repo projects effortlessly.
                </div>
              ) : (
                draft.workspaces.map((ws) => (
                  <div
                    key={ws.id}
                    style={{
                      padding: 12,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        value={ws.name}
                        onChange={(e) => updateWorkspace(ws.id, { name: e.target.value })}
                        style={{ flex: 1, fontWeight: 600 }}
                      />
                      <button
                        className="btn btn-xs btn-primary"
                        onClick={() => {
                          onOpenWorkspace(ws);
                          onClose();
                        }}
                      >
                        Open All ({ws.repos.length})
                      </button>
                      <button className="btn btn-xs btn-danger" onClick={() => deleteWorkspace(ws.id)}>
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={ws.repos.join('\n')}
                      onChange={(e) =>
                        updateWorkspace(ws.id, {
                          repos: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="One absolute repository path per line..."
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: 12 }}
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'ai' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Bring your own API key or run 100% locally and privately with Ollama.
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>AI Provider</span>
                <select
                  value={draft.ai.provider}
                  onChange={(e) => {
                    const provider = e.target.value as AppConfig['ai']['provider'];
                    const defaultModels: Record<string, string> = {
                      ollama: 'llama3.2',
                      openai: 'gpt-4o-mini',
                      gemini: 'gemini-2.5-flash',
                      anthropic: 'claude-3-5-haiku-latest',
                    };
                    setDraft((prev) => ({
                      ...prev,
                      ai: { ...prev.ai, provider, model: defaultModels[provider] },
                    }));
                  }}
                >
                  <option value="ollama">Ollama (Local / Free / Private)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI (or OpenAI-compatible)</option>
                  <option value="anthropic">Anthropic Claude</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Model</span>
                <input
                  value={draft.ai.model}
                  onChange={(e) => setDraft((prev) => ({ ...prev, ai: { ...prev.ai, model: e.target.value } }))}
                />
              </label>

              {draft.ai.provider !== 'ollama' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>API Key</span>
                  <input
                    type="password"
                    value={draft.ai.apiKey ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, ai: { ...prev.ai, apiKey: e.target.value } }))}
                    placeholder="Stored locally in ~/.git-view/config.json"
                  />
                </label>
              )}

              {(draft.ai.provider === 'ollama' || draft.ai.provider === 'openai') && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Base URL</span>
                  <input
                    value={draft.ai.baseUrl ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, ai: { ...prev.ai, baseUrl: e.target.value } }))}
                    placeholder={draft.ai.provider === 'ollama' ? 'http://127.0.0.1:11434' : 'https://api.openai.com/v1'}
                  />
                </label>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
};
