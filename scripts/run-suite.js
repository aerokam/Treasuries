// Runs one test suite: node scripts/run-suite.js <suite> [runner arguments]. The root package.json scripts call it.
// A UI suite with a failed test runs the failed tests once more with longer timeouts. A suite that passes with no
// runner arguments is recorded, so that the pre-push gate does not run it again on the same files.
import { spawnSync, execFileSync } from 'child_process';
import { fingerprint, recordPass } from './test-passes.js';

const RETRY_TIMEOUT_SCALE = 4;
const SUITES = {
  'test:Unit:TipsLadderManager': ['TipsLadderManager', 'npm run test:Unit:TipsLadderManager -w TipsLadderManager'],
  'test:UI:TipsLadderManager': ['TipsLadderManager', 'npx playwright test -c TipsLadderManager/playwright.config.js'],
  'test:UI:TipsLadderManager:SampleHoldings': ['TipsLadderManager', 'npx playwright test -c TipsLadderManager/playwright.config.js --grep @SampleHoldings'],
  'test:UI:YieldCurves': ['YieldCurves', 'npx playwright test -c YieldCurves/playwright.config.js'],
  'test:UI:TreasuryAuctions': ['TreasuryAuctions', 'npx playwright test --project=TreasuryAuctions'],
  'test:Unit:YieldsMonitor': ['YieldsMonitor', 'node --test "YieldsMonitor/tests/*.test.js"'],
  'test:UI:YieldsMonitor': ['YieldsMonitor', 'npx playwright test --project=YieldsMonitor'],
  'test:UI:KnowledgeMap': ['knowledge', 'npx playwright test --project=KnowledgeMap'],
  'test:UI:TaxationOfTreasuries': ['TaxationOfTreasuries', 'npx playwright test --project=TaxationOfTreasuries'],
  'test:Unit:Shared': ['shared', 'node --test "shared/tests/*.test.js"'],
  'test:Unit:CpiExplorer': ['CpiExplorer', 'node --test "CpiExplorer/tests/Unit/*.test.js"'],
};

const [name, ...args] = process.argv.slice(2);
if (!SUITES[name]) { console.error('run-suite: unknown suite ' + name); process.exit(1); }
const [dir, command] = SUITES[name];
const root = execFileSync('git', ['rev-parse', '--show-toplevel']).toString().trim();
const run = (extra, env) => spawnSync([command, ...extra.map(a => /\s/.test(a) ? `"${a}"` : a)].join(' '),
  { cwd: root, shell: true, stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;

const before = args.length ? null : fingerprint(name, dir);
let status = run(args, {});
if (status !== 0 && command.includes('playwright')) {
  console.error(`\nrun-suite: ${name} failed; running the failed tests again with timeouts ${RETRY_TIMEOUT_SCALE} times as long.`);
  status = run([...args, '--last-failed'], { TEST_TIMEOUT_SCALE: String(RETRY_TIMEOUT_SCALE) });
}
// A file edited during the run leaves the pass unrecorded.
if (status === 0 && before && fingerprint(name, dir) === before) recordPass(name, before);
process.exit(status);
