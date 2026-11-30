import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
export const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const UPLOAD_ROOT = resolve(process.env.UPLOAD_DIR || resolve(PROJECT_ROOT, 'backend/uploads'));
