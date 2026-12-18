-- כתובת דוא״ל של החקלאי (לשליחת דוח סיכום משמרת), ושעות בפועל והערות סיום שהמנהל מזין בסיום המשמרת
ALTER TABLE farms ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE shifts ADD COLUMN actual_start_time TEXT CHECK(actual_start_time IS NULL OR actual_start_time GLOB '[0-2][0-9]:[0-5][0-9]');
ALTER TABLE shifts ADD COLUMN actual_end_time TEXT CHECK(actual_end_time IS NULL OR actual_end_time GLOB '[0-2][0-9]:[0-5][0-9]');
ALTER TABLE shifts ADD COLUMN completion_notes TEXT NOT NULL DEFAULT '';
