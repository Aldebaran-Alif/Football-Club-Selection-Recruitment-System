const { getDb } = require('../database/db');

function getConfig() {
  const db = getDb();
  const config = db.prepare('SELECT registration_deadline, is_locked, roster_published FROM system_config WHERE id = 1').get();
  const deadline = new Date(config.registration_deadline);
  const now = new Date();
  const expired = now >= deadline;

  if (expired && !config.is_locked) {
    db.prepare('UPDATE system_config SET is_locked = 1 WHERE id = 1').run();
    config.is_locked = 1;
  }

  return {
    registration_deadline: config.registration_deadline,
    is_locked: !!config.is_locked || expired,
    roster_published: !!config.roster_published,
    server_time: now.toISOString()
  };
}

function assertNotLocked() {
  const config = getConfig();
  if (config.is_locked) {
    const err = new Error('Registration period has ended. The system is locked.');
    err.status = 403;
    throw err;
  }
  return config;
}

function lockSystem() {
  const db = getDb();
  db.prepare('UPDATE system_config SET is_locked = 1 WHERE id = 1').run();
}

function unlockSystem() {
  const db = getDb();
  db.prepare('UPDATE system_config SET is_locked = 0 WHERE id = 1').run();
}

function publishRosters() {
  const db = getDb();
  db.prepare('UPDATE system_config SET roster_published = 1 WHERE id = 1').run();
}

function unpublishRosters() {
  const db = getDb();
  db.prepare('UPDATE system_config SET roster_published = 0 WHERE id = 1').run();
}

function setDeadline(isoDate) {
  const db = getDb();
  db.prepare('UPDATE system_config SET registration_deadline = ?, is_locked = 0 WHERE id = 1').run(isoDate);
}

module.exports = {
  getConfig, assertNotLocked,
  lockSystem, unlockSystem,
  publishRosters, unpublishRosters,
  setDeadline
};
