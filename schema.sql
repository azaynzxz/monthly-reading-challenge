-- Digital products catalogue for /hello/shop, /hello/freebies, and /cms
-- Existing databases are also auto-migrated by the API on first request.

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'shop' CHECK (type IN ('shop', 'freebie')),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    checkout_url TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    thumbnail_data TEXT,
    price TEXT NOT NULL DEFAULT '',
    sale_price TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_type_order
    ON products(type, sort_order, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_slug
    ON products(slug);
