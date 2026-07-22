// Removes generated test artifacts and reports (cross-platform).
const fs = require('node:fs');

const dirs = [
  'test-results',
  'allure-results',
  'allure-report',
  'playwright-report',
  'blob-report',
];

for (const dir of dirs) {
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`removed ${dir}/`);
}
