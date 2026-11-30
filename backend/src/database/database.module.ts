import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROJECT_ROOT } from './paths.js';
@Global()
@Module({
  providers: [{ provide: DataSource, useFactory: async () => {
    const database=process.env.DB_PATH || resolve(PROJECT_ROOT, 'pjDB.db');
    if (!existsSync(database)) throw new Error('Database not found. Run npm run db:init -- <new-database-path> first.');
    const source = new DataSource({ type: 'better-sqlite3', database,
      logging: false, enableWAL: true, timeout: 5000 });
    await source.initialize();
    const db = (source.driver as any).databaseConnection;
    try {
      // Migrations run once before any controller can access the database.
      db.exec('CREATE TABLE IF NOT EXISTS Schema_Migrations (Version TEXT PRIMARY KEY, Applied_DT TEXT NOT NULL)');
      if (!db.prepare('SELECT 1 FROM Schema_Migrations WHERE Version=?').get('002-integrity')) {
        db.exec(readFileSync(resolve(PROJECT_ROOT, 'database/migrations/002-integrity.sql'), 'utf8'));
      }
      return source;
    } catch (error) { await source.destroy(); throw error; }
  }}], exports: [DataSource],
})
export class DatabaseModule {}
