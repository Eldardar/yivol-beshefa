-- סעיף ההוצאה בדוח רווח והפסד; ריק = הסעיף מנוחש לפי מילות מפתח בשדות ההוצאה
ALTER TABLE expenses ADD COLUMN pl_section TEXT CHECK(pl_section IS NULL OR pl_section IN ('COST_OF_REVENUE','SELLING','ADMIN','FINANCE'));
