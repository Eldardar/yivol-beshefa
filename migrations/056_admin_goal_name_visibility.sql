-- לכל יעד מנהל יש שם, ואפשר לבחור להציג אותו לעובדים בעמוד הראשי שלהם.
-- השם והבחירה נשמרים בכל שורות היעד (שורה לכל יחידת מידה), כמו תאריכי היעד.
ALTER TABLE admin_goals ADD COLUMN name TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_goals ADD COLUMN show_to_workers INTEGER NOT NULL DEFAULT 0 CHECK(show_to_workers IN (0,1));
