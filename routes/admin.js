const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../database/db');
const { getConfig, setDeadline, lockSystem, unlockSystem, publishRosters, unpublishRosters } = require('../services/countdown');
const { getVisibleApplicants } = require('../services/preferences');
const { getApplicantsForClub, rankApplicants } = require('../services/ranking');
const {
  acceptPlayer, rejectPlayer, removePlayer,
  generateStandbyList, updatePitchSlots, getRosterForClub,
  getConflictWarnings, getStandbyPlayers,
  buildAutoSelectPlan, autoAcceptSquad
} = require('../services/squad');
const { FORMATIONS } = require('../services/formation');

const router = express.Router();

function requireAdmin(req, res, next) {
  if (!req.session?.admin) {
    return res.status(401).json({ error: 'Admin authentication required' });
  }
  next();
}

router.post('/login', (req, res) => {
  const { password } = req.body;
  const db = getDb();
  const config = db.prepare('SELECT admin_password_hash FROM system_config WHERE id = 1').get();

  if (!bcrypt.compareSync(password, config.admin_password_hash)) {
    return res.status(401).json({ error: 'Invalid password' });
  }

  req.session.admin = true;
  res.json({ success: true });
});

router.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

router.get('/session', (req, res) => {
  res.json({ authenticated: !!req.session?.admin });
});

router.get('/applicants', requireAdmin, (req, res) => {
  const clubId = parseInt(req.query.club_id, 10);
  const choiceTier = req.query.choice_tier || null;

  if (!clubId) return res.status(400).json({ error: 'club_id required' });

  const applicants = getVisibleApplicants(clubId, choiceTier);
  const warnings = getConflictWarnings(clubId);
  res.json({ applicants, warnings });
});

router.get('/applicants/ranked', requireAdmin, (req, res) => {
  const clubId = parseInt(req.query.club_id, 10);
  if (!clubId) return res.status(400).json({ error: 'club_id required' });

  const all = getApplicantsForClub(clubId);
  const ranked = rankApplicants(all);
  res.json({ applicants: ranked, warnings: getConflictWarnings(clubId) });
});

router.get('/auto-select/:clubId', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.clubId, 10);
  const plan = buildAutoSelectPlan(clubId);
  if (!plan) return res.status(404).json({ error: 'Club not found' });
  res.json(plan);
});

router.post('/auto-select/:clubId', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.clubId, 10);
  const clearExisting = !!req.body?.clear_existing;
  const result = autoAcceptSquad(clubId, { clearExisting });
  res.json(result);
});

router.patch('/applications/:id', requireAdmin, (req, res) => {
  const { status } = req.body;
  const db = getDb();
  const appId = parseInt(req.params.id, 10);

  if (status === 'invited') {
    db.prepare("UPDATE applications SET status = 'invited' WHERE id = ?").run(appId);
    const app = db.prepare('SELECT club_id FROM applications WHERE id = ?').get(appId);
    return res.json({ success: true, warnings: getConflictWarnings(app.club_id) });
  }

  if (status === 'accepted') {
    const warnings = acceptPlayer(appId);
    return res.json({ success: true, warnings });
  }

  if (status === 'rejected') {
    const warnings = rejectPlayer(appId);
    return res.json({ success: true, warnings });
  }

  res.status(400).json({ error: 'Invalid status' });
});

router.put('/trials/:playerId', requireAdmin, (req, res) => {
  const playerId = parseInt(req.params.playerId, 10);
  const { sprint_100m, passing_accuracy, shooting_power, notes } = req.body;
  const db = getDb();

  const existing = db.prepare('SELECT player_id FROM trial_scores WHERE player_id = ?').get(playerId);
  if (existing) {
    db.prepare(`
      UPDATE trial_scores SET sprint_100m=?, passing_accuracy=?, shooting_power=?, notes=?
      WHERE player_id = ?
    `).run(sprint_100m, passing_accuracy, shooting_power, notes || null, playerId);
  } else {
    db.prepare(`
      INSERT INTO trial_scores (player_id, sprint_100m, passing_accuracy, shooting_power, notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(playerId, sprint_100m, passing_accuracy, shooting_power, notes || null);
  }

  res.json({ success: true });
});

router.patch('/clubs/:id', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.id, 10);
  const { formation, name, max_squad } = req.body;
  const db = getDb();

  const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  if (!club) return res.status(404).json({ error: 'Club not found' });

  if (formation !== undefined) {
    if (!FORMATIONS[formation]) {
      return res.status(400).json({ error: 'Invalid formation' });
    }
    db.prepare('UPDATE clubs SET formation = ? WHERE id = ?').run(formation, clubId);
  }

  if (name !== undefined && name.trim()) {
    db.prepare('UPDATE clubs SET name = ? WHERE id = ?').run(name.trim(), clubId);
  }

  if (max_squad !== undefined) {
    const max = parseInt(max_squad, 10);
    if (max < 11 || max > 30) {
      return res.status(400).json({ error: 'max_squad must be between 11 and 30' });
    }
    db.prepare('UPDATE clubs SET max_squad = ? WHERE id = ?').run(max, clubId);
  }

  const updated = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  res.json({ club: updated, warnings: getConflictWarnings(clubId) });
});

router.post('/standby/:clubId', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.clubId, 10);
  const standby = generateStandbyList(clubId);
  res.json({ standby, warnings: getConflictWarnings(clubId) });
});

router.get('/roster/:clubId', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.clubId, 10);
  const roster = getRosterForClub(clubId);
  if (!roster) return res.status(404).json({ error: 'Club not found' });
  const { getPitchSlots } = require('../services/formation');
  res.json({
    ...roster,
    pitch_slots: getPitchSlots(roster.club.formation)
  });
});

router.patch('/roster/:clubId/slots', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.clubId, 10);
  const { slots } = req.body;
  updatePitchSlots(clubId, slots);
  res.json(getRosterForClub(clubId));
});

router.delete('/roster/:clubId/players/:playerId', requireAdmin, (req, res) => {
  const clubId = parseInt(req.params.clubId, 10);
  const playerId = parseInt(req.params.playerId, 10);
  const warnings = removePlayer(clubId, playerId);
  res.json({ success: true, warnings, standby: getStandbyPlayers(clubId) });
});

router.patch('/config', requireAdmin, (req, res) => {
  const { registration_deadline, lock, unlock, publish_rosters, unpublish_rosters } = req.body;

  if (registration_deadline) {
    setDeadline(registration_deadline);
  }
  if (lock) {
    lockSystem();
  }
  if (unlock) {
    unlockSystem();
  }
  if (publish_rosters) {
    publishRosters();
  }
  if (unpublish_rosters) {
    unpublishRosters();
  }

  res.json(getConfig());
});

router.get('/config', requireAdmin, (_req, res) => {
  res.json(getConfig());
});

module.exports = router;
