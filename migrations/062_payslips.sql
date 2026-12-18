-- תלושי שכר.
-- payroll_employer: פרטי המעסיק שמופיעים בראש כל תלוש (שורה אחת, id=1).
CREATE TABLE IF NOT EXISTS payroll_employer (
 id INTEGER PRIMARY KEY CHECK(id=1),
 name TEXT NOT NULL DEFAULT '',
 address TEXT NOT NULL DEFAULT '',
 deductions_file TEXT NOT NULL DEFAULT '',
 national_insurance_file TEXT NOT NULL DEFAULT '',
 tax_file TEXT NOT NULL DEFAULT '',
 corporate_number TEXT NOT NULL DEFAULT '',
 prepared_by TEXT NOT NULL DEFAULT '',
 updated_at TEXT
);
INSERT OR IGNORE INTO payroll_employer(id) VALUES(1);

-- payroll_rates: שיעורי מס, ביטוח לאומי ושכר מינימום לשנת מס (JSON); שנה ללא שורה משתמשת בברירת המחדל שבקוד.
CREATE TABLE IF NOT EXISTS payroll_rates (
 year INTEGER PRIMARY KEY CHECK(year BETWEEN 2000 AND 2100),
 data TEXT NOT NULL,
 updated_by INTEGER REFERENCES users(id),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- worker_payroll: פרטי שכר לעובד/ת (טופס 101 ותנאי העסקה). עובד/ת ללא שורה מקבל/ת את ברירות המחדל.
CREATE TABLE IF NOT EXISTS worker_payroll (
 user_id INTEGER PRIMARY KEY REFERENCES users(id),
 employee_number TEXT NOT NULL DEFAULT '',
 address TEXT NOT NULL DEFAULT '',
 start_date TEXT CHECK(start_date IS NULL OR start_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
 marital_status TEXT NOT NULL DEFAULT 'SINGLE' CHECK(marital_status IN ('SINGLE','MARRIED','DIVORCED','WIDOWED')),
 credit_points REAL NOT NULL DEFAULT 2.25 CHECK(credit_points >= 0 AND credit_points <= 20),
 pay_type TEXT NOT NULL DEFAULT 'PIECE' CHECK(pay_type IN ('PIECE','MONTHLY')),
 monthly_salary REAL CHECK(monthly_salary IS NULL OR monthly_salary >= 0),
 tax_mode TEXT NOT NULL DEFAULT 'BRACKETS' CHECK(tax_mode IN ('BRACKETS','FIXED','EXEMPT')),
 fixed_tax_pct REAL CHECK(fixed_tax_pct IS NULL OR (fixed_tax_pct >= 0 AND fixed_tax_pct <= 50)),
 pension_enabled INTEGER NOT NULL DEFAULT 0 CHECK(pension_enabled IN (0,1)),
 pension_employee_pct REAL NOT NULL DEFAULT 6 CHECK(pension_employee_pct >= 0 AND pension_employee_pct <= 20),
 pension_employer_pct REAL NOT NULL DEFAULT 6.5 CHECK(pension_employer_pct >= 0 AND pension_employer_pct <= 20),
 severance_pct REAL NOT NULL DEFAULT 6 CHECK(severance_pct >= 0 AND severance_pct <= 20),
 pension_fund TEXT NOT NULL DEFAULT '',
 updated_at TEXT
);

-- payslips: תלוש שהונפק הוא תמונת מצב קפואה (JSON) — שינוי במשמרות אחרי ההנפקה אינו משנה אותו.
CREATE TABLE IF NOT EXISTS payslips (
 id INTEGER PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES users(id),
 period TEXT NOT NULL CHECK(period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
 gross REAL NOT NULL,
 net_to_pay REAL NOT NULL,
 data TEXT NOT NULL,
 issued_by INTEGER NOT NULL REFERENCES users(id),
 issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id, period)
);
CREATE INDEX IF NOT EXISTS idx_payslips_period ON payslips(period);

-- payslip_inputs: מה שהמנהל/ת מזין/ה ידנית לחודש מסוים לפני ההנפקה.
-- adjustments: JSON [{kind:'EARNING'|'DEDUCTION', label, amount}] — תשלום נוסף חייב, או ניכוי רשות
--   (סכום שלילי בניכוי רשות = החזר, למשל "החזר נסיעות").
-- housing_deduction: NULL = לפי לילות המגורים בכפר באותו חודש; מספר = סכום קבוע (0 = ללא ניכוי).
CREATE TABLE IF NOT EXISTS payslip_inputs (
 user_id INTEGER NOT NULL REFERENCES users(id),
 period TEXT NOT NULL CHECK(period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
 adjustments TEXT NOT NULL DEFAULT '[]',
 housing_deduction REAL CHECK(housing_deduction IS NULL OR housing_deduction >= 0),
 vacation_used REAL NOT NULL DEFAULT 0 CHECK(vacation_used >= 0),
 sick_used REAL NOT NULL DEFAULT 0 CHECK(sick_used >= 0),
 notes TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id, period)
);
