const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { ensureRole, ensureHasAccount } = require('../middleware');
const router = express.Router();

const ASSIGNABLE_ROLES = ['dispatcher', 'tech'];

router.use(ensureHasAccount);

// Owner and dispatcher both need to see who's on the team (dispatcher has to
// know which techs exist to assign them to a truck) — only the owner can
// change membership.
router.get('/', ensureRole('owner', 'dispatcher'), async (req, res) => {
  try {
    const team = await db.getTeamByAccount(req.session.user.accountId);
    res.json(team);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load team' });
  }
});

router.post('/', ensureRole('owner'), async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (!ASSIGNABLE_ROLES.includes(role)) {
      return res.status(400).json({ error: `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}` });
    }
    const existing = await db.getUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already in use' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.createUser({ name, email, passwordHash, role, accountId: req.session.user.accountId });
    res.status(201).json({ id: result.id, name, email, role });
  } catch (error) {
    console.error('Team create error', error);
    res.status(500).json({ error: 'Failed to add team member' });
  }
});

router.put('/:id/role', ensureRole('owner'), async (req, res) => {
  try {
    const { role } = req.body;
    if (!ASSIGNABLE_ROLES.includes(role)) {
      return res.status(400).json({ error: `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}` });
    }
    const member = await db.getUserById(req.params.id);
    if (!member || member.account_id !== req.session.user.accountId) {
      return res.status(404).json({ error: 'Team member not found' });
    }
    await db.updateUserRole(member.id, role);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update role' });
  }
});

router.delete('/:id', ensureRole('owner'), async (req, res) => {
  try {
    const member = await db.getUserById(req.params.id);
    if (!member || member.account_id !== req.session.user.accountId) {
      return res.status(404).json({ error: 'Team member not found' });
    }
    if (member.id === req.session.user.id) {
      return res.status(400).json({ error: "Can't remove yourself." });
    }
    await db.deleteUser(member.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove team member' });
  }
});

module.exports = router;
