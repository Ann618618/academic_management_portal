import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

test('Demo startup creates a usable database and preserves changes across restarts', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'amp-demo-start-'));
  const database = path.join(temp, 'demo.db');
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  let server;
  async function stop() {
    if (server && server.exitCode === null && server.signalCode === null) {
      await new Promise((resolve) => {
        server.once('exit', resolve);
        server.kill();
      });
    }
    server = undefined;
  }
  try {
    for (let run = 0; run < 2; run++) {
      let log = '';
      server = spawn(
        process.execPath,
        [path.join(root, 'scripts/start-demo.mjs')],
        {
          cwd: path.join(root, 'backend'),
          windowsHide: true,
          env: {
            ...process.env,
            DEMO_DB_PATH: database,
            PORT: String(port),
            HOST: '127.0.0.1',
            JWT_SECRET: 'demo-start-test',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      server.stdout.on('data', (data) => (log += data));
      server.stderr.on('data', (data) => (log += data));
      let ready = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        try {
          const response = await fetch(
            `http://127.0.0.1:${port}/api/auth/login`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: 'tmchan',
                password: 'tmchan123!',
              }),
            },
          );
          const body = await response.json();
          assert.equal(body.success, true);
          ready = true;
          break;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
      assert.ok(ready, log);
      assert.match(
        log,
        run === 0 ? /Created demo database/ : /Reusing demo database/,
      );
      await stop();
      const db = new Database(database);
      try {
        assert.equal(db.prepare('SELECT COUNT(*) n FROM Accounts').get().n, 12);
        if (run === 0)
          db.prepare(
            "UPDATE Users SET Phone_No='PRESERVED' WHERE User_ID=(SELECT User_ID FROM Accounts WHERE Username='tmchan')",
          ).run();
        else
          assert.equal(
            db
              .prepare(
                "SELECT Phone_No FROM Users WHERE User_ID=(SELECT User_ID FROM Accounts WHERE Username='tmchan')",
              )
              .get().Phone_No,
            'PRESERVED',
          );
        assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
        assert.deepEqual(db.pragma('foreign_key_check'), []);
      } finally {
        db.close();
      }
    }
  } finally {
    await stop();
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
