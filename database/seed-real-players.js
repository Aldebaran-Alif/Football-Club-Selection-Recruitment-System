/**
 * Replaces all player/application/trial/roster data with dummy test data
 * based on real football players and their real physical/in-game attributes.
 *
 * Source: EA Sports FC 26 player dataset (SoFIFA), via
 * https://github.com/ismailoksuz/EAFC26-DataHub (data/players.csv), retrieved 2026-12-09.
 * Height (cm), weight (kg), position, sprint speed and stamina come from that dataset.
 * Trial scores are generated deterministically from those attributes for testing.
 *
 * Run: npm run seed:real        (adds --force)
 *      node database/seed-real-players.js --force
 */
const fs = require('fs');
const path = require('path');
const { getDb } = require('./db');

const DATA_PATH = path.join(__dirname, 'real-players.json');
const players = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

const force = process.argv.includes('--force');
const year = new Date().getFullYear();

// Deterministic PRNG so the dummy data is reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261209);
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const jitter = (value, amount) => Math.max(1, Math.min(99, Math.round(value + (rand() * 2 - 1) * amount)));

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function main() {
  const db = getDb();
  const existing = db.prepare('SELECT COUNT(*) AS c FROM players').get().c;

  if (existing > 0 && !force) {
    console.log(`There are ${existing} players in the database. Use --force to replace all player data.`);
    return;
  }

  if (players.length === 0) {
    throw new Error('real-players.json is empty.');
  }

  const clubs = db.prepare('SELECT id, name FROM clubs ORDER BY id').all();
  if (clubs.length === 0) {
    throw new Error('No clubs found. Start the server once so clubs are seeded.');
  }

  const deleteCounts = {
    roster: db.prepare('SELECT COUNT(*) AS c FROM roster_assignments').get().c,
    trials: db.prepare('SELECT COUNT(*) AS c FROM trial_scores').get().c,
    applications: db.prepare('SELECT COUNT(*) AS c FROM applications').get().c,
    players: existing
  };

  const insertPlayer = db.prepare(`
    INSERT INTO players (registration_number, name, height, weight, speed, stamina, primary_position, secondary_position)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertApp = db.prepare(`
    INSERT INTO applications (player_id, club_id, choice_rank, status)
    VALUES (?, ?, ?, ?)
  `);
  const insertTrial = db.prepare(`
    INSERT INTO trial_scores (player_id, sprint_100m, passing_accuracy, shooting_power, notes)
    VALUES (?, ?, ?, ?, ?)
  `);

  const byPosition = {};
  for (const p of players) {
    (byPosition[p.primary_position] ||= []).push(p);
  }
  for (const pos of Object.keys(byPosition)) {
    byPosition[pos].sort((a, b) => b.overall - a.overall);
  }

  let clubOffset = 0;
  let playerCount = 0;
  let appCount = 0;
  let trialCount = 0;
  const regNumbers = [];

  const txn = db.transaction(() => {
    db.prepare('DELETE FROM roster_assignments').run();
    db.prepare('DELETE FROM trial_scores').run();
    db.prepare('DELETE FROM applications').run();
    db.prepare('DELETE FROM players').run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('players', 'applications', 'trial_scores', 'roster_assignments')").run();
    db.prepare('UPDATE system_config SET reg_counter = 0 WHERE id = 1').run();

    for (const pos of Object.keys(byPosition)) {
      const group = byPosition[pos];
      group.forEach((p, i) => {
        const reg = `FC-${year}-${String(playerCount + 1).padStart(4, '0')}`;
        regNumbers.push(reg);

        const result = insertPlayer.run(
          reg,
          p.name,
          p.height,
          p.weight,
          p.speed,
          p.stamina,
          p.primary_position,
          p.secondary_position || null
        );
        const playerId = result.lastInsertRowid;
        playerCount++;

        // First choice is spread evenly across clubs per position so every
        // club has testable applicants in every position group.
        const firstClub = clubs[(i + clubOffset) % clubs.length].id;
        const otherClubs = shuffle(clubs.map((c) => c.id).filter((id) => id !== firstClub));
        const totalChoices = 1 + randInt(0, 2);
        const choices = [firstClub, ...otherClubs.slice(0, totalChoices - 1)];

        const hasTrial = rand() < 0.55;
        const invited = hasTrial && rand() < 0.7;

        if (invited) {
          const sprint100 = Math.max(9.8, Math.min(15, 15 - (p.speed / 100) * 5 + (rand() - 0.5) * 0.3));
          insertTrial.run(
            playerId,
            Math.round(sprint100 * 100) / 100,
            jitter(p.passing, 6),
            jitter(p.shooting, 6),
            `Auto-generated from FC 26 attributes (${p.club}, ${p.nationality})`
          );
          trialCount++;
        }

        choices.forEach((clubId, rank) => {
          let status = 'applied';
          if (rank === 0 && invited) status = 'invited';
          if (rank > 0 && rand() < 0.08) status = 'rejected';
          insertApp.run(playerId, clubId, rank + 1, status);
          appCount++;
        });
      });
      clubOffset = (clubOffset + group.length) % clubs.length;
    }
  });

  txn();

  console.log('Cleared existing player data:');
  console.log(`  players: ${deleteCounts.players}, applications: ${deleteCounts.applications}, trials: ${deleteCounts.trials}, roster rows: ${deleteCounts.roster}`);
  console.log(`Inserted ${playerCount} real players, ${appCount} applications, ${trialCount} trial scores.`);
  console.log(`Registration numbers: ${regNumbers[0]} .. ${regNumbers[regNumbers.length - 1]}`);
  console.log('');
  for (const club of clubs) {
    const rows = db.prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN status = 'invited' THEN 1 ELSE 0 END) AS invited
      FROM applications WHERE club_id = ?
    `).get(club.id);
    console.log(`  ${club.name}: ${rows.total} applications (${rows.invited} invited)`);
  }
}

main();
