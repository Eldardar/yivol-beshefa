-- מחבר MCP לקריאת נתוני הניהול (Claude ומחברים דומים): OAuth 2.1 עם רישום לקוח דינמי ו-PKCE.
-- נשמרים רק גיבובי SHA-256 של קודים ואסימונים, כמו בהפעלות.
CREATE TABLE oauth_clients (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 redirect_uris TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE oauth_codes (
 code_hash TEXT PRIMARY KEY,
 client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 redirect_uri TEXT NOT NULL,
 code_challenge TEXT NOT NULL,
 scope TEXT NOT NULL,
 expires_at TEXT NOT NULL
);
CREATE TABLE oauth_tokens (
 id INTEGER PRIMARY KEY,
 token_hash TEXT NOT NULL UNIQUE,
 kind TEXT NOT NULL CHECK(kind IN ('ACCESS','REFRESH')),
 client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 scope TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX oauth_tokens_user ON oauth_tokens(user_id);
-- החלפת סיסמה (כולל איפוס) מנתקת את המחברים, כמו את ההפעלות
CREATE TRIGGER oauth_tokens_revoke_on_password AFTER UPDATE OF password_hash ON users
BEGIN
 DELETE FROM oauth_tokens WHERE user_id=NEW.id;
 DELETE FROM oauth_codes WHERE user_id=NEW.id;
END;
