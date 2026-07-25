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
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`;

db.serialize(() => {
  db.run(createAgentsTable, (err) => {
    if (err) {
      console.error('Error creating agents table', err);
    }
  });

  db.run(createUsersTable, (err) => {
    if (err) {
      console.error('Error creating users table', err);
    }
  });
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
  createUser: ({ name, email, passwordHash, role = 'user' }) =>
    run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [name, email, passwordHash, role]),
};
