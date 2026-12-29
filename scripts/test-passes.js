// The record of the test suites that have passed today, each against a fingerprint of the files it reads, so that
// the pre-push gate does not run again a suite that passed on the same files (knowledge/Testing.md §3.0).
// scripts/run-suite.js writes it and scripts/pre-push-tests.js reads it. It is kept in the git directory.
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { copyFileSync, readFileSync, writeFileSync, rmSync } from 'fs';
import path from 'path';

const git = (args, env) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const ROOT = git(['rev-parse', '--show-toplevel']);
const GIT_DIR = path.resolve(git(['rev-parse', '--git-dir']));
const RECORD = path.join(GIT_DIR, 'test-passes.json');

const WIRING = ['package.json', 'playwright.config.js', 'scripts/run-suite.js', 'scripts/retry-timeout.js', 'scripts/test-passes.js'];
// Markdown that a suite other than the viewer suite reads.
const DOCS_READ = { 'test:Unit:TipsLadderManager': ['knowledge/DATA_DICTIONARY.md'] };

// The files of the working tree with their contents, staged or not. A temporary index leaves the real one alone.
function workingTree() {
  const index = path.join(GIT_DIR, 'test-passes.index');
  copyFileSync(path.join(GIT_DIR, 'index'), index);
  try {
    const env = { GIT_INDEX_FILE: index };
    git(['-C', ROOT, 'add', '-A'], env);
    return git(['-C', ROOT, 'ls-files', '-s'], env).split('\n');
  } finally {
    rmSync(index, { force: true });
  }
}

// dir: the top-level directory the suite covers. The viewer suite (knowledge) renders markdown from every
// directory, so it reads the whole tree; any other suite reads its directory, shared/ and the test wiring.
export function fingerprint(script, dir) {
  const lines = workingTree().filter(line => {
    if (dir === 'knowledge') return true;
    const file = line.slice(line.indexOf('\t') + 1);
    if ((DOCS_READ[script] ?? []).includes(file)) return true;
    return !file.endsWith('.md') && (file.startsWith(dir + '/') || file.startsWith('shared/') || WIRING.includes(file));
  });
  // Tests use today's date, so a pass holds for the day it was made.
  return createHash('sha1').update(new Date().toDateString() + '\n' + lines.join('\n')).digest('hex');
}

function read() {
  try { return JSON.parse(readFileSync(RECORD, 'utf8')); } catch { return {}; }
}

export function hasPassed(script, dir) {
  try { return read()[script] === fingerprint(script, dir); } catch { return false; }
}

export function recordPass(script, print) {
  writeFileSync(RECORD, JSON.stringify({ ...read(), [script]: print }, null, 1));
}
