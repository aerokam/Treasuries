# Plan: one data file for the connections (stage 1 done)

## Status, 2026-12-26

Approved by the developer: the file holds lowest-level processes only and every level derives from it; a store on any diagram opens a store view; remove the spec `**Input:**` lines, the `**Called by**` lines in SharedModules.md and the "Written by" line under S16, keeping the opening "Read X and write Y" sentences.

**Done:** store and external-entity connections are in `knowledge/connections.json`; store views; Level 0 has the two missing flows.

**Left:** move process-to-process flows, user flows and module calls (with function names) into the file; generate Level 0; check that each store an opening sentence names is connected in the file; then remove the spec lines, first moving any condition they alone state into the spec body.

Written 2026-12-26 to carry a decision across a cleared session and a model switch. This file is not committed; delete it once the work is done or moved into a spec.

## Where this came from

While adding job 1.19 (bond holidays) I found the diagram model (`scripts/build-dfd.cjs`) had drifted from the specs in six places (1.1, 1.3.1.1, 1.4, 1.14, 1.18, Level 0). Fixed and pushed in commit 44b9b22a. The cause: the same facts (which stores a job reads and writes, which sources feed it, which shared modules it calls) are written in two places, the spec text and the model, and nothing keeps them equal.

## The developer's goals (decided)

- Every fact is specified once. The "reads / writes / calls" information in the specs is a duplicate of what the diagram model holds, so it should have one home.
- The LLM does all the coding and all the spec updating, so the one home must be plain structured text the LLM reads easily, not a picture.
- The diagrams exist only for the developer, for the occasional time they want to see how things relate. They are generated from the data.
- The developer likes the idea of moving the connections into a structured data file.

## The proposal

- A plain data file (for example `knowledge/connections.json`; the name and format are open) holds the connections: for each process, the external entities that feed it, the stores it reads and writes, the shared modules it calls, and the name of each flow.
- `build-dfd.cjs` only draws from it. Layout (positions, spacing, label placement) stays in the script, because it is not a fact about the system.
- The "Reads / Writes / Calls" statements leave the specs. A spec keeps behavior: what the job does, what it skips, what it checks, the formulas. Naming a store inside a sentence of behavior is fine; a list of stores is not.
- An LLM that needs to know how a job connects reads that one file.

Alternative the developer was offered and has not chosen: leave the facts inside `build-dfd.cjs` and only remove the duplicate lists from the specs. Less work, but the facts stay mixed into a drawing script. The developer leaned toward the data file.

## Open question the developer raised (answer this first)

Where does the connections file fit in the existing structure? Today the DFDs are a drill-down:

- Level 0: the whole system, external entities around one process. Hand-written HTML.
- Level 1: the apps and the stores they read.
- Level 2: per app; for ingestion, one circle per job (1.1 to 1.19).
- Level 3 / Level 4: one job, or one job's sub-processes, with the stores and shared modules it touches.

The data file has to feed all of these levels. A starting thought, for the next session to test: the file holds the lowest-level facts only (each process with its entities, stores, flows and modules), and every higher level is derived by grouping (a Level 2 circle is a job; a Level 1 box is an app; Level 0 is the union of external entities across all apps). That would also let Level 0, which is hand-written today and was missing E16, be generated. Whether Level 0 and Level 1 are really derivable, or need separate entries, is not yet checked.

## Next steps, in order

1. Decide where the file belongs in the level structure (above).
2. Read the two foundations before designing anything: `knowledge/DATA_DICTIONARY.md` (S# stores, E# external entities, flow terms) and `knowledge/SharedModules.md`. The data dictionary already defines the stores, entities and flow names once; the new file should refer to them by id, not restate them.
3. List which spec lines would go away, and show that scope to the developer before editing any spec.
4. Move the facts, point `build-dfd.cjs` at the file, regenerate, and confirm the diagrams come out the same.
5. Add a check that every id in the file exists in the data dictionary and that every process has a spec. Then no separate spec-versus-model audit is needed.

## Rules to follow (from CLAUDE.md)

- Read the governing specs first and state which were read.
- Conceptual and architectural alignment is finalized before any code changes. Summarize the understanding in 2 or 3 bullets and wait for a "Go".
- Single source of truth: define each thing once.
- Do not bypass the pre-commit or pre-push hooks.

## Useful facts

- The generator is `scripts/build-dfd.cjs`. The per-job facts are in `INGEST_JOBS`; stores in `INGEST_STORES`; external entities in `INGEST_ENTITIES`; flow-name terms in `TERMS`; module names in `MODULE_NAMES`; module positions on the 1.1 and 1.3 pages in `SHARED`.
- Run it with `node scripts/build-dfd.cjs`. It fails the build if an arrow crosses a box or a label.
- Added this session: `entityData` (a second flow name for one entity of a job) and `moduleD` (distance of a job's module rows).
- A UI test, `knowledge/tests/UI/knowledge.spec.js`, asserts the number of ingestion jobs on Level 2 (currently 16) and that each Level 3 page and its spec link to each other.
- Level 0 (`knowledge/DFD_LEVEL0.html`) is hand-written, and its geometry is explained by the numbers in its markup (circle at 700,450, radius 95; entities at x=30, 96 px apart).
