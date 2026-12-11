import { drizzle } from 'drizzle-orm/postgres-js';
import postgres = require('postgres');
import * as dotenv from 'dotenv';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

dotenv.config();

const connectionString = process.env.DATABASE_URL!;
const sql = postgres(connectionString);
const db = drizzle(sql);

async function runMigration() {
  try {
    // npm run db:migrate -- drizzle/0005_github_updates.sql (defaults to the newest file)
    const dir = join(__dirname, '../drizzle');
    const arg = process.argv[2];
    const newest = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().pop()!;
    const migrationPath = arg ? join(process.cwd(), arg) : join(dir, newest);
    console.log(`File: ${migrationPath}`);
    const migrationSQL = readFileSync(migrationPath, 'utf-8');
    
    console.log('Running migration...');
    await sql.unsafe(migrationSQL);
    console.log('Migration completed successfully!');
    
    await sql.end();
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    await sql.end();
    process.exit(1);
  }
}

runMigration();
