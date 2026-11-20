// Every test file works on its own temporary copy of data/local, so tests never modify tracked data.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roundone-data-'));
fs.cpSync(path.resolve(process.cwd(), 'data/local'), tmp, { recursive: true });
process.env.LOCAL_DATA_DIR = tmp;
