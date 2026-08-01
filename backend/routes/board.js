const express = require('express');
const db = require('../db');
const { ensureRole, ensureHasAccount } = require('../middleware');
const { TIERS } = require('./auth');
const router = express.Router();

router.use(ensureHasAccount);

const emptyBoard = (date) => ({
  rev: 0, date, trucks: [], jobs: [], routes: {}, sim: {},
  unassigned: [], alerts: [], dismissed: [], manual: false,
});

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

async function loadBoard(accountId, date) {
  const row = await db.getBoard(accountId, date);
  if (!row) return emptyBoard(date);
  try {
    const parsed = JSON.parse(row.payload);
    parsed.rev = row.rev;
    parsed.date = date;
    return parsed;
  } catch (e) {
    return emptyBoard(date);
  }
}

// A tech never sees the whole board — only the one truck the dispatcher put
// them on, and only the calls on that truck's route today. No name/address
// for anything they're not driving to.
function scopeToTech(board, userId) {
  const truck = (board.trucks || []).find((t) => t.assignedUserId === userId);
  if (!truck) return emptyBoard(board.date);
  const seq = (board.routes || {})[truck.id] || [];
  const jobIds = new Set(seq);
  return {
    rev: board.rev,
    date: board.date,
    trucks: [truck],
    jobs: (board.jobs || []).filter((j) => jobIds.has(j.id)),
    routes: { [truck.id]: seq },
    sim: { [truck.id]: (board.sim || {})[truck.id] || null },
    unassigned: [],
    alerts: [],
    dismissed: [],
    manual: !!board.manual,
  };
}

router.get('/', async (req, res) => {
  try {
    const date = req.query.date || todayISO();
    const board = await loadBoard(req.session.user.accountId, date);
    const role = req.session.user.role === 'admin' ? 'owner' : req.session.user.role;
    if (role === 'tech') {
      return res.json(scopeToTech(board, req.session.user.id));
    }
    if (role !== 'owner' && role !== 'dispatcher') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json(board);
  } catch (error) {
    console.error('Board read error', error);
    res.status(500).json({ error: 'Failed to load board' });
  }
});

router.put('/', ensureRole('owner', 'dispatcher'), async (req, res) => {
  try {
    const date = req.query.date || req.body.date || todayISO();
    const body = req.body || {};
    const tier = req.session.user.tier || 'trial';
    const limit = (TIERS[tier] || TIERS.trial).maxTrucks;
    const truckCount = Array.isArray(body.trucks) ? body.trucks.length : 0;
    if (truckCount > limit) {
      return res.status(402).json({
        error: `Your plan (${tier}) allows up to ${limit} trucks. Remove a truck or ask about upgrading.`,
      });
    }
    const rev = Date.now();
    const payload = { ...body, rev, date };
    await db.upsertBoard(req.session.user.accountId, date, JSON.stringify(payload), rev);
    res.json({ success: true, rev });
  } catch (error) {
    console.error('Board write error', error);
    res.status(500).json({ error: 'Failed to save board' });
  }
});

// The one write a tech is allowed to make: marking their own stop done.
router.patch('/jobs/:jobId/done', async (req, res) => {
  try {
    const date = req.query.date || todayISO();
    const role = req.session.user.role === 'admin' ? 'owner' : req.session.user.role;
    const board = await loadBoard(req.session.user.accountId, date);
    const job = (board.jobs || []).find((j) => j.id === req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Call not found on today\'s board' });

    if (role === 'tech') {
      const truck = (board.trucks || []).find((t) => t.assignedUserId === req.session.user.id);
      const seq = truck ? (board.routes || {})[truck.id] || [] : [];
      if (!seq.includes(job.id)) {
        return res.status(403).json({ error: "That call isn't on your route." });
      }
    } else if (role !== 'owner' && role !== 'dispatcher') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    job.done = typeof req.body.done === 'boolean' ? req.body.done : !job.done;
    const rev = Date.now();
    board.rev = rev;
    await db.upsertBoard(req.session.user.accountId, date, JSON.stringify(board), rev);
    res.json({ success: true, done: job.done });
  } catch (error) {
    console.error('Mark done error', error);
    res.status(500).json({ error: 'Failed to update the call' });
  }
});

module.exports = router;
