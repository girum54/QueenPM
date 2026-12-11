import * as fs from 'fs';
import * as path from 'path';
// 'postgres' package exports a function; require to avoid ESM interop issues
const postgres = require('postgres');

async function main() {
  const migrationsDir = path.join(process.cwd(), 'migrations');
  const sqlFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const sql = postgres(url, { ssl: false });

  try {
    await sql`CREATE TABLE IF NOT EXISTS applied_migrations (name text primary key, applied_at timestamp without time zone default now());`;

    for (const file of sqlFiles) {
      const exists = await sql`select name from applied_migrations where name = ${file}`;
      if (exists.length > 0) {
        console.log('Skipping applied migration', file);
        continue;
      }
      const sqlText = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log('Applying migration', file);
      await sql.begin(async (tx) => {
        await tx.unsafe(sqlText);
        await tx`insert into applied_migrations (name) values (${file})`;
      });
    }

    console.log('Migrations applied');
  } catch (e) {
    console.error('Migration failed', e);
    process.exit(1);
  } finally {
    await sql.end();
  }
}

main();
