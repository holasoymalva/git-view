import { spawn } from 'node:child_process';

export interface TerminalExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export function executeTerminalCommand(cwd: string, command: string, timeoutMs = 30_000): Promise<TerminalExecResult> {
  const start = Date.now();
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    const shell = isWin ? process.env.COMSPEC || 'cmd.exe' : process.env.SHELL || '/bin/sh';
    const shellArgs = isWin ? ['/d', '/s', '/c', command] : ['-c', command];

    const child = spawn(shell, shellArgs, {
      cwd,
      env: { ...process.env, FORCE_COLOR: '0', GIT_PAGER: 'cat' },
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    const MAX_BYTES = 512 * 1024;

    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      stderr += '\n[Process timed out]\n';
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk: string) => {
      if (stdout.length < MAX_BYTES) stdout += chunk;
    });

    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < MAX_BYTES) stderr += chunk;
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr: stderr + err.message,
        exitCode: 1,
        durationMs: Date.now() - start,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        exitCode: code ?? 0,
        durationMs: Date.now() - start,
      });
    });
  });
}
