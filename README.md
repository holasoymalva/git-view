# GitView — Open-Source GitKraken Alternative

**GitView** is a fast, lightweight, cross-platform (macOS, Linux, Windows), 100% open-source (MIT) Git GUI designed to give you the complete GitKraken Pro experience without subscriptions, telemetry, or Electron RAM bloat.

## Features

### Core Git Experience
- **Interactive SVG Commit Graph**: Smooth multi-lane branch visualization, merge curves, branch/tag/HEAD pills, WIP node, commit search, and rich right-click context menu.
- **Granular Staging & Diff Viewer**: Unified and Side-by-Side diff views with file, **hunk**, and **single-line** staging, unstaging, and discarding.
- **Full Branch, Remote, Stash & Tag Management**: Checkout, create, delete, merge, rebase, cherry-pick, revert, soft/mixed/hard reset, fetch/pull/push, and 1-click Undo via reflog.
- **Command Palette (`Cmd/Ctrl + K`)**: Keyboard-first fuzzy command launcher.

### Pro Features (Free & Open-Source)
- **Visual 3-Way Merge Conflict Editor**: Inspect Current vs Incoming conflict blocks side-by-side, accept Current / Incoming / Both per block, edit output directly, and save + mark resolved.
- **Visual Interactive Rebase**: Reorder commits, choose `pick`, `reword`, `squash`, `fixup`, or `drop`, edit messages inline, and run rebase with Continue/Skip/Abort controls.
- **Multiple Profiles & Accounts**: Switch Git identities (`user.name`, `user.email`, signing key) and GitHub/GitLab tokens cleanly, persisted locally in `~/.git-view/config.json`.
- **Multi-Repo Workspaces & Tabs**: Open multiple repositories in tabs simultaneously and group projects into Workspaces.
- **Git Worktrees Manager**: List, create, open in tab, and remove worktrees.

### Hosting, Workflows & Developer Tools
- **GitHub & GitLab Integration**: Auto-detects `origin` provider, lists open Pull Requests / Merge Requests and Issues, creates new PRs/MRs, and clones remote repos.
- **Git Flow Manager**: Pure-Git implementation (no external `git-flow` binary needed) for initializing and starting/finishing `feature`, `release`, and `hotfix` branches.
- **Submodules Manager**: Inspect submodule status, update (`--init --recursive`), and sync.
- **Integrated Terminal (`Ctrl + \``)**: Run Git or shell commands inside the active repository with command history and auto-refreshing graph.
- **AI Commit Message Generator**: Bring-your-own API key (OpenAI, Google Gemini, Anthropic) or run 100% locally with **Ollama** to generate Conventional Commit messages from your diff.

## Why It's Fast & Lightweight
- **No Electron / Chromium bundle**: Runs a zero-dependency Node.js HTTP backend invoking native `git` directly via `execFile`, paired with a tiny React + Vite UI (~50 MB RAM total).
- **Cross-Platform**: Uses `node:path`, `os.homedir()`, `os.tmpdir()`, and native `git` so it runs identically on **macOS, Linux, and Windows**.

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Run in development mode (API + Vite HMR)
pnpm dev

# 3. Build for production
pnpm build

# 4. Run production server (or use the CLI launcher)
pnpm start
# or: node bin/git-view.mjs /path/to/any/repo
```

Open `http://127.0.0.1:5173` (dev) or `http://127.0.0.1:4789` (production).

## Testing

```bash
pnpm typecheck
pnpm test
```

## License

MIT License — see [LICENSE](./LICENSE).
