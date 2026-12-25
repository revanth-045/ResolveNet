BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY NOT NULL,
    display_name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY NOT NULL,
    model TEXT NOT NULL,
    serial_number TEXT NOT NULL UNIQUE
);
-- Each demo invoice covers one serialized laptop.
CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY NOT NULL,
    customer_id TEXT NOT NULL REFERENCES customers(id),
    product_id TEXT NOT NULL UNIQUE REFERENCES products(id),
    purchased_on TEXT NOT NULL CHECK (date(purchased_on) IS purchased_on),
    amount_paise INTEGER NOT NULL CHECK (typeof(amount_paise)='integer' AND amount_paise > 0)
);
CREATE INDEX IF NOT EXISTS customer_purchases ON invoices(customer_id, purchased_on);
PRAGMA user_version = 1;
COMMIT;
