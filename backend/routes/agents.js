const express = require('express');
const db = require('../db');
const { ensureRole } = require('../middleware');
const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const agents = await db.getAllAgents();
    res.json(agents);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load agents' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const agent = await db.getAgentById(req.params.id);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    res.json(agent);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load agent' });
  }
});

router.post('/', ensureRole('owner', 'dispatcher'), async (req, res) => {
  try {
    const { name, email, phone, status, notes } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const result = await db.createAgent({ name, email, phone, status, notes });
    res.status(201).json({ id: result.id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create agent' });
  }
});

router.put('/:id', ensureRole('owner', 'dispatcher'), async (req, res) => {
  try {
    const { name, email, phone, status, notes } = req.body;
    const existing = await db.getAgentById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Agent not found' });
    await db.updateAgent(req.params.id, { name, email, phone, status, notes });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update agent' });
  }
});

router.delete('/:id', ensureRole('owner', 'dispatcher'), async (req, res) => {
  try {
    const existing = await db.getAgentById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Agent not found' });
    await db.deleteAgent(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete agent' });
  }
});

module.exports = router;
