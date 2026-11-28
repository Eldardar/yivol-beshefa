-- אסימונים חד-פעמיים קצרי מועד להעברת התחברות מהדומיין הישן לחדש (המשתמש לא נדרש להתחבר מחדש אחרי מעבר דומיין).
CREATE TABLE IF NOT EXISTS session_handoffs (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), token_hash TEXT NOT NULL UNIQUE,
 session_expires_at TEXT NOT NULL, expires_at TEXT NOT NULL
);
