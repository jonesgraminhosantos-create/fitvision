
CREATE TABLE smartwall_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  lean_mass REAL,
  body_fat REAL,
  hydration REAL,
  posture_score REAL,
  balance_score REAL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_smartwall_metrics_user_id ON smartwall_metrics(user_id);
