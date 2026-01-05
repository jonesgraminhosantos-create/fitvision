
CREATE TABLE user_evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  evaluation_photo_url TEXT,
  ai_analysis TEXT,
  evaluation_date DATE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_evaluations_user_id ON user_evaluations(user_id);
CREATE INDEX idx_evaluations_date ON user_evaluations(evaluation_date);
