import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(readFileSync(join(process.cwd(), 'db', 'schema.sql'), 'utf8'));
  await pool.end();
  console.log('migration complete');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
