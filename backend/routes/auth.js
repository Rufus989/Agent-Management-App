const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const router = express.Router();

// Manual for now — there's no payment processor wired up. An owner can be
// moved to a higher tier by hand (or by a future billing webhook); this map
// is where server-side limits (e.g. board.js truck caps) read the ceiling.
const TIERS = { trial: { maxTrucks: 2 }, basic: { maxTrucks: 6 }, pro: { maxTrucks: 50 } };

async function sessionPayload(user) {
  const account = user.account_id ? await db.getAccountById(user.account_id) : null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    accountId: user.account_id || null,
    accountName: account ? account.name : null,
    tier: account ? account.tier : null,
  };
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, companyName } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const existing = await db.getUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already in use' });
    }

    // Registering directly (not via a team invite) makes you the owner of a
    // new account — the "main subscriber" who can add dispatchers and techs.
    const passwordHash = await bcrypt.hash(password, 10);
    const userResult = await db.createUser({ name, email, passwordHash, role: 'owner' });
    const accountResult = await db.createAccount({
      name: companyName || `${name}'s shop`,
      tier: 'trial',
      ownerUserId: userResult.id,
    });
    await db.setUserAccount(userResult.id, accountResult.id);

    const user = await db.getUserById(userResult.id);
    req.session.user = await sessionPayload(user);
    res.status(201).json({ user: req.session.user });
  } catch (error) {
    console.error('Registration error', error);
    res.status(500).json({ error: 'Could not register' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await db.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    req.session.user = await sessionPayload(user);
    res.json({ user: req.session.user });
  } catch (error) {
    console.error('Login error', error);
    res.status(500).json({ error: 'Could not log in' });
  }
});

router.get('/me', async (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ authenticated: false });
  }
  // Re-read so a tier change or role change by the owner shows up without
  // forcing a re-login.
  const user = await db.getUserById(req.session.user.id);
  if (!user) {
    req.session.destroy(() => {});
    return res.status(401).json({ authenticated: false });
  }
  req.session.user = await sessionPayload(user);
  res.json({ authenticated: true, user: req.session.user, tierLimits: TIERS[req.session.user.tier] || null });
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to log out' });
    }
    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

module.exports = router;
module.exports.TIERS = TIERS;
