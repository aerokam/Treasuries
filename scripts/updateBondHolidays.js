// Fetch SIFMA's U.S. holiday recommendations, verify them against the market-holiday rules, and write
// misc/BondHolidaysSifma.csv (S16) to R2 when it changed. Rules: knowledge/1.19_Update_Bond_Holidays.md.
//
//   node --env-file=.env scripts/updateBondHolidays.js          write to R2
//   node --env-file=.env scripts/updateBondHolidays.js --dry    show what would change, write nothing
//
// A run that cannot verify the SIFMA dates ends with an error and writes nothing.

import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { upload } from '../shared/upload.js';
import { parseSifmaHolidays, compareHolidays, lastFullYear, formatHolidayRow } from '../shared/src/bond-holidays.js';

const SIFMA_URL = 'https://www.sifma.org/resources/guides-playbooks/holiday-schedule';
const R2_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/misc/BondHolidaysSifma.csv';
const DRY = process.argv.includes('--dry');

async function main() {
  const res = await fetch(SIFMA_URL, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`SIFMA: HTTP ${res.status}`);
  const rows = parseSifmaHolidays(await res.text());

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const { onlySifma, onlyComputed } = compareHolidays(rows, today);
  if (onlySifma.length || onlyComputed.length) {
    throw new Error(`SIFMA and the holiday rules disagree from ${today}: only SIFMA [${onlySifma}], only rules [${onlyComputed}]. Nothing written.`);
  }
  const need = +today.slice(0, 4) + 1;
  const last = lastFullYear(rows);
  if (!last || last < need) throw new Error(`SIFMA states no full year through ${need} (last: ${last}). Nothing written.`);

  const csv = rows.map(formatHolidayRow).join('\n');
  const current = await (await fetch(`${R2_URL}?t=${Date.now()}`, { cache: 'no-store' })).text();
  if (current.trim() === csv.trim()) { console.log(`BondHolidaysSifma.csv unchanged (${rows.length} holidays, through ${last}).`); return; }

  const before = new Set(current.split('\n').map(l => l.trim()).filter(Boolean));
  const after = new Set(csv.split('\n'));
  console.log(`Changed: ${[...after].filter(l => !before.has(l)).length} added, ${[...before].filter(l => !after.has(l)).length} removed`);
  [...before].filter(l => !after.has(l)).forEach(l => console.log(`  - ${l}`));
  [...after].filter(l => !before.has(l)).forEach(l => console.log(`  + ${l}`));
  if (DRY) { console.log('--dry: nothing written.'); return; }

  const dir = mkdtempSync(join(tmpdir(), 'bondholidays-'));
  try {
    const file = join(dir, 'BondHolidaysSifma.csv');
    writeFileSync(file, csv + '\n', 'utf8');
    await upload(file, 'misc');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

main().catch(err => { console.error(err.message); process.exit(1); });
