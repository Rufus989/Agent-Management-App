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
  const user = await db.createUser({ name, email, passwordHash, role: 'owner' });
  const account = await db.createAccount({ name: 'Hermes Demo Shop', tier: 'pro', ownerUserId: user.id });
  await db.setUserAccount(user.id, account.id);
  console.log(`Created owner user: ${email} / ${password}`);
}

createAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
