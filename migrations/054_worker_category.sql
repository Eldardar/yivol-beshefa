-- סוג העובד: פעיל (רגיל), עובד עונתי או חבר קהילה. כל השלושה פותחים את האפליקציה;
-- "לא פעיל" נשאר active=0 (האפליקציה נסגרת), והסוג נשמר כך שהחזרה לפעילות משחזרת אותו.
-- רק עובדים מסוג REGULAR נספרים בכרטיס "קוטפים פעילים" בעמוד הראשי של המנהל.
ALTER TABLE users ADD COLUMN worker_category TEXT NOT NULL DEFAULT 'REGULAR' CHECK(worker_category IN ('REGULAR','SEASONAL','COMMUNITY'));
