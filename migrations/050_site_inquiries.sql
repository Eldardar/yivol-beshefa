-- פניות מהאתר הציבורי: הצטרפות לקהילה, פניות חקלאים ויצירת קשר.
-- client_hash הוא גיבוב של כתובת ה-IP (לא הכתובת עצמה), לצורך הגבלת קצב בלבד.
CREATE TABLE IF NOT EXISTS site_inquiries (
 id INTEGER PRIMARY KEY,
 kind TEXT NOT NULL CHECK(kind IN ('join','farmer','contact')),
 topic TEXT,
 name TEXT NOT NULL,
 email TEXT NOT NULL,
 phone TEXT NOT NULL DEFAULT '',
 message TEXT NOT NULL DEFAULT '',
 details TEXT NOT NULL DEFAULT '{}',
 client_hash TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 handled_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_site_inquiries_created ON site_inquiries(created_at);
CREATE INDEX IF NOT EXISTS idx_site_inquiries_client ON site_inquiries(client_hash, created_at);
