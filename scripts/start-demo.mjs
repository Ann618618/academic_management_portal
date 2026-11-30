import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { initializeDatabase } from "./init-db.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const database = path.resolve(
  process.env.DEMO_DB_PATH || path.join(root, "demo.db"),
);
const existing = fs.existsSync(database);
if (!existing) initializeDatabase(database);

// This command deliberately runs a local demo with HTTP cookies.
// Use start:prod with explicit configuration for a deployed environment.
process.env.DB_PATH = database;
process.env.NODE_ENV = "development";
process.env.HOST ||= "127.0.0.1";
process.env.UPLOAD_DIR ||= path.join(path.dirname(database), "demo-uploads");

console.log(`${existing ? "Reusing" : "Created"} demo database: ${database}`);
console.log(
  "Seed accounts: Student tmchan / tmchan123!; Staff alexwong / alexwong123!",
);
console.log(
  "Existing data and changed passwords are preserved. Open http://localhost:5173.",
);
await import(pathToFileURL(path.join(root, "backend/dist/main.js")).href);
