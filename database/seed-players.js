/**
 * Seeds many dummy test players with applications across all clubs.
 * Run: npm run seed:players:force
 */
const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'database.sqlite');

const FIRST = ['Alex', 'Ben', 'Chris', 'Dan', 'Evan', 'Finn', 'Greg', 'Hugo', 'Ivan', 'Jake', 'Kyle', 'Liam', 'Max', 'Noah', 'Owen', 'Paul', 'Quinn', 'Ryan', 'Sam', 'Tom', 'Uma', 'Vic', 'Will', 'Xavi', 'Yuki', 'Zane', 'Adam', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fajar', 'Gita', 'Hadi', 'Indra', 'Joko', 'Kartika', 'Lina', 'Made', 'Nina'];
const LAST = ['Santoso', 'Wijaya', 'Pratama', 'Kusuma', 'Putra', 'Hartono', 'Lestari', 'Nugroho', 'Rahman', 'Siregar', 'Tanaka', 'Silva', 'Garcia', 'Müller', 'Smith', 'Brown', 'Lee', 'Kim', 'Patel', 'Singh'];

const POSITION_POOL = [
  ...Array(10).fill('GK'),
  ...Array(8).fill('CB'), ...Array(5).fill('LB'), ...Array(5).fill('RB'), ...Array(4).fill('DEF'),
  ...Array(6).fill('CDM'), ...Array(10).fill('CM'), ...Array(6).fill('CAM'),
  ...Array(5).fill('LM'), ...Array(5).fill('RM'), ...Array(4).fill('MID'),
  ...Array(10).fill('ST'), ...Array(5).fill('CF'),
  ...Array(6).fill('LW'), ...Array(6).fill('RW'), ...Array(5).fill('FWD')
];

const SECONDARY = {
  GK: null, CB: 'DEF', LB: 'LM', RB: 'RM', DEF: 'CB',
  CDM: 'CM', CM: 'CAM', CAM: 'CM', LM: 'LW', RM: 'RW', MID: 'CM',
  ST: 'CF', CF: 'ST', LW: 'ST', RW: 'ST', FWD: 'ST'
};

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generatePlayers(count) {
  const players = [];
  const positions = shuffle(POSITION_POOL).slice(0, count);

  for (let i = 0; i < count; i++) {
    const primary = positions[i] || POSITION_POOL[i % POSITION_POOL.length];
    const fn = FIRST[i % FIRST.length];
    const ln = LAST[Math.floor(i / FIRST.length) % LAST.length];
    players.push({
      name: `Test ${fn} ${ln} ${String(i + 1).padStart(3, '0')}`,
      height: rand(165, 198),
      weight: rand(58, 92),
      speed: rand(45, 95),
      stamina: rand(50, 95),
      primary,
      secondary: SECONDARY[primary] || null
    });
  }
  return players;
}

function generateRegNumber(db, year) {
  const row = db.prepare('SELECT reg_counter FROM system_config WHERE id = 1').get();
  const next = (row?.reg_counter || 0) + 1;
  db.prepare('UPDATE system_config SET reg_counter = ? WHERE id = 1').run(next);
  return `FC-${year}-${String(next).padStart(4, '0')}`;
}

function seedDummyPlayers() {
  const PLAYER_COUNT = parseInt(process.env.SEED_COUNT || '120', 10);
  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = ON');

  const force = process.argv.includes('--force');
  const existing = db.prepare("SELECT COUNT(*) as c FROM players WHERE name LIKE 'Test %'").get().c;

  if (existing > 0 && !force) {
    console.log(`Skipping — ${existing} dummy players exist. Use --force to replace.`);
    db.close();
    return;
  }

  if (force && existing > 0) {
    db.prepare("DELETE FROM players WHERE name LIKE 'Test %'").run();
    console.log(`Removed ${existing} existing dummy players.`);
  }

  const clubs = db.prepare('SELECT id, name FROM clubs ORDER BY id').all();
  if (clubs.length === 0) {
    console.error('No clubs found. Start the server once to seed clubs first.');
    db.close();
    process.exit(1);
  }

  const DUMMY_PLAYERS = generatePlayers(PLAYER_COUNT);
  const year = new Date().getFullYear();
  const playerIds = [];

  const insertPlayer = db.prepare(`
    INSERT INTO players (registration_number, name, height, weight, speed, stamina, primary_position, secondary_position)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const txn = db.transaction(() => {
    for (const p of DUMMY_PLAYERS) {
      const reg = generateRegNumber(db, year);
      const result = insertPlayer.run(reg, p.name, p.height, p.weight, p.speed, p.stamina, p.primary, p.secondary);
      playerIds.push(result.lastInsertRowid);
    }

    const insertApp = db.prepare(`
      INSERT INTO applications (player_id, club_id, choice_rank, status)
      VALUES (?, ?, ?, ?)
    `);

    const insertTrial = db.prepare(`
      INSERT INTO trial_scores (player_id, sprint_100m, passing_accuracy, shooting_power, notes)
      VALUES (?, ?, ?, ?, 'Auto dummy trial')
    `);

    const clubStats = {};

    for (let i = 0; i < playerIds.length; i++) {
      const numClubs = rand(1, 3);
      const chosen = shuffle(clubs.map((c) => c.id)).slice(0, numClubs);
      const hasTrial = Math.random() < 0.55;
      const invited = hasTrial && Math.random() < 0.7;

      if (hasTrial) {
        insertTrial.run(
          playerIds[i],
          10 + Math.random() * 4.5,
          rand(40, 95),
          rand(30, 95)
        );
      }

      chosen.forEach((clubId, rank) => {
        const status = rank === 0 && invited ? 'invited' : 'applied';
        insertApp.run(playerIds[i], clubId, rank + 1, status);
        clubStats[clubId] = (clubStats[clubId] || 0) + 1;
      });
    }
  });

  txn();
  db.close();

  console.log(`Created ${DUMMY_PLAYERS.length} dummy players across ${clubs.length} clubs.`);
  const db2 = new Database(DB_PATH);
  clubs.forEach((c) => {
    const n = db2.prepare('SELECT COUNT(*) as c FROM applications WHERE club_id = ?').get(c.id).c;
    console.log(`  ${c.name}: ${n} applications`);
  });
  db2.close();
}

seedDummyPlayers();
