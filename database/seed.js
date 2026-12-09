const bcrypt = require('bcryptjs');

function seed(db) {
  const clubCount = db.prepare('SELECT COUNT(*) as c FROM clubs').get().c;
  if (clubCount > 0) return;

  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 7);

  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare(`
    INSERT INTO system_config (id, registration_deadline, is_locked, admin_password_hash, reg_counter)
    VALUES (1, ?, 0, ?, 0)
  `).run(deadline.toISOString(), hash);

  const clubs = [
    'North FC',
    'Riverside United',
    'Harbor City SC',
    'Valley Athletic',
    'Summit Rangers'
  ];

  const insertClub = db.prepare('INSERT INTO clubs (name, formation, max_squad) VALUES (?, ?, 16)');
  for (const name of clubs) {
    insertClub.run(name, '4-3-3');
  }
}

module.exports = { seed };
