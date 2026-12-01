// bin/my-browser's own decisions, before it starts a browser: which profile, where
// it lives, where recordings go. `where` prints them without creating anything.

import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const bin = path.join(import.meta.dir, '..', 'bin', 'my-browser');
const temps: string[] = [];

afterAll(() => {
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
});

function tempDir() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'my-browser-test-')));
  temps.push(dir);
  return dir;
}

function run(cwd: string, args: string[], env: Record<string, string> = {}) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MY_BROWSER_')));
  const result = Bun.spawnSync([bin, ...args], { cwd, env: { ...clean, ...env } });
  return { code: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() };
}

function where(cwd: string, args: string[] = [], env: Record<string, string> = {}) {
  const { code, out, err } = run(cwd, [...args, 'where'], env);
  expect(err).toBe('');
  expect(code).toBe(0);
  return Object.fromEntries(
    out
      .trim()
      .split('\n')
      .map((line) => [line.slice(0, 12).trim(), line.slice(12)]),
  );
}

describe('where', () => {
  test('uses the default profile in the git repository root', () => {
    const repo = tempDir();
    Bun.spawnSync(['git', 'init', '-q'], { cwd: repo });
    fs.mkdirSync(path.join(repo, 'a', 'b'), { recursive: true });
    const w = where(path.join(repo, 'a', 'b'));
    expect(w['profile']).toBe(path.join(repo, '.my-browser', 'profiles', 'default'));
    expect(w['recordings']).toBe(path.join(repo, '.my-browser', 'recordings'));
    expect(w['agent']).toStartWith('agent-browser ');
  });

  test('finds an existing .my-browser folder above', () => {
    const project = tempDir();
    fs.mkdirSync(path.join(project, '.my-browser'));
    fs.mkdirSync(path.join(project, 'sub'));
    expect(where(path.join(project, 'sub'))['profile']).toBe(path.join(project, '.my-browser', 'profiles', 'default'));
  });

  test('uses the current folder outside a repository', () => {
    const dir = tempDir();
    expect(where(dir)['profile']).toBe(path.join(dir, '.my-browser', 'profiles', 'default'));
  });

  test('creates nothing', () => {
    const dir = tempDir();
    where(dir);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('takes the profile from --profile or MY_BROWSER_PROFILE', () => {
    const dir = tempDir();
    expect(where(dir, ['--profile', 'work'])['profile']).toBe(path.join(dir, '.my-browser', 'profiles', 'work'));
    expect(where(dir, ['--profile=work'])['profile']).toBe(path.join(dir, '.my-browser', 'profiles', 'work'));
    expect(where(dir, [], { MY_BROWSER_PROFILE: 'home' })['profile']).toBe(path.join(dir, '.my-browser', 'profiles', 'home'));
  });

  test('takes a path as the profile folder itself', () => {
    const dir = tempDir();
    const elsewhere = path.join(tempDir(), 'chrome-profile');
    expect(where(dir, ['--profile', elsewhere])['profile']).toBe(elsewhere);
  });

  test('turns recordings off', () => {
    expect(where(tempDir(), [], { MY_BROWSER_RECORDINGS: 'off' })['recordings']).toBe('off');
  });

  test('gives each profile folder its own session', () => {
    const a = where(tempDir())['session'];
    const b = where(tempDir())['session'];
    expect(a).toStartWith('mb-default-');
    expect(a).not.toBe(b);
  });
});

describe('start-page', () => {
  test('none until set', () => {
    const dir = tempDir();
    expect(where(dir)['start page']).toBe('none');
    expect(run(dir, ['start-page'])).toEqual({ code: 0, out: '', err: '' });
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('is kept per profile', () => {
    const dir = tempDir();
    expect(run(dir, ['start-page', 'https://example.com/home']).code).toBe(0);
    expect(run(dir, ['start-page']).out).toBe('https://example.com/home\n');
    expect(where(dir)['start page']).toBe('https://example.com/home');
    expect(where(dir, ['--profile', 'work'])['start page']).toBe('none');
  });

  test('--clear removes it', () => {
    const dir = tempDir();
    run(dir, ['start-page', 'https://example.com']);
    expect(run(dir, ['start-page', '--clear']).code).toBe(0);
    expect(where(dir)['start page']).toBe('none');
  });

  test('refuses anything but one URL', () => {
    const dir = tempDir();
    expect(run(dir, ['start-page', 'two words']).code).toBe(1);
    expect(run(dir, ['start-page', 'a', 'b']).code).toBe(1);
  });

  test('a bare open without one says how to set it', () => {
    const { code, err } = run(tempDir(), ['open']);
    expect(code).toBe(1);
    expect(err).toContain('my-browser start-page <url>');
  });
});

describe('arguments', () => {
  test('refuses a profile name that is a path in disguise', () => {
    const { code, err } = run(tempDir(), ['--profile', '..', 'where']);
    expect(code).toBe(1);
    expect(err).toContain('profile names are');
  });

  test('prints help without a command', () => {
    const { code, out } = run(tempDir(), []);
    expect(code).toBe(0);
    expect(out).toContain('my-browser login');
  });
});
