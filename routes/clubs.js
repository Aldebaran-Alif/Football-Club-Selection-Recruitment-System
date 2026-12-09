const express = require('express');
const { getDb } = require('../database/db');

const router = express.Router();

router.get('/', (_req, res) => {
  const db = getDb();
  const clubs = db.prepare('SELECT id, name, formation, max_squad FROM clubs ORDER BY name').all();
  res.json(clubs);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id);
  if (!club) return res.status(404).json({ error: 'Club not found' });
  res.json(club);
});

module.exports = router;
