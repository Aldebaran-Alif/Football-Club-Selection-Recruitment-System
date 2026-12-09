const express = require('express');
const { getDb, generateRegistrationNumber } = require('../database/db');
const { assertNotLocked } = require('../services/countdown');
const { getPlayerRankings } = require('../services/ranking');

const router = express.Router();

const POSITIONS = ['GK', 'DEF', 'MID', 'FWD', 'CB', 'LB', 'RB', 'CM', 'CDM', 'CAM', 'LM', 'RM', 'ST', 'CF', 'LW', 'RW'];

router.post('/', (req, res) => {
  try {
    assertNotLocked();
    const {
      name, height, weight, speed, stamina,
      primary_position, secondary_position, club_choices
    } = req.body;

    if (!name || !height || !weight || !speed || !stamina || !primary_position) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!club_choices || !Array.isArray(club_choices) || club_choices.length < 1 || club_choices.length > 3) {
      return res.status(400).json({ error: 'Select 1 to 3 clubs in order of preference' });
    }

    const uniqueClubs = [...new Set(club_choices)];
    if (uniqueClubs.length !== club_choices.length) {
      return res.status(400).json({ error: 'Club choices must be distinct' });
    }

    const db = getDb();
    for (const clubId of club_choices) {
      const club = db.prepare('SELECT id FROM clubs WHERE id = ?').get(clubId);
      if (!club) return res.status(400).json({ error: `Invalid club ID: ${clubId}` });
    }

    const regNumber = generateRegistrationNumber();

    const txn = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO players (registration_number, name, height, weight, speed, stamina, primary_position, secondary_position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(regNumber, name, height, weight, speed, stamina, primary_position, secondary_position || null);

      const playerId = result.lastInsertRowid;
      const insertApp = db.prepare(`
        INSERT INTO applications (player_id, club_id, choice_rank, status)
        VALUES (?, ?, ?, 'applied')
      `);

      club_choices.forEach((clubId, i) => {
        insertApp.run(playerId, clubId, i + 1);
      });

      return { id: playerId, registration_number: regNumber };
    });

    const player = txn();
    res.status(201).json(player);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/:regNumber', (req, res) => {
  const db = getDb();
  const player = db.prepare('SELECT * FROM players WHERE registration_number = ?').get(req.params.regNumber);
  if (!player) return res.status(404).json({ error: 'Player not found' });

  const applications = db.prepare(`
    SELECT a.*, c.name as club_name
    FROM applications a
    JOIN clubs c ON c.id = a.club_id
    WHERE a.player_id = ?
    ORDER BY a.choice_rank
  `).all(player.id);

  res.json({ ...player, applications });
});

router.get('/:regNumber/rankings', (req, res) => {
  const data = getPlayerRankings(req.params.regNumber);
  if (!data) return res.status(404).json({ error: 'Player not found' });
  res.json(data);
});

router.put('/:regNumber', (req, res) => {
  try {
    assertNotLocked();
    const db = getDb();
    const player = db.prepare('SELECT * FROM players WHERE registration_number = ?').get(req.params.regNumber);
    if (!player) return res.status(404).json({ error: 'Player not found' });

    const {
      name, height, weight, speed, stamina,
      primary_position, secondary_position, club_choices
    } = req.body;

    const txn = db.transaction(() => {
      db.prepare(`
        UPDATE players SET name=?, height=?, weight=?, speed=?, stamina=?,
        primary_position=?, secondary_position=?
        WHERE id = ?
      `).run(name, height, weight, speed, stamina, primary_position, secondary_position || null, player.id);

      if (club_choices && Array.isArray(club_choices)) {
        db.prepare('DELETE FROM applications WHERE player_id = ?').run(player.id);
        const insertApp = db.prepare(`
          INSERT INTO applications (player_id, club_id, choice_rank, status)
          VALUES (?, ?, ?, 'applied')
        `);
        club_choices.forEach((clubId, i) => {
          insertApp.run(player.id, clubId, i + 1);
        });
      }
    });

    txn();
    const updated = db.prepare('SELECT * FROM players WHERE id = ?').get(player.id);
    res.json(updated);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/meta/positions', (_req, res) => {
  res.json(POSITIONS);
});

module.exports = router;
