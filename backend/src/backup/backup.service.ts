import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createRequire } from 'node:module';
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// better-sqlite3 is already a runtime dependency of the project, but it ships no
// type declarations here, so the constructor is loaded untyped on purpose.
const require = createRequire(import.meta.url);
const NativeDatabase: any = require('better-sqlite3');

type Reason = 'startup' | 'auto' | 'manual' | 'pre-restore';
type Snapshot = { name: string; reason: Reason; size: number; createdAt: string; integrity: string; foreignKeys: number };

// Strict pattern: a snapshot name is also a file name, so anything else is rejected
// before it ever reaches the filesystem.
const SNAPSHOT_NAME = /^snapshot-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}-(startup|auto|manual|pre-restore)\.db$/;

const KEEP: Record<Reason, number> = {
  'startup': 5,
  'auto': 7,
  'manual': 20,
  'pre-restore': 5,
};

function stamp(): string {
  // Millisecond precision keeps two snapshots taken in the same second distinct.
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23);
}

function quote(identifier: string): string {
  return '"' + identifier.replace(/"/g, '""') + '"';
}

function escapePath(file: string): string {
  return file.replace(/'/g, "''");
}

@Injectable()
export class BackupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackupService.name);
  private timer?: NodeJS.Timeout;
  private restoring = false;
  private nextAutoRun?: Date;

  constructor(private readonly dataSource: DataSource) {}

  // The live connection is reused for snapshotting and restoring so that SQLite
  // sees one writer only; a second connection could deadlock against the app.
  private get db(): any {
    return (this.dataSource.driver as any).databaseConnection;
  }

  private get databasePath(): string {
    const configured = (this.dataSource.options as any).database;
    if (typeof configured === 'string') return resolve(configured);
    return resolve(process.cwd(), 'pjDB.db');
  }

  get directory(): string {
    return process.env.BACKUP_DIR
      ? resolve(process.env.BACKUP_DIR)
      : join(dirname(this.databasePath), 'backups');
  }

  onModuleInit(): void {
    // One snapshot per boot: if a later change goes wrong, the state this process
    // started from is already on disk. A failure here must not stop the server.
    try {
      const snapshot = this.createSnapshot('startup');
      this.logger.log(`Startup snapshot written: ${snapshot.name}`);
    } catch (error: any) {
      this.logger.warn(`Startup snapshot skipped: ${error?.message ?? error}`);
    }
    this.scheduleDaily();
  }

  onModuleDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  policy() {
    const at = process.env.BACKUP_DAILY_AT || '02:00';
    return {
      enabled: process.env.BACKUP_AUTO !== 'false',
      dailyAt: at,
      directory: this.directory,
      keep: KEEP,
      nextRunAt: this.nextAutoRun ? this.nextAutoRun.toISOString() : null,
    };
  }

  list(): Snapshot[] {
    if (!existsSync(this.directory)) return [];
    return readdirSync(this.directory)
      .filter(name => SNAPSHOT_NAME.test(name))
      .map(name => this.describe(join(this.directory, name), name))
      .sort((a, b) => (a.name < b.name ? 1 : -1));
  }

  createSnapshot(reason: Reason): Snapshot {
    mkdirSync(this.directory, { recursive: true });
    const name = `snapshot-${stamp()}-${reason}.db`;
    const target = join(this.directory, name);
    if (existsSync(target)) throw new ConflictException('A snapshot with this timestamp already exists.');

    try {
      // Fold the write-ahead log back first so the snapshot is self-contained,
      // then let SQLite write a consistent copy instead of copying the file.
      this.db.pragma('wal_checkpoint(TRUNCATE)');
      this.db.exec(`VACUUM INTO '${escapePath(target)}'`);
    } catch (error: any) {
      if (existsSync(target)) unlinkSync(target);
      throw new InternalServerErrorException(`Backup failed: ${error?.message ?? error}`);
    }

    const snapshot = this.describe(target, name);
    if (snapshot.integrity !== 'ok' || snapshot.foreignKeys > 0) {
      unlinkSync(target);
      throw new InternalServerErrorException('Backup failed validation and was discarded.');
    }
    this.prune(reason);
    return snapshot;
  }

  restore(name: string) {
    if (this.restoring) throw new ConflictException('A restore is already running.');
    const file = this.resolveSnapshot(name);
    const health = this.describe(file, name);
    if (health.integrity !== 'ok' || health.foreignKeys > 0) {
      throw new BadRequestException('This snapshot failed its integrity check and cannot be restored.');
    }

    this.restoring = true;
    try {
      // Never overwrite without a way back: the current state is saved first.
      const safety = this.createSnapshot('pre-restore');
      const snapshotTables = this.tableColumns(file);
      const liveTables = this.tableColumns();
      const shared = [...snapshotTables.keys()].filter(table => liveTables.has(table));
      if (!shared.length) throw new BadRequestException('The snapshot shares no tables with the live database.');

      const plan = shared.map(table => ({
        table,
        columns: snapshotTables.get(table)!.filter(column => liveTables.get(table)!.includes(column)),
      })).filter(entry => entry.columns.length > 0);
      if (!plan.length) throw new BadRequestException('The snapshot has no columns in common with the live database.');

      this.db.pragma('wal_checkpoint(TRUNCATE)');
      this.db.exec(`ATTACH DATABASE '${escapePath(file)}' AS snapshot`);
      try {
        this.db.exec('BEGIN IMMEDIATE');
        try {
          // Restore may replace published grades. Suspend only the delete guard
          // inside this transaction; ROLLBACK restores it if any step fails.
          const gradeGuard = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='trg_grade_preserve_delete'").get()?.sql;
          if (gradeGuard) this.db.exec('DROP TRIGGER main.trg_grade_preserve_delete');
          // Deferred keys let the tables be emptied in any order; SQLite checks the
          // whole set again at COMMIT, so a bad snapshot cannot leave a broken state.
          this.db.pragma('defer_foreign_keys = ON');
          for (const entry of plan) this.db.exec(`DELETE FROM main.${quote(entry.table)}`);
          for (const entry of plan) {
            const columns = entry.columns.map(quote).join(',');
            this.db.exec(`INSERT INTO main.${quote(entry.table)} (${columns}) SELECT ${columns} FROM snapshot.${quote(entry.table)}`);
          }
          this.restoreSequences();
          if (gradeGuard) this.db.exec(gradeGuard);
          this.db.exec('COMMIT');
        } catch (error) {
          try { this.db.exec('ROLLBACK'); } catch { /* already rolled back */ }
          throw error;
        }
      } finally {
        try { this.db.exec('DETACH DATABASE snapshot'); } catch { /* nothing attached */ }
      }

      const after = this.health();
      if (after.integrity !== 'ok' || after.foreignKeys > 0) {
        // The swap committed but the result is unusable: put the safety snapshot back.
        this.applySnapshot(safety.name);
        throw new InternalServerErrorException(
          'Restore produced an inconsistent database and was rolled back to the pre-restore snapshot.',
        );
      }

      return {
        restoredFrom: name,
        safetySnapshot: safety.name,
        tables: plan.map(entry => ({ table: entry.table, columns: entry.columns.length })),
        skippedTables: [...liveTables.keys()].filter(table => !snapshotTables.has(table)),
        counts: this.rowCounts(plan.map(entry => entry.table)),
        health: after,
      };
    } finally {
      this.restoring = false;
    }
  }

  remove(name: string): void {
    const file = this.resolveSnapshot(name);
    unlinkSync(file);
  }

  resolveSnapshot(name: string): string {
    if (!SNAPSHOT_NAME.test(name)) throw new BadRequestException('Invalid snapshot name.');
    const file = join(this.directory, name);
    if (!existsSync(file)) throw new NotFoundException('Snapshot not found.');
    return file;
  }

  downloadStream(name: string) {
    return createReadStream(this.resolveSnapshot(name));
  }

  // Used only by the internal rollback path, where the name is generated here and
  // therefore already known to be valid.
  private applySnapshot(name: string): void {
    const file = join(this.directory, name);
    const snapshotTables = this.tableColumns(file);
    const liveTables = this.tableColumns();
    this.db.exec(`ATTACH DATABASE '${escapePath(file)}' AS snapshot`);
    try {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const gradeGuard = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='trg_grade_preserve_delete'").get()?.sql;
        if (gradeGuard) this.db.exec('DROP TRIGGER main.trg_grade_preserve_delete');
        this.db.pragma('defer_foreign_keys = ON');
        for (const [table, columns] of snapshotTables) {
          if (!liveTables.has(table)) continue;
          const usable = columns.filter(column => liveTables.get(table)!.includes(column)).map(quote).join(',');
          if (!usable) continue;
          this.db.exec(`DELETE FROM main.${quote(table)}`);
          this.db.exec(`INSERT INTO main.${quote(table)} (${usable}) SELECT ${usable} FROM snapshot.${quote(table)}`);
        }
        this.restoreSequences();
        if (gradeGuard) this.db.exec(gradeGuard);
        this.db.exec('COMMIT');
      } catch (error) {
        try { this.db.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw error;
      }
    } finally {
      try { this.db.exec('DETACH DATABASE snapshot'); } catch { /* nothing attached */ }
    }
  }

  private restoreSequences(): void {
    // AUTOINCREMENT counters live in sqlite_sequence; copying them back keeps newly
    // inserted rows from reusing identifiers of restored records.
    try {
      this.db.exec('DELETE FROM main.sqlite_sequence WHERE name IN (SELECT name FROM snapshot.sqlite_sequence)');
      this.db.exec('INSERT INTO main.sqlite_sequence (name, seq) SELECT name, seq FROM snapshot.sqlite_sequence');
    } catch { /* the database uses no AUTOINCREMENT tables */ }
  }

  private tableColumns(file?: string): Map<string, string[]> {
    const target = file ?? this.databasePath;
    const connection = new NativeDatabase(target, { readonly: true, fileMustExist: true });
    try {
      const names = connection
        .prepare("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .all()
        .map((row: any) => row.name as string);
      const map = new Map<string, string[]>();
      for (const name of names) {
        const columns = connection
          .prepare(`SELECT name FROM pragma_table_info(?)`)
          .all(name)
          .map((row: any) => row.name as string);
        map.set(name, columns);
      }
      return map;
    } finally {
      connection.close();
    }
  }

  private rowCounts(tables: string[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const table of tables) {
      const row = this.db.prepare(`SELECT COUNT(*) AS total FROM main.${quote(table)}`).get();
      counts[table] = row?.total ?? 0;
    }
    return counts;
  }

  private health(): { integrity: string; foreignKeys: number } {
    const integrity = this.db.pragma('integrity_check', { simple: true });
    const violations = this.db.pragma('foreign_key_check');
    return { integrity, foreignKeys: violations.length };
  }

  private describe(file: string, name: string): Snapshot {
    const connection = new NativeDatabase(file, { readonly: true, fileMustExist: true });
    try {
      const integrity = connection.pragma('integrity_check', { simple: true });
      const violations = connection.pragma('foreign_key_check');
      const stats = statSync(file);
      const match = SNAPSHOT_NAME.exec(name);
      return {
        name,
        reason: (match?.[1] as Reason) ?? 'manual',
        size: stats.size,
        createdAt: stats.mtime.toISOString(),
        integrity,
        foreignKeys: violations.length,
      };
    } finally {
      connection.close();
    }
  }

  private prune(reason: Reason): void {
    const keep = KEEP[reason];
    const sameReason = this.list().filter(snapshot => snapshot.reason === reason);
    for (const stale of sameReason.slice(keep)) {
      try { unlinkSync(join(this.directory, stale.name)); } catch { /* already gone */ }
    }
  }

  private scheduleDaily(): void {
    if (this.timer) clearTimeout(this.timer);
    if (process.env.BACKUP_AUTO === 'false') {
      this.nextAutoRun = undefined;
      return;
    }
    const runAt = this.nextRun(process.env.BACKUP_DAILY_AT || '02:00');
    this.nextAutoRun = runAt;
    this.timer = setTimeout(() => {
      try {
        const snapshot = this.createSnapshot('auto');
        this.logger.log(`Scheduled backup written: ${snapshot.name}`);
      } catch (error: any) {
        this.logger.error(`Scheduled backup failed: ${error?.message ?? error}`);
      }
      // Re-arm after the run so a failure never stops the daily cycle.
      this.scheduleDaily();
    }, Math.max(1_000, runAt.getTime() - Date.now()));
    this.timer.unref?.();
  }

  private nextRun(at: string): Date {
    const match = /^(\d{1,2}):(\d{2})$/.exec(at.trim());
    const hour = match ? Number(match[1]) : 2;
    const minute = match ? Number(match[2]) : 0;
    const next = new Date();
    next.setHours(hour, minute, 0, 0);
    if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
    return next;
  }
}
