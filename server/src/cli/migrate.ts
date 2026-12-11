/** Applies any migrations in drizzle/ not yet applied. `npm run db:migrate` */
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { join } from 'path';
import { db, sql } from '../db/client';

migrate(db, { migrationsFolder: join(__dirname, '../../drizzle') })
  .then(() => console.log('Database is up to date.'))
  .catch((e) => {
    console.error('Migration failed:', e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
