-- סוג החקלאי: פעיל (רגיל) או עונתי. שניהם זמינים לשיבוץ משמרות; "לא פעיל" נשאר active=0
-- והסוג נשמר כך שהחזרה לפעילות משחזרת אותו. רק חקלאים מסוג REGULAR נספרים בכרטיס "חקלאים פעילים".
ALTER TABLE farms ADD COLUMN farm_category TEXT NOT NULL DEFAULT 'REGULAR' CHECK(farm_category IN ('REGULAR','SEASONAL'));
