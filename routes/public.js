const express = require('express');
const { getConfig } = require('../services/countdown');
const { getRosterForClub } = require('../services/squad');
const { getPitchSlots, FORMATIONS } = require('../services/formation');

const router = express.Router();

router.get('/config', (_req, res) => {
  res.json(getConfig());
});

router.get('/roster/:clubId', (req, res) => {
  const config = getConfig();
  const roster = getRosterForClub(parseInt(req.params.clubId, 10));
  if (!roster) return res.status(404).json({ error: 'Club not found' });

  const hasRoster = (roster.starters?.length || 0) + (roster.subs?.length || 0) > 0;
  const canView = config.roster_published || config.is_locked || hasRoster;

  res.json({
    ...roster,
    is_locked: config.is_locked,
    roster_published: config.roster_published,
    can_view: canView,
    is_preview: hasRoster && !config.roster_published && !config.is_locked,
    pitch_slots: getPitchSlots(roster.club.formation),
    formations: Object.keys(FORMATIONS)
  });
});

module.exports = router;
