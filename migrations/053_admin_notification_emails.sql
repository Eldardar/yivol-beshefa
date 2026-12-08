-- הגדרות מערכת כלליות (מפתח → ערך). הראשונה: רשימת כתובות הדוא״ל של המנהלים שמקבלות התראות ועדכונים
CREATE TABLE IF NOT EXISTS app_settings (
 key TEXT PRIMARY KEY,
 value TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
