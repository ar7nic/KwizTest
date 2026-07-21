// Launches Playwright codegen on the start URL from `.env` (BASE_URL + start route, or
// START_URL if set) — so the origin is never hardcoded in package.json.
require('dotenv').config();

const base = process.env.BASE_URL;
const startRoute = '/uk/app/sign-up/long/charlie/age-range';
const url = process.env.START_URL || (base ? `${base}${startRoute}` : undefined);

if (!url) {
  console.error('BASE_URL is not set — copy .env.example to .env and set the stage origin.');
  process.exit(1);
}

const { spawnSync } = require('node:child_process');
const res = spawnSync('npx', ['playwright', 'codegen', url], { stdio: 'inherit', shell: true });
process.exit(res.status ?? 1);
