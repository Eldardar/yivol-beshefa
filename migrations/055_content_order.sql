-- סדר התצוגה של תמונות הגלריה והציטוטים, שהמנהל קובע בגרירה.
-- התוכן הקיים שומר על הסדר הנוכחי (לפי סדר ההוספה); תוכן חדש נוסף בסוף.
ALTER TABLE gallery_photos ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
UPDATE gallery_photos SET position = id;
ALTER TABLE quotes ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
UPDATE quotes SET position = id;
