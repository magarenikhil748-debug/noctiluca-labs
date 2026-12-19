import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadLocalEnv() {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('Migration failed: DATABASE_URL is missing in environment.');
  process.exit(1);
}

const schemaPath = path.join(rootDir, 'db', 'schema.sql');
const schemaSql = fs.readFileSync(schemaPath, 'utf8');
const statements = schemaSql
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

const sql = neon(dbUrl);

async function main() {
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log(`Migration complete: executed ${statements.length} schema statements.`);
}

main().catch(() => {
  console.error('Migration error: could not execute database schema statements.');
  process.exit(1);
});
