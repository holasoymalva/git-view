#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'dist-server', 'index.js');

if (!fs.existsSync(serverEntry)) {
  console.error('GitView is not built yet. Run "pnpm build" first.');
  process.exit(1);
}

const port = process.env.GIT_VIEW_PORT || '4789';
const initialRepo = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();

const child = spawn(process.execPath, [serverEntry], {
  stdio: 'inherit',
  env: {
    ...process.env,
    GIT_VIEW_PORT: port,
    GIT_VIEW_INITIAL_REPO: initialRepo,
    GIT_VIEW_SERVE_STATIC: '1',
  },
});

setTimeout(() => {
  const url = `http://127.0.0.1:${port}`;
  const platform = process.platform;
  if (platform === 'darwin') {
    spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
  } else if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
  } else {
    spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
  }
}, 600);

child.on('exit', (code) => process.exit(code ?? 0));
