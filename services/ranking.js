const { getDb } = require('../database/db');
const { normalizePosition } = require('./formation');

function normalizeHeight(height) {
  return Math.min(100, Math.max(0, ((height - 150) / 50) * 100));
}

function normalizeWeight(weight) {
  return Math.min(100, Math.max(0, ((weight - 50) / 50) * 100));
}

function sprintBonus(sprint100m) {
  if (!sprint100m) return 0;
  const bonus = ((15 - sprint100m) / 5) * 100;
  return Math.min(100, Math.max(0, bonus));
}

function computePlayerScore(player, trial) {
  const baseScore =
    player.speed * 0.25 +
    player.stamina * 0.25 +
    normalizeHeight(player.height) * 0.15 +
    normalizeWeight(player.weight) * 0.1;

  let trialBonusScore = 0;
  if (trial && (player.app_status === 'invited' || player.app_status === 'accepted')) {
    trialBonusScore =
      (trial.passing_accuracy || 0) * 0.15 +
      (trial.shooting_power || 0) * 0.1 +
      sprintBonus(trial.sprint_100m) * 0.1;
  }

  return Math.round((baseScore + trialBonusScore) * 100) / 100;
}

function getApplicantsForClub(clubId, choiceTier = null) {
  const db = getDb();
  let query = `
    SELECT p.*, a.id as application_id, a.choice_rank, a.status as app_status, a.club_id,
           t.sprint_100m, t.passing_accuracy, t.shooting_power, t.notes
    FROM applications a
    JOIN players p ON p.id = a.player_id
    LEFT JOIN trial_scores t ON t.player_id = p.id
    WHERE a.club_id = ? AND a.status NOT IN ('revoked')
  `;
  const params = [clubId];

  if (choiceTier) {
    query += ' AND a.choice_rank = ?';
    params.push(choiceTier);
  }

  query += ' ORDER BY a.choice_rank ASC';

  const rows = db.prepare(query).all(...params);
  return rows.map((row) => ({
    ...row,
    total_score: computePlayerScore(row, row),
    position_group: normalizePosition(row.primary_position)
  }));
}

function rankApplicants(applicants) {
  const byPosition = {};
  for (const app of applicants) {
    const pos = app.position_group;
    if (!byPosition[pos]) byPosition[pos] = [];
    byPosition[pos].push(app);
  }

  for (const pos of Object.keys(byPosition)) {
    byPosition[pos].sort((a, b) => {
      if (a.choice_rank !== b.choice_rank) return a.choice_rank - b.choice_rank;
      return b.total_score - a.total_score;
    });
    byPosition[pos].forEach((p, i) => {
      p.position_rank = i + 1;
    });
  }

  const ranked = Object.values(byPosition).flat();
  ranked.sort((a, b) => {
    if (a.choice_rank !== b.choice_rank) return a.choice_rank - b.choice_rank;
    if (a.position_group !== b.position_group) return a.position_group.localeCompare(b.position_group);
    return b.total_score - a.total_score;
  });

  return ranked;
}

function getPlayerRankings(regNumber) {
  const db = getDb();
  const player = db.prepare('SELECT * FROM players WHERE registration_number = ?').get(regNumber);
  if (!player) return null;

  const applications = db.prepare(`
    SELECT a.*, c.name as club_name, c.formation
    FROM applications a
    JOIN clubs c ON c.id = a.club_id
    WHERE a.player_id = ? AND a.status NOT IN ('revoked')
    ORDER BY a.choice_rank
  `).all(player.id);

  const posGroup = normalizePosition(player.primary_position);
  const rankings = [];

  for (const app of applications) {
    const applicants = getApplicantsForClub(app.club_id);
    const ranked = rankApplicants(applicants);
    const inPosition = ranked.filter((r) => r.position_group === posGroup);
    const idx = inPosition.findIndex((r) => r.id === player.id);
    rankings.push({
      club_id: app.club_id,
      club_name: app.club_name,
      choice_rank: app.choice_rank,
      application_status: app.status,
      position: player.primary_position,
      position_rank: idx >= 0 ? idx + 1 : null,
      total_in_position: inPosition.length,
      total_score: idx >= 0 ? inPosition[idx].total_score : null
    });
  }

  return { player, rankings };
}

module.exports = {
  computePlayerScore,
  getApplicantsForClub,
  rankApplicants,
  getPlayerRankings
};
