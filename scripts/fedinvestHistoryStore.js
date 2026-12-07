// Read and write FedInvestPriceYieldHistory (S26) in R2. Used by scripts/getYieldsFedInvest.js (the day
// the run produced) and scripts/addFedInvestPastDays.js (past days). Spec: knowledge/1.1_Download_FedInvest_Prices.md.
//
// The store is read through the S3 interface, not its public link, so that a day is never added to a copy
// the public link serves from a cache.

import { existsSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { serializeHistory } from '../shared/src/fedinvest-prices.js';

export const HISTORY_KEY = 'Treasuries/FedInvestPriceYieldHistory.json';

function loadEnv() {
  const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../.env');
  if (!existsSync(envPath)) return;
  readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    const m = line.match(/^\s*([^#\s][^=]*?)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}

async function r2() {
  loadEnv();
  const { S3Client } = await import('@aws-sdk/client-s3');
  const { CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!CLOUDFLARE_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error('Cloudflare R2 credentials not found in environment variables (CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET).');
  }
  return {
    bucket: R2_BUCKET,
    client: new S3Client({
      region: 'auto',
      endpoint: `https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    }),
  };
}

// The parsed store, or null when the key does not exist. Any other failure throws.
export async function readHistory() {
  const { GetObjectCommand } = await import('@aws-sdk/client-s3');
  const { client, bucket } = await r2();
  try {
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: HISTORY_KEY }));
    return JSON.parse(await res.Body.transformToString());
  } catch (err) {
    if (err.name === 'NoSuchKey') return null;
    throw err;
  }
}

export async function writeHistory(history) {
  const { PutObjectCommand } = await import('@aws-sdk/client-s3');
  const { client, bucket } = await r2();
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: HISTORY_KEY, Body: serializeHistory(history), ContentType: 'application/json' }));
  const days = Object.keys(history.days);
  console.error(`Wrote ${days.length} days (${days[0]} to ${days[days.length - 1]}) → R2 bucket "${bucket}", key "${HISTORY_KEY}"`);
}
