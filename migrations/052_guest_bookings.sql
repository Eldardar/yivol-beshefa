-- הזמנות לינה של אורחים מהאתר הציבורי.
-- אפשרות לינה שמסומנת לפרסום לאורחים מקבלת מחיר לאדם ללילה, תיאור לאורחים, מספר יחידות ומספר אורחים מרבי ליחידה.
-- כל לילה שני ללא תשלום כשהדגל guest_second_night_free דלוק.
ALTER TABLE village_sleeping_options ADD COLUMN guest_published INTEGER NOT NULL DEFAULT 0 CHECK(guest_published IN (0,1));
ALTER TABLE village_sleeping_options ADD COLUMN guest_description TEXT NOT NULL DEFAULT '';
ALTER TABLE village_sleeping_options ADD COLUMN guest_price_per_person REAL CHECK(guest_price_per_person IS NULL OR guest_price_per_person >= 0);
ALTER TABLE village_sleeping_options ADD COLUMN guest_units INTEGER CHECK(guest_units IS NULL OR guest_units >= 1);
ALTER TABLE village_sleeping_options ADD COLUMN guest_max_people INTEGER CHECK(guest_max_people IS NULL OR guest_max_people >= 1);
ALTER TABLE village_sleeping_options ADD COLUMN guest_second_night_free INTEGER NOT NULL DEFAULT 1 CHECK(guest_second_night_free IN (0,1));

-- הזמנה תופסת יחידה אחת של אפשרות הלינה לכל לילה בטווח [check_in, check_out).
-- שמות הכפר והאפשרות והמחיר נשמרים בהזמנה, כך שעריכה או מחיקה של האפשרות לא משנות הזמנות קיימות.
-- PENDING = ממתינה לתשלום (תופסת את התאריכים), CONFIRMED = אושרה, CANCELLED = בוטלה (משחררת את התאריכים).
CREATE TABLE IF NOT EXISTS guest_bookings (
 id INTEGER PRIMARY KEY,
 sleeping_option_id INTEGER REFERENCES village_sleeping_options(id) ON DELETE SET NULL,
 village_id INTEGER REFERENCES villages(id) ON DELETE SET NULL,
 village_name TEXT NOT NULL,
 option_name TEXT NOT NULL,
 check_in TEXT NOT NULL,
 check_out TEXT NOT NULL CHECK(check_out > check_in),
 nights INTEGER NOT NULL CHECK(nights >= 1),
 paid_nights INTEGER NOT NULL CHECK(paid_nights >= 1),
 guests INTEGER NOT NULL CHECK(guests >= 1),
 price_per_person REAL NOT NULL CHECK(price_per_person >= 0),
 second_night_free INTEGER NOT NULL CHECK(second_night_free IN (0,1)),
 total REAL NOT NULL CHECK(total >= 0),
 name TEXT NOT NULL,
 email TEXT NOT NULL,
 phone TEXT NOT NULL,
 notes TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','CONFIRMED','CANCELLED')),
 client_hash TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_guest_bookings_option_dates ON guest_bookings(sleeping_option_id, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_guest_bookings_dates ON guest_bookings(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_guest_bookings_client ON guest_bookings(client_hash, created_at);

-- העדפות התראה של מנהל/ת על הזמנות אירוח חדשות. אין שורה = שתי ההתראות פעילות.
CREATE TABLE IF NOT EXISTS admin_booking_alerts (
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 push INTEGER NOT NULL DEFAULT 1 CHECK(push IN (0,1)),
 email INTEGER NOT NULL DEFAULT 1 CHECK(email IN (0,1))
);
