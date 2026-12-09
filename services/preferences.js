const { getDb } = require('../database/db');
const { getApplicantsForClub, rankApplicants } = require('./ranking');

function getVisibleApplicants(clubId, choiceTier = null) {
  const all = getApplicantsForClub(clubId);
  const ranked = rankApplicants(all);

  if (choiceTier) {
    return ranked.filter((a) => a.choice_rank === parseInt(choiceTier, 10));
  }

  const accepted = ranked.filter((a) => a.app_status === 'accepted');
  const visible = [...accepted];

  for (const tier of [1, 2, 3]) {
    const tierApps = ranked.filter(
      (a) => a.choice_rank === tier && !['rejected', 'revoked'].includes(a.app_status)
    );
    const tierAccepted = tierApps.filter((a) => a.app_status === 'accepted').length;
    const club = getDb().prepare('SELECT max_squad FROM clubs WHERE id = ?').get(clubId);
    const slotsRemaining = (club?.max_squad || 16) - accepted.length;

    if (tierAccepted < tierApps.length || slotsRemaining > 0) {
      for (const app of tierApps) {
        if (!visible.find((v) => v.application_id === app.application_id)) {
          visible.push(app);
        }
      }
    }
  }

  return visible.sort((a, b) => {
    if (a.choice_rank !== b.choice_rank) return a.choice_rank - b.choice_rank;
    return b.total_score - a.total_score;
  });
}

module.exports = { getVisibleApplicants };
