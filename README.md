<div align="center">

# GitView

**A fast, lightweight, cross-platform, 100% open-source alternative to GitKraken Pro.**

[![License: MIT](https://img.shields.io/badge/License-MIT-00d4aa.svg?style=flat-square)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Platforms](https://img.shields.io/badge/Platforms-macOS%20%7C%20Linux%20%7C%20Windows-64748b?style=flat-square)](#quick-start)

*Interactive SVG commit graph · Hunk & line-level staging · Visual 3-way merge conflict editor · Visual interactive rebase · Multi-repo Workspaces & Profiles · GitHub & GitLab PRs/Issues · Git Worktrees · Git Flow · Local & Cloud AI Commit Messages*

---

</div>

## Why GitView?

Modern Git GUIs are often either locked behind expensive subscriptions or bundled with heavy Electron runtimes consuming 400+ MB of RAM.

**GitView** gives you the full visual GitKraken Pro workflow with:
- **Zero subscriptions, zero paywalls, zero telemetry** — 100% MIT open-source.
- **Native Git speed & minimal footprint** — zero-dependency Node.js backend invoking native `git` directly via `execFile`, paired with a tiny React + Vite UI (~93 KB gzipped, ~50 MB RAM).
- **True cross-platform support** — runs identically on **macOS, Linux, and Windows**.
- **Local-first & private** — profiles, tokens, and workspaces are stored locally in `~/.git-view/config.json`.

---

## Feature Comparison

| Feature | GitKraken Free | GitKraken Pro (Paid) | **GitView (MIT)** |
| :--- | :---: | :---: | :---: |
| Interactive Commit Graph & Search | ✅ | ✅ | ✅ |
| File, Hunk & Single-Line Staging | ✅ | ✅ | ✅ |
| Unified & Side-by-Side Diff Viewer | ✅ | ✅ | ✅ |
| Private Repositories | ❌ | ✅ | ✅ |
| Visual 3-Way Merge Conflict Editor | ❌ | ✅ | ✅ |
| Visual Interactive Rebase (`pick`/`reword`/`squash`/`fixup`/`drop`) | ✅ | ✅ | ✅ |
| Multiple Profiles & Identities | ❌ | ✅ | ✅ |
| Multi-Repo Workspaces & Tabs | Limited | ✅ | ✅ |
| Git Worktrees Manager | ✅ | ✅ | ✅ |
| GitHub & GitLab PRs / Merge Requests / Issues | Limited | ✅ | ✅ |
| Git Flow & Submodules Manager | ✅ | ✅ | ✅ |
| Integrated Terminal | ✅ | ✅ | ✅ |
| AI Commit Messages (Ollama local, OpenAI, Gemini, Anthropic) | Limited | ✅ | ✅ |
| Zero Electron Bloat (~50 MB RAM) | ❌ | ❌ | ✅ |

---

## Architecture

GitView separates a zero-dependency local HTTP + Git engine from a fast single-page UI, avoiding Electron overhead while remaining ready for native webview packaging (e.g., Tauri v2).

```mermaid
flowchart LR
    UI["React 19 + TypeScript + Vite UI\n(Commit Graph · Diff · 3-Way Merge · Rebase)"]
    API["Zero-Dependency Node.js HTTP API\n(server/index.ts)"]
    GIT["Native Git CLI\n(execFile — no shell injection)"]
    HOST["GitHub / GitLab REST APIs"]
    AI["AI Providers\n(Ollama Local · OpenAI · Gemini · Anthropic)"]
    CFG["Local Config\n(~/.git-view/config.json)"]

    UI <-->|JSON / HTTP| API
    API <--> GIT
    API <--> HOST
    API <--> AI
    API <--> CFG
```

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20.0.0`
- **Git** installed and available in `PATH`
- **pnpm** (recommended) or `npm`

### 1. Clone & Install

```bash
git clone https://github.com/your-org/git-view.git
cd git-view
pnpm install
```

### 2. Run in Development Mode

Starts both the backend API (`http://127.0.0.1:4789`) and the Vite dev server (`http://127.0.0.1:5173`) with hot reload:

```bash
pnpm dev
```

Open **`http://127.0.0.1:5173`** in your browser.

### 3. Build & Run in Production (CLI Launcher)

```bash
pnpm build
node bin/git-view.mjs /path/to/any/git-repository
```

The CLI launcher starts the local server on port `4789` (configurable via `GIT_VIEW_PORT`) and automatically opens GitView in your default browser on macOS, Linux, or Windows.

---

## Configuration

All user settings are stored locally in **`~/.git-view/config.json`** and can be managed directly inside **Settings**:

- **Profiles & Identities**: Create multiple profiles (e.g. *Personal*, *Work*) with separate `user.name`, `user.email`, GPG/SSH signing keys, and GitHub/GitLab Personal Access Tokens. Apply any profile to the active repo with one click.
- **Multi-Repo Workspaces**: Group related repositories into a Workspace and open all of them in tabs simultaneously.
- **GitHub & GitLab Integration**: Auto-detects the hosting provider from your `origin` remote (SSH or HTTPS). Add a Personal Access Token in Profile Settings (or export `GITHUB_TOKEN` / `GITLAB_TOKEN`) to list/create PRs/MRs and browse Issues.
- **AI Commit Message Generator**: Choose your preferred provider in **Settings → AI Commit Messages**:
  - **Ollama** (100% local, free, private — default `http://127.0.0.1:11434`)
  - **Google Gemini** (`GEMINI_API_KEY`)
  - **OpenAI / OpenAI-compatible** (`OPENAI_API_KEY`)
  - **Anthropic Claude** (`ANTHROPIC_API_KEY`)

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Cmd / Ctrl + K` | Open Command Palette |
| `Cmd / Ctrl + \`` | Toggle Integrated Terminal |
| `Cmd / Ctrl + Enter` | Commit staged changes (when focused in commit message box) |
| `Right-click` on commit | Open commit context menu (branch, tag, interactive rebase, merge, cherry-pick, revert, reset) |
| `Double-click` on branch | Checkout branch |

---

## Project Structure

```text
git-view/
├── bin/
│   └── git-view.mjs            # Cross-platform CLI launcher (macOS/Linux/Windows)
├── server/
│   ├── index.ts                # Zero-dependency Node.js HTTP REST API & static server
│   ├── terminal.ts             # Cross-platform repo-scoped terminal executor
│   ├── git/
│   │   ├── runner.ts           # Safe execFile('git') runner & repo resolver
│   │   ├── graph.ts            # Commit graph parser & deterministic lane layout engine
│   │   ├── status.ts           # Working tree status, structured unified diff & commit details
│   │   ├── operations.ts       # Stage, hunk patch, commit, branch, merge, rebase, stash, tag, undo
│   │   └── pro.ts              # 3-way conflict parser, interactive rebase, worktrees, Git Flow, submodules
│   └── integrations/
│       ├── hosting.ts          # GitHub & GitLab REST API client
│       └── ai.ts               # Ollama, OpenAI, Gemini & Anthropic commit generator
├── src/
│   ├── App.tsx                 # Main workspace shell & multi-repo tab manager
│   ├── api/client.ts           # Typed frontend API client
│   ├── styles/theme.css        # Dark & Light theme design system
│   └── components/             # CommitGraph, DiffViewer, MergeConflictEditor, InteractiveRebaseModal, etc.
└── tests/
    └── git-engine.test.mjs     # End-to-end Git engine integration test suite
```

---

## Scripts & Testing

```bash
pnpm dev        # Run API + Vite frontend in development mode
pnpm build      # Build production frontend (dist/) and backend (dist-server/)
pnpm start      # Start production server
pnpm typecheck  # Run TypeScript checks for both frontend and backend
pnpm test       # Run end-to-end Git engine integration tests
```

---

## Security & Privacy

- Git commands are executed with `child_process.execFile('git', args)` rather than interpolated shell strings to prevent command injection.
- The local server binds to `127.0.0.1` by default (loopback only).
- No analytics, tracking, or external calls are made unless you explicitly use GitHub/GitLab or a cloud AI provider.

---

## Contributing

Contributions, bug reports, and feature requests are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a Pull Request.

---

## License

Distributed under the **MIT License**. See [LICENSE](./LICENSE) for full details.
