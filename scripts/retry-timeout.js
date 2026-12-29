// A failed UI test is run once more with longer timeouts (knowledge/Testing.md §3.0). scripts/run-suite.js sets
// TEST_TIMEOUT_SCALE for that run; the Playwright configs and specs multiply their timeouts by it.
export const TIMEOUT_SCALE = Number(process.env.TEST_TIMEOUT_SCALE) || 1;
export const wait = ms => ms * TIMEOUT_SCALE;
