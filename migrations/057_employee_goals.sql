-- יעד אישי שהמנהל קובע לכל עובד: שם, טווח תאריכים (כולל) ויעד לכל יחידת מידה.
-- שורה לכל יחידת מידה, כמו admin_goals; לכל עובד יעד אחד בכל רגע.
CREATE TABLE employee_goals (
 user_id INTEGER NOT NULL REFERENCES users(id),
 unit TEXT NOT NULL CHECK(unit IN ('KG','DOLAV','CRATE_SMALL','CRATE_LARGE','BUCKET','BAG','HOURS','OTHER')),
 goal REAL NOT NULL CHECK(goal > 0),
 start_date TEXT NOT NULL CHECK(start_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
 end_date TEXT NOT NULL CHECK(end_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]' AND end_date >= start_date),
 name TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,unit)
);
