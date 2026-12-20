-- Apply once to one D1 or Turso database shared by all function instances.
-- Reapplying the migration preserves scores. No user account or IP is stored.
CREATE TABLE IF NOT EXISTS museum_visitors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  seq INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL,
  party TEXT NOT NULL,
  slot INTEGER NOT NULL,
  x INTEGER NOT NULL DEFAULT 656,
  z INTEGER NOT NULL DEFAULT 769,
  yaw INTEGER NOT NULL DEFAULT 13,
  pitch INTEGER NOT NULL DEFAULT 13,
  altitude INTEGER NOT NULL DEFAULT 0,
  hall INTEGER NOT NULL DEFAULT 0,
  seat INTEGER UNIQUE,
  waved INTEGER NOT NULL DEFAULT 0,
  bowed INTEGER NOT NULL DEFAULT 0,
  shrine INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS museum_expiry ON museum_visitors(seen);
CREATE INDEX IF NOT EXISTS museum_halls ON museum_visitors(hall);
CREATE INDEX IF NOT EXISTS museum_teams ON museum_visitors(party);
CREATE INDEX IF NOT EXISTS museum_voices ON museum_visitors(bowed, shrine);
-- One transient addressee per sender. Never update bowed or shrine for
-- these gestures: those columns belong to the artwork counter below.
CREATE TABLE IF NOT EXISTS museum_homages (
  sender INTEGER PRIMARY KEY REFERENCES museum_visitors(id) ON DELETE CASCADE,
  recipient INTEGER NOT NULL REFERENCES museum_visitors(id) ON DELETE CASCADE,
  sent INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS museum_replies ON museum_homages(recipient);
CREATE TABLE IF NOT EXISTS museum_prayers (
  code INTEGER PRIMARY KEY,
  total INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS museum_count_bow AFTER UPDATE OF bowed ON museum_visitors
WHEN NEW.bowed > OLD.bowed
BEGIN
  INSERT INTO museum_prayers (code, total) VALUES (NEW.shrine, 1)
    ON CONFLICT(code) DO UPDATE SET total = total + 1;
END;
