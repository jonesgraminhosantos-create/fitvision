
CREATE TABLE workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  week_number INTEGER NOT NULL,
  workout_type TEXT NOT NULL,
  exercises TEXT NOT NULL,
  is_completed BOOLEAN DEFAULT 0,
  completed_at DATETIME,
  performance_score REAL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workouts_user_id ON workouts(user_id);
CREATE INDEX idx_workouts_week ON workouts(week_number);
