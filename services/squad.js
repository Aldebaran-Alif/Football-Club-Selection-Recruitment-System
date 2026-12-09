const { getDb } = require('../database/db');
const { getFormationQuotas, normalizePosition } = require('./formation');
const { getApplicantsForClub, rankApplicants } = require('./ranking');

function getAcceptedPlayers(clubId) {
  const db = getDb();
  return db.prepare(`
    SELECT p.*, a.id as application_id, ra.role, ra.pitch_slot
    FROM roster_assignments ra
    JOIN players p ON p.id = ra.player_id
    JOIN applications a ON a.player_id = p.id AND a.club_id = ra.club_id
    WHERE ra.club_id = ? AND ra.role IN ('starter', 'sub')
    ORDER BY ra.role, ra.pitch_slot
  `).all(clubId);
}

function getStandbyPlayers(clubId) {
  const db = getDb();
  return db.prepare(`
    SELECT p.*, a.id as application_id, ra.role
    FROM roster_assignments ra
    JOIN players p ON p.id = ra.player_id
    JOIN applications a ON a.player_id = p.id AND a.club_id = ra.club_id
    WHERE ra.club_id = ? AND ra.role = 'standby'
    ORDER BY ra.id
  `).all(clubId);
}

function getConflictWarnings(clubId) {
  const db = getDb();
  const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  if (!club) return [];

  const quotas = getFormationQuotas(club.formation);
  const accepted = getAcceptedPlayers(clubId);
  const warnings = [];

  const counts = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  const starterCounts = { GK: 0, DEF: 0, MID: 0, FWD: 0 };

  for (const p of accepted) {
    const pos = normalizePosition(p.primary_position);
    if (counts[pos] !== undefined) counts[pos]++;
    if (p.role === 'starter' && starterCounts[pos] !== undefined) starterCounts[pos]++;
  }

  const posLabels = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };

  for (const [pos, required] of Object.entries(quotas)) {
    if (pos === 'GK') continue;
    if (starterCounts[pos] > required) {
      warnings.push(
        `Warning: ${starterCounts[pos]} ${posLabels[pos]}s in starting lineup for ${club.formation} (max ${required} starters)`
      );
    }
  }

  for (const [pos, required] of Object.entries(quotas)) {
    if (counts[pos] < required) {
      warnings.push(`Critical: ${counts[pos]} ${posLabels[pos]}(s) — ${required} required for ${club.formation}`);
    } else if (counts[pos] > required + 2) {
      warnings.push(
        `Warning: ${counts[pos]} ${posLabels[pos]}s accepted for ${club.formation} (formation needs ${required})`
      );
    }
  }

  if (accepted.length >= club.max_squad) {
    warnings.push(`Squad full: ${accepted.length}/${club.max_squad} active slots filled`);
  }

  const starters = accepted.filter((p) => p.role === 'starter');
  if (starters.length > 11) {
    warnings.push(`Warning: ${starters.length} starters assigned (max 11)`);
  } else if (starters.length < 11 && accepted.length >= 11) {
    warnings.push(`Critical: Only ${starters.length}/11 starting positions filled`);
  }

  return warnings;
}

function assignJerseyNumbers(clubId) {
  const db = getDb();

  const starters = db.prepare(`
    SELECT ra.id, ra.pitch_slot, p.primary_position
    FROM roster_assignments ra
    JOIN players p ON p.id = ra.player_id
    WHERE ra.club_id = ? AND ra.role = 'starter'
    ORDER BY
      CASE WHEN p.primary_position IN ('GK', 'Goalkeeper') THEN 0 ELSE 1 END,
      CASE WHEN ra.pitch_slot IS NULL THEN 999 ELSE ra.pitch_slot END,
      ra.id
  `).all(clubId);

  const subs = db.prepare(`
    SELECT ra.id FROM roster_assignments ra
    WHERE ra.club_id = ? AND ra.role = 'sub'
    ORDER BY CASE WHEN ra.pitch_slot IS NULL THEN 999 ELSE ra.pitch_slot END, ra.id
  `).all(clubId);

  const standby = db.prepare(`
    SELECT ra.id FROM roster_assignments ra
    WHERE ra.club_id = ? AND ra.role = 'standby'
    ORDER BY ra.id
  `).all(clubId);

  let num = 1;
  const txn = db.transaction(() => {
    for (const row of starters) {
      db.prepare('UPDATE roster_assignments SET jersey_number = ? WHERE id = ?').run(num++, row.id);
    }
    for (const row of subs) {
      db.prepare('UPDATE roster_assignments SET jersey_number = ? WHERE id = ?').run(num++, row.id);
    }
    for (const row of standby) {
      db.prepare('UPDATE roster_assignments SET jersey_number = ? WHERE id = ?').run(num++, row.id);
    }
  });
  txn();
}

function acceptPlayer(applicationId) {
  const db = getDb();
  const app = db.prepare(`
    SELECT a.*, p.status as player_status
    FROM applications a
    JOIN players p ON p.id = a.player_id
    WHERE a.id = ?
  `).get(applicationId);

  if (!app) {
    const err = new Error('Application not found');
    err.status = 404;
    throw err;
  }

  if (app.player_status === 'accepted') {
    const err = new Error('Player already accepted by another club');
    err.status = 400;
    throw err;
  }

  const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(app.club_id);
  const activeCount = db.prepare(`
    SELECT COUNT(*) as c FROM roster_assignments
    WHERE club_id = ? AND role IN ('starter', 'sub')
  `).get(app.club_id).c;

  const txn = db.transaction(() => {
    db.prepare("UPDATE applications SET status = 'accepted' WHERE id = ?").run(applicationId);
    db.prepare("UPDATE players SET status = 'accepted' WHERE id = ?").run(app.player_id);
    db.prepare(`
      UPDATE applications SET status = 'revoked'
      WHERE player_id = ? AND id != ?
    `).run(app.player_id, applicationId);

    const existing = db.prepare(`
      SELECT id FROM roster_assignments WHERE club_id = ? AND player_id = ?
    `).get(app.club_id, app.player_id);

    const role = activeCount < 11 ? 'starter' : activeCount < club.max_squad ? 'sub' : 'standby';

    if (existing) {
      db.prepare('UPDATE roster_assignments SET role = ? WHERE id = ?').run(role, existing.id);
    } else {
      db.prepare(`
        INSERT INTO roster_assignments (club_id, player_id, role)
        VALUES (?, ?, ?)
      `).run(app.club_id, app.player_id, role);
    }
  });

  txn();
  assignJerseyNumbers(app.club_id);
  return getConflictWarnings(app.club_id);
}

function rejectPlayer(applicationId) {
  const db = getDb();
  const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(applicationId);
  if (!app) {
    const err = new Error('Application not found');
    err.status = 404;
    throw err;
  }

  db.prepare("UPDATE applications SET status = 'rejected' WHERE id = ?").run(applicationId);
  return getConflictWarnings(app.club_id);
}

function removePlayer(clubId, playerId) {
  const db = getDb();
  const assignment = db.prepare(`
    SELECT * FROM roster_assignments WHERE club_id = ? AND player_id = ?
  `).get(clubId, playerId);

  if (!assignment) {
    const err = new Error('Player not on roster');
    err.status = 404;
    throw err;
  }

  const player = db.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
  const posGroup = normalizePosition(player.primary_position);

  const txn = db.transaction(() => {
    db.prepare('DELETE FROM roster_assignments WHERE club_id = ? AND player_id = ?').run(clubId, playerId);
    db.prepare(`
      UPDATE applications SET status = 'rejected'
      WHERE club_id = ? AND player_id = ?
    `).run(clubId, playerId);

    const otherAccepted = db.prepare(`
      SELECT COUNT(*) as c FROM applications
      WHERE player_id = ? AND status = 'accepted'
    `).get(playerId).c;

    if (otherAccepted === 0) {
      db.prepare("UPDATE players SET status = 'available' WHERE id = ?").run(playerId);
      db.prepare(`
        UPDATE applications SET status = 'applied'
        WHERE player_id = ? AND status = 'revoked'
      `).run(playerId);
    }

    promoteStandby(clubId, posGroup);
  });

  txn();
  assignJerseyNumbers(clubId);
  return getConflictWarnings(clubId);
}

function promoteStandby(clubId, positionGroup) {
  const db = getDb();
  const club = db.prepare('SELECT max_squad FROM clubs WHERE id = ?').get(clubId);
  const activeCount = db.prepare(`
    SELECT COUNT(*) as c FROM roster_assignments
    WHERE club_id = ? AND role IN ('starter', 'sub')
  `).get(clubId).c;

  if (activeCount >= club.max_squad) return null;

  const standbyList = db.prepare(`
    SELECT ra.*, p.primary_position, p.id as player_id
    FROM roster_assignments ra
    JOIN players p ON p.id = ra.player_id
    WHERE ra.club_id = ? AND ra.role = 'standby'
    ORDER BY ra.id
  `).all(clubId);

  const match = standbyList.find((s) => normalizePosition(s.primary_position) === positionGroup);
  if (!match) return null;

  const role = activeCount < 11 ? 'starter' : 'sub';
  db.prepare('UPDATE roster_assignments SET role = ? WHERE id = ?').run(role, match.id);
  db.prepare(`
    UPDATE applications SET status = 'accepted'
    WHERE club_id = ? AND player_id = ?
  `).run(clubId, match.player_id);

  return match.player_id;
}

function generateStandbyList(clubId) {
  const db = getDb();
  const applicants = getApplicantsForClub(clubId);
  const ranked = rankApplicants(applicants);

  const eligible = ranked.filter(
    (a) => !['accepted', 'revoked'].includes(a.app_status) && a.status !== 'accepted'
  );

  const toStandby = eligible.slice(16, 20);

  const txn = db.transaction(() => {
    db.prepare("DELETE FROM roster_assignments WHERE club_id = ? AND role = 'standby'").run(clubId);

    for (const player of toStandby.slice(0, 4)) {
      const existing = db.prepare(`
        SELECT id FROM roster_assignments WHERE club_id = ? AND player_id = ?
      `).get(clubId, player.id);

      if (existing) {
        db.prepare("UPDATE roster_assignments SET role = 'standby' WHERE id = ?").run(existing.id);
      } else {
        db.prepare(`
          INSERT INTO roster_assignments (club_id, player_id, role)
          VALUES (?, ?, 'standby')
        `).run(clubId, player.id);
      }
      db.prepare("UPDATE players SET status = 'standby' WHERE id = ? AND status = 'available'").run(player.id);
    }
  });

  txn();
  assignJerseyNumbers(clubId);
  return getStandbyPlayers(clubId);
}

function isEligibleCandidate(applicant) {
  return applicant.status !== 'accepted' &&
    !['accepted', 'rejected', 'revoked'].includes(applicant.app_status);
}

function sortCandidates(candidates) {
  return [...candidates].sort((a, b) => {
    if (a.choice_rank !== b.choice_rank) return a.choice_rank - b.choice_rank;
    return b.total_score - a.total_score;
  });
}

function getPositionCounts(clubId) {
  const counts = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of getAcceptedPlayers(clubId)) {
    const pos = normalizePosition(p.primary_position);
    if (counts[pos] !== undefined) counts[pos]++;
  }
  return counts;
}

function buildAutoSelectPlan(clubId) {
  const db = getDb();
  const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  if (!club) return null;

  const quotas = getFormationQuotas(club.formation);
  const ranked = rankApplicants(getApplicantsForClub(clubId));
  const counts = getPositionCounts(clubId);
  const activeCount = getAcceptedPlayers(clubId).length;
  let slotsLeft = club.max_squad - activeCount;

  const picks = [];
  const skipped = [];
  const pickedIds = new Set();

  const tryPick = (candidate, reason) => {
    if (slotsLeft <= 0) return false;
    if (!isEligibleCandidate(candidate)) return false;
    if (pickedIds.has(candidate.id)) return false;

  // Re-check fresh from DB for concurrent accepts
    const fresh = db.prepare('SELECT status FROM players WHERE id = ?').get(candidate.id);
    if (fresh?.status === 'accepted') {
      skipped.push({ name: candidate.name, reason: 'Already accepted elsewhere' });
      return false;
    }

    picks.push({
      application_id: candidate.application_id,
      player_id: candidate.id,
      name: candidate.name,
      position: candidate.primary_position,
      position_group: candidate.position_group,
      choice_rank: candidate.choice_rank,
      total_score: candidate.total_score,
      reason
    });
    pickedIds.add(candidate.id);
    counts[candidate.position_group]++;
    slotsLeft--;
    return true;
  };

  for (const tier of [1, 2, 3]) {
    for (const pos of ['GK', 'DEF', 'MID', 'FWD']) {
      const needed = quotas[pos] - counts[pos];
      if (needed <= 0) continue;

      const candidates = sortCandidates(
        ranked.filter((a) => a.choice_rank === tier && a.position_group === pos && isEligibleCandidate(a))
      );

      for (const c of candidates) {
        if (counts[pos] >= quotas[pos]) break;
        tryPick(c, `Formation ${pos} quota (Choice ${tier})`);
      }
    }
  }

  const remaining = sortCandidates(
    ranked.filter((a) => isEligibleCandidate(a) && !pickedIds.has(a.id))
  );

  for (const c of remaining) {
    if (slotsLeft <= 0) break;
    tryPick(c, 'Best remaining score');
  }

  return {
    club,
    formation: club.formation,
    quotas,
    slots_available: slotsLeft,
    picks,
    skipped,
    warnings: getConflictWarnings(clubId)
  };
}

function autoAcceptSquad(clubId, { clearExisting = false } = {}) {
  const db = getDb();

  if (clearExisting) {
    const txn = db.transaction(() => {
      const onRoster = db.prepare(`
        SELECT player_id FROM roster_assignments WHERE club_id = ?
      `).all(clubId);

      db.prepare('DELETE FROM roster_assignments WHERE club_id = ?').run(clubId);

      for (const { player_id } of onRoster) {
        const otherAccepted = db.prepare(`
          SELECT COUNT(*) as c FROM applications
          WHERE player_id = ? AND status = 'accepted' AND club_id != ?
        `).get(player_id, clubId).c;

        if (otherAccepted === 0) {
          db.prepare("UPDATE players SET status = 'available' WHERE id = ?").run(player_id);
        }
        db.prepare(`
          UPDATE applications SET status = 'applied'
          WHERE club_id = ? AND player_id = ? AND status = 'accepted'
        `).run(clubId, player_id);
        db.prepare(`
          UPDATE applications SET status = 'revoked'
          WHERE player_id = ? AND club_id != ? AND status = 'revoked'
        `).run(player_id, clubId);
      }
    });
    txn();
  }

  const plan = buildAutoSelectPlan(clubId);
  const accepted = [];
  const failed = [...plan.skipped];

  for (const pick of plan.picks) {
    try {
      if (pick.application_id) {
        const app = db.prepare('SELECT status FROM applications WHERE id = ?').get(pick.application_id);
        if (app?.status === 'applied') {
          db.prepare("UPDATE applications SET status = 'invited' WHERE id = ?").run(pick.application_id);
        }
      }
      acceptPlayer(pick.application_id);
      accepted.push(pick);
    } catch (err) {
      failed.push({ name: pick.name, reason: err.message });
    }
  }

  assignJerseyNumbers(clubId);

  return {
    accepted,
    failed,
    plan,
    roster: getRosterForClub(clubId),
    warnings: getConflictWarnings(clubId)
  };
}

function updatePitchSlots(clubId, slots) {
  const db = getDb();
  const txn = db.transaction(() => {
    const active = db.prepare(`
      SELECT player_id FROM roster_assignments
      WHERE club_id = ? AND role IN ('starter', 'sub')
    `).all(clubId);

    const slotPlayerIds = new Set(slots.map((s) => s.player_id));

    for (const { player_id, pitch_slot, role } of slots) {
      const existing = db.prepare(`
        SELECT id FROM roster_assignments WHERE club_id = ? AND player_id = ?
      `).get(clubId, player_id);

      if (existing) {
        db.prepare(`
          UPDATE roster_assignments SET pitch_slot = ?, role = ?
          WHERE id = ?
        `).run(pitch_slot, role || 'starter', existing.id);
      }
    }

    for (const { player_id } of active) {
      if (!slotPlayerIds.has(player_id)) {
        db.prepare(`
          UPDATE roster_assignments SET pitch_slot = NULL, role = 'sub'
          WHERE club_id = ? AND player_id = ?
        `).run(clubId, player_id);
      }
    }
  });
  txn();
  assignJerseyNumbers(clubId);
}

function getRosterForClub(clubId) {
  const db = getDb();
  const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  if (!club) return null;

  const missing = db.prepare(`
    SELECT COUNT(*) as c FROM roster_assignments
    WHERE club_id = ? AND jersey_number IS NULL
  `).get(clubId).c;
  if (missing > 0) assignJerseyNumbers(clubId);

  const players = db.prepare(`
    SELECT p.id, p.name, p.registration_number, p.primary_position, p.secondary_position,
           ra.role, ra.pitch_slot, ra.jersey_number
    FROM roster_assignments ra
    JOIN players p ON p.id = ra.player_id
    WHERE ra.club_id = ?
    ORDER BY
      CASE ra.role WHEN 'starter' THEN 0 WHEN 'sub' THEN 1 ELSE 2 END,
      ra.jersey_number,
      ra.pitch_slot
  `).all(clubId);

  return {
    club,
    starters: players.filter((p) => p.role === 'starter'),
    subs: players.filter((p) => p.role === 'sub'),
    standby: players.filter((p) => p.role === 'standby'),
    warnings: getConflictWarnings(clubId)
  };
}

module.exports = {
  getAcceptedPlayers,
  getStandbyPlayers,
  getConflictWarnings,
  acceptPlayer,
  rejectPlayer,
  removePlayer,
  promoteStandby,
  generateStandbyList,
  updatePitchSlots,
  getRosterForClub,
  buildAutoSelectPlan,
  autoAcceptSquad
};
