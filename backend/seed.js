const bcrypt = require('bcryptjs');
const db = require('./db');

async function createAdmin() {
  const email = 'admin@hermes.com';
  const name = 'Admin';
  const password = 'Password123!';

  const existing = await db.getUserByEmail(email);
  if (existing) {
    console.log(`Admin user already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await db.createUser({ name, email, passwordHash, role: 'admin' });
  console.log(`Created admin user: ${email} / ${password}`);
}

createAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
