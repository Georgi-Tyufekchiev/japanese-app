/**
 * Whether SQLite's `'localtime'` agrees with JavaScript's local time on this machine. On Windows a `TZ=` override
 * (for example `TZ=Pacific/Auckland`) changes Node's zone but not SQLite's, which then reads localtime as UTC, so the
 * tests that compare the two (localDays, dbBudget's capture) would fail for that reason only. Those tests are skipped
 * when the zones disagree; in the default zone they run. docs/db-performance.md D5.
 */
const INSTANTS = ['2026-01-15T12:00:00.000Z', '2026-07-15T12:00:00.000Z'];

function sqliteAgreesWithJsZone() {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  try {
    return INSTANTS.every((iso) => {
      const sqlite = db.prepare("SELECT datetime(?, 'localtime') AS t").get(iso).t;
      const d = new Date(iso);
      const pad = (n) => String(n).padStart(2, '0');
      const js = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      return sqlite === js;
    });
  } finally {
    db.close();
  }
}

module.exports = { sqliteAgreesWithJsZone };
