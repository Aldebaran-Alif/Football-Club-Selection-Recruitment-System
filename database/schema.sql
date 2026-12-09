CREATE TABLE IF NOT EXISTS system_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  registration_deadline TEXT NOT NULL,
  is_locked INTEGER NOT NULL DEFAULT 0,
  roster_published INTEGER NOT NULL DEFAULT 0,
  admin_password_hash TEXT NOT NULL,
  reg_counter INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS clubs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  formation TEXT NOT NULL DEFAULT '4-3-3',
  max_squad INTEGER NOT NULL DEFAULT 16
);

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  height REAL NOT NULL,
  weight REAL NOT NULL,
  speed REAL NOT NULL,
  stamina REAL NOT NULL,
  primary_position TEXT NOT NULL,
  secondary_position TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'accepted', 'standby')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id INTEGER NOT NULL,
  club_id INTEGER NOT NULL,
  choice_rank INTEGER NOT NULL CHECK (choice_rank BETWEEN 1 AND 3),
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'invited', 'accepted', 'rejected', 'revoked')),
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  UNIQUE (player_id, club_id)
);

CREATE TABLE IF NOT EXISTS trial_scores (
  player_id INTEGER PRIMARY KEY,
  sprint_100m REAL,
  passing_accuracy REAL,
  shooting_power REAL,
  notes TEXT,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS roster_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  club_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('starter', 'sub', 'standby')),
  pitch_slot INTEGER,
  jersey_number INTEGER,
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  UNIQUE (club_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_applications_club ON applications(club_id);
CREATE INDEX IF NOT EXISTS idx_applications_player ON applications(player_id);
CREATE INDEX IF NOT EXISTS idx_players_reg ON players(registration_number);
CREATE INDEX IF NOT EXISTS idx_roster_club ON roster_assignments(club_id);
