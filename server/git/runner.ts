import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';

const execFileAsync = promisify(execFile);

export interface GitRunOptions {
  cwd: string;
  input?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
}

export interface GitRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export class GitError extends Error {
  public readonly exitCode: number;
  public readonly stderr: string;
  public readonly command: string;

  constructor(message: string, exitCode: number, stderr: string, command: string) {
    super(message);
    this.name = 'GitError';
    this.exitCode = exitCode;
    this.stderr = stderr;
    this.command = command;
  }
}

export async function runGit(args: string[], options: GitRunOptions): Promise<GitRunResult> {
  const { cwd, input, env, timeoutMs = 60_000 } = options;

  const mergedEnv: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
    ...env,
  };

  if (input !== undefined) {
    return new Promise((resolve, reject) => {
      const child = spawn('git', args, {
        cwd,
        env: mergedEnv,
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGTERM');
      }, timeoutMs);

      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(new GitError(err.message, 1, err.message, `git ${args.join(' ')}`));
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) {
          reject(new GitError('Git command timed out', 124, stderr, `git ${args.join(' ')}`));
          return;
        }
        const exitCode = code ?? 0;
        if (exitCode !== 0) {
          reject(
            new GitError(
              stderr.trim() || `git ${args[0]} failed with code ${exitCode}`,
              exitCode,
              stderr,
              `git ${args.join(' ')}`
            )
          );
          return;
        }
        resolve({ stdout, stderr, exitCode });
      });

      child.stdin.write(input);
      child.stdin.end();
    });
  }

  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd,
      env: mergedEnv,
      maxBuffer: 32 * 1024 * 1024,
      timeout: timeoutMs,
      windowsHide: true,
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { code?: number | string; stderr?: string; stdout?: string; message?: string };
    const exitCode = typeof e.code === 'number' ? e.code : 1;
    const stderr = e.stderr ?? e.message ?? 'Unknown git error';
    throw new GitError(stderr.trim() || e.message || 'Git command failed', exitCode, stderr, `git ${args.join(' ')}`);
  }
}

export async function resolveRepoRoot(inputPath: string): Promise<string> {
  const resolved = path.resolve(inputPath);
  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new GitError(`Directory does not exist: ${resolved}`, 1, '', 'stat');
  }
  const { stdout } = await runGit(['rev-parse', '--show-toplevel'], { cwd: resolved });
  return path.normalize(stdout.trim());
}

export async function isGitRepo(inputPath: string): Promise<boolean> {
  try {
    await resolveRepoRoot(inputPath);
    return true;
  } catch {
    return false;
  }
}
