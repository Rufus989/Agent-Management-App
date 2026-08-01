const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
const databaseFile = path.join(dataDir, 'hermes.sqlite');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new sqlite3.Database(databaseFile, (err) => {
  if (err) {
    console.error('Failed to open SQLite database', err);
    process.exit(1);
  }
});

const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ id: this.lastID, changes: this.changes });
    });
  });

const all = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

const get = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });

const createAgentsTable = `
CREATE TABLE IF NOT EXISTS agents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  status TEXT DEFAULT 'active',
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`;

const createUsersTable = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  account_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`;

// One accounts row per paying subscriber ("shop"). tier is a plain data field
// enforced server-side (e.g. truck/seat limits) — there is no payment
// processor wired up, so nothing here actually charges anyone or changes
// tier automatically. Upgrading tier is a manual admin action until a real
// billing provider is integrated.
const createAccountsTable = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'trial',
  owner_user_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`;

// One row per account per service date. The board (trucks, calls, computed
// routes) is a single JSON document — same shape the dispatch-board client
// already builds client-side — so the optimizer keeps running in the
// browser and the server's job is auth + storage, not re-implementing it.
const createBoardsTable = `
CREATE TABLE IF NOT EXISTS boards (
  account_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  payload TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, date)
);
`;

// Existing installs may have a users table from before account_id/role
// expansion. CREATE TABLE IF NOT EXISTS won't retrofit those, so check and
// add the column by hand.
function ensureColumn(table, column, ddl) {
  return new Promise((resolve, reject) => {
    db.all(`PRAGMA table_info(${table})`, [], (err, rows) => {
      if (err) return reject(err);
      if (rows.some((r) => r.name === column)) return resolve();
      db.run(`ALTER TABLE ${table} ADD COLUMN ${ddl}`, [], (err2) => {
        if (err2) return reject(err2);
        resolve();
      });
    });
  });
}

db.serialize(() => {
  db.run(createAgentsTable, (err) => {
    if (err) console.error('Error creating agents table', err);
  });
  db.run(createUsersTable, (err) => {
    if (err) console.error('Error creating users table', err);
  });
  db.run(createAccountsTable, (err) => {
    if (err) console.error('Error creating accounts table', err);
  });
  db.run(createBoardsTable, (err) => {
    if (err) console.error('Error creating boards table', err);
  });
  ensureColumn('users', 'account_id', 'account_id INTEGER').catch((err) =>
    console.error('Error migrating users.account_id', err)
  );
});

module.exports = {
  getAllAgents: () => all('SELECT * FROM agents ORDER BY created_at DESC'),
  getAgentById: (id) => get('SELECT * FROM agents WHERE id = ?', [id]),
  createAgent: ({ name, email, phone, status, notes }) =>
    run(
      'INSERT INTO agents (name, email, phone, status, notes) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone, status || 'active', notes]
    ),
  updateAgent: (id, { name, email, phone, status, notes }) =>
    run(
      'UPDATE agents SET name = ?, email = ?, phone = ?, status = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [name, email, phone, status, notes, id]
    ),
  deleteAgent: (id) => run('DELETE FROM agents WHERE id = ?', [id]),

  getUserByEmail: (email) => get('SELECT * FROM users WHERE email = ?', [email]),
  getUserById: (id) => get('SELECT * FROM users WHERE id = ?', [id]),
  createUser: ({ name, email, passwordHash, role = 'user', accountId = null }) =>
    run(
      'INSERT INTO users (name, email, password_hash, role, account_id) VALUES (?, ?, ?, ?, ?)',
      [name, email, passwordHash, role, accountId]
    ),
  setUserAccount: (id, accountId) => run('UPDATE users SET account_id = ? WHERE id = ?', [accountId, id]),
  updateUserRole: (id, role) => run('UPDATE users SET role = ? WHERE id = ?', [role, id]),
  deleteUser: (id) => run('DELETE FROM users WHERE id = ?', [id]),
  getTeamByAccount: (accountId) =>
    all('SELECT id, name, email, role, created_at FROM users WHERE account_id = ? ORDER BY created_at ASC', [accountId]),

  createAccount: ({ name, tier = 'trial', ownerUserId = null }) =>
    run('INSERT INTO accounts (name, tier, owner_user_id) VALUES (?, ?, ?)', [name, tier, ownerUserId]),
  getAccountById: (id) => get('SELECT * FROM accounts WHERE id = ?', [id]),
  updateAccountTier: (id, tier) => run('UPDATE accounts SET tier = ? WHERE id = ?', [tier, id]),

  getBoard: (accountId, date) => get('SELECT * FROM boards WHERE account_id = ? AND date = ?', [accountId, date]),
  upsertBoard: (accountId, date, payloadJson, rev) =>
    run(
      `INSERT INTO boards (account_id, date, payload, rev, updated_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(account_id, date) DO UPDATE SET payload = excluded.payload, rev = excluded.rev, updated_at = CURRENT_TIMESTAMP`,
      [accountId, date, payloadJson, rev]
    ),
};
