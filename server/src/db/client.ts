import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const url = process.env.DATABASE_URL?.trim();
if (!url) throw new Error('DATABASE_URL is not set (see .env.example).');

export const sql = postgres(url, { max: 4, onnotice: () => {} });
export const db = drizzle(sql, { schema });
export type Db = typeof db;
