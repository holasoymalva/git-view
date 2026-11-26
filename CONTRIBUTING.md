# Contributing to GitView

Thank you for your interest in contributing to **GitView**! Every contribution—bug reports, feature ideas, documentation improvements, and pull requests—helps make open-source Git tooling better for everyone.

## Development Setup

```bash
git clone https://github.com/your-org/git-view.git
cd git-view
pnpm install
pnpm dev
```

## Guidelines

1. **Fork & Branch**: Create a descriptive branch from `main` (e.g. `feat/commit-graph-zoom` or `fix/windows-path-handling`).
2. **Keep it Lightweight & Cross-Platform**:
   - Avoid adding heavy runtime dependencies when Node.js built-ins or native web APIs suffice.
   - Use `node:path`, `os.homedir()`, `os.tmpdir()`, and `execFile('git', ...)` so features work identically on macOS, Linux, and Windows.
3. **Typecheck & Test Before Opening a PR**:
   ```bash
   pnpm typecheck
   pnpm build
   pnpm test
   ```
4. **Conventional Commits**: Please use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`).

## Reporting Issues

When filing a bug report, please include:
- OS and version (macOS, Linux distro, or Windows)
- Node.js (`node -v`) and Git (`git --version`) versions
- Steps to reproduce and any error output
