# Testing

The automated test suites for every app in this repository: their names, where their files live, and which of them run before a push. What a TipsLadderManager test may assume while checking the app is settled separately, in [TipsLadderManager/TESTING.md](../TipsLadderManager/TESTING.md).

---

## 1.0 Suites

A suite is a script in the root `package.json`, named `test:<kind>:<App>`, and run from the repository root with `npm run <name>`. There are two kinds:

- **Unit**: calls an app's code directly in Node, with no browser.
- **UI**: loads the app in a headless browser from the local server on port 8080 and checks what the page shows.

| Suite | Covers | Files |
|---|---|---|
| `test:Unit:TipsLadderManager` | TipsLadderManager calculations | `TipsLadderManager/tests/run.js` |
| `test:UI:TipsLadderManager` | TipsLadderManager | `TipsLadderManager/tests/UI/` |
| `test:UI:TipsLadderManager:SampleHoldings` | The TipsLadderManager UI tests tagged `@SampleHoldings` (§3.0) | `TipsLadderManager/tests/UI/` |
| `test:UI:YieldCurves` | YieldCurves | `YieldCurves/tests/UI/` |
| `test:UI:TreasuryAuctions` | TreasuryAuctions | `TreasuryAuctions/tests/UI/` |
| `test:Unit:YieldsMonitor` | YieldsMonitor history dating and Custom range | `YieldsMonitor/tests/*.test.js` |
| `test:UI:YieldsMonitor` | YieldsMonitor | `YieldsMonitor/tests/UI/` |
| `test:UI:KnowledgeMap` | The Knowledge Map diagrams and `viewer.html` | `knowledge/tests/UI/` |
| `test:UI:TaxationOfTreasuries` | The OID Calculator of Taxation of Treasuries | `TaxationOfTreasuries/tests/UI/` |
| `test:Unit:Shared` | `shared/src/`, the modules every app imports | `shared/tests/*.test.js` |
| `test:Unit:CpiExplorer` | CpiExplorer calculations | `CpiExplorer/tests/Unit/*.test.js` |

Each script runs `scripts/run-suite.js`, which runs the suite's command. Arguments after `--` reach the test runner, for example `npm run test:UI:YieldCurves -- --headed`.

The other apps have no suite. A suite is added for an app when that app is next changed and the change calls for one.

---

## 2.0 Configuration

- TipsLadderManager and YieldCurves each have a `playwright.config.js`, which their `test:UI` suites name with `-c`.
- TreasuryAuctions, YieldsMonitor, KnowledgeMap and TaxationOfTreasuries are projects in the root `playwright.config.js`, one project per app.
- UI suites load pages from `localhost:8080`, never `127.0.0.1:8080`. Only `localhost:8080` is on the R2 CORS allowlist ([R2 Read Access](./DATA_DICTIONARY.md#r2-read-access)), so from `127.0.0.1` every R2 read a test does not mock fails.
- A test of a module in `shared/src/` belongs in `shared/tests/`, not in the suite of an app that imports the module, so that it runs whenever the module changes.

---

## 3.0 Selection Before a Push

`.githooks/pre-push` runs `scripts/pre-push-tests.js`, which selects suites from the files the push changes:

| Changed file | Suites run |
|---|---|
| Only `TipsLadderManager/data/SampleHoldings.csv` and/or `SampleDaraPlan.csv` | `test:Unit:TipsLadderManager` and `test:UI:TipsLadderManager:SampleHoldings`: the UI tests tagged `@SampleHoldings`, whose results depend on what the sample account holds |
| A markdown file under any `knowledge/` directory | `test:UI:KnowledgeMap`, the viewer suite, and no app suite |
| `knowledge/DATA_DICTIONARY.md` | The same, and `test:Unit:TipsLadderManager`, which reads `LOWER_COVER_YIELD` from it |
| A markdown file elsewhere | None |
| A code file whose change is only comments | None |
| Any other file in an app's directory | That app's suites |
| `shared/src/<file>` | `test:Unit:Shared`, plus the suites of every app whose code imports that file, directly or through another file in `shared/src/` |
| A file in `shared/tests/` | `test:Unit:Shared` |
| `package.json`, `playwright.config.js`, `scripts/pre-push-tests.js`, `scripts/run-suite.js`, `scripts/retry-timeout.js`, `scripts/test-passes.js` or `.githooks/pre-push` | Every suite |
| Anything else | None |

- The importing apps are read from the import statements at push time.
- A code file is a `.js`, `.mjs`, `.cjs` or `.html` file. For `.js`, `.mjs` and `.cjs`, the comment-only test removes the comments from the file as pushed and as it is on the remote and compares the two texts with whitespace collapsed; a file added or deleted by the push, or one the scan cannot read to the end, is not comment-only. For `.html`, every added and removed line must be wholly a comment. A file changed in two pushed commit ranges is comment-only only if both ranges change it in comments alone.
- `package.json`, `playwright.config.js`, the test scripts in `scripts/`, `.githooks/pre-push` and the sample files are never treated as comment-only: a change to them selects suites as the table states.
- A push with no prior remote state to compare against, such as the first push of a new branch, runs every suite.
- A failing suite blocks the push. A suite that fails by a browser crash runs once more first.
- **Retry with longer timeouts.** When a UI suite has a failed test, `scripts/run-suite.js` runs the failed tests once more with every test and assertion timeout 4 times as long (`scripts/retry-timeout.js`). The suite passes when they pass then. This applies to every run of a suite, not only before a push.
- **A suite that has passed is not run again.** `scripts/run-suite.js` records a suite that passes with no runner arguments, against a fingerprint of the files the suite reads in the working tree (`scripts/test-passes.js`). Before a push, a suite whose files are unchanged since it passed earlier the same day is skipped. A pass does not carry to the next day, because tests use the date.
- `git push --no-verify` is the only way past a failure.

`git diff --name-only origin/main | node scripts/pre-push-tests.js --files --list` prints the suites a set of changes would run, without running them.

---

## 4.0 Holdings Fixture Refresh

A Schwab positions download or a Kevin IRA DARA plan download (`dara-plan-kevin-rmd.csv`) rebuilds `TipsLadderManager/data/SampleHoldings.csv` and `SampleDaraPlan.csv` from the real account at a scale factor of 0.5, commits them, and pushes that commit alone. Other unpushed commits on `main` are not pushed with it. The import steps are specified in `projects/Local/SPEC.md`; the files they write, in [TipsLadderManager/TESTING.md §Process](../TipsLadderManager/TESTING.md). A Fidelity positions download writes the Google Sheet only.
