import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { resolveConfig } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
for (const command of ["serve", "build"])
  test(`${command}: blank API configuration uses the local backend; explicit configuration wins`, async () => {
    const old = process.env.VITE_API_PATH;
    try {
      for (const [value, expected] of [
        ["", "http://localhost:3000/api"],
        ["  ", "http://localhost:3000/api"],
        [
          "http://localhost:3456/custom-api",
          "http://localhost:3456/custom-api",
        ],
      ]) {
        process.env.VITE_API_PATH = value;
        const config = await resolveConfig(
          { root, configFile: path.join(root, "vite.config.ts") },
          command,
        );
        assert.equal(
          JSON.parse(config.define["import.meta.env.VITE_API_PATH"]),
          expected,
        );
      }
    } finally {
      if (old === undefined) delete process.env.VITE_API_PATH;
      else process.env.VITE_API_PATH = old;
    }
  });
