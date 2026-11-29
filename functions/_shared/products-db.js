// Shared Cloudflare D1 helpers, schema bootstrap/migration, and input validation for digital products.

const MAX_NAME_LEN = 120;
const MAX_SLUG_LEN = 80;
const MAX_DESC_LEN = 2000;
const MAX_PRICE_LEN = 40;
const MAX_URL_LEN = 1000;
const MAX_THUMB_DATA_LEN = 750_000; // ~550KB binary, safely under D1's 1MB cell limit
const DATA_URL_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

const initializedDbs = new WeakSet();

export function json(data, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'content-type': 'application/json;charset=UTF-8',
            'cache-control': 'no-store',
            ...extraHeaders,
        },
    });
}

export function getDb(env) {
    return env?.DB || null;
}

export function slugify(text) {
    const base = String(text || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, MAX_SLUG_LEN);
    return base || 'item';
}

export async function generateUniqueSlug(db, desiredText, excludeId = null) {
    const base = slugify(desiredText);
    let candidate = base;
    for (let i = 2; i < 50; i++) {
        const existing = excludeId
            ? await db
                  .prepare('SELECT id FROM products WHERE slug = ? AND id != ? LIMIT 1')
                  .bind(candidate, excludeId)
                  .first()
            : await db
                  .prepare('SELECT id FROM products WHERE slug = ? LIMIT 1')
                  .bind(candidate)
                  .first();
        if (!existing) return candidate;
        candidate = `${base.slice(0, MAX_SLUG_LEN - 4)}-${i}`;
    }
    return `${base.slice(0, MAX_SLUG_LEN - 9)}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function ensureProductsTable(db) {
    if (initializedDbs.has(db)) return;
    await db
        .prepare(
            `CREATE TABLE IF NOT EXISTS products (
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
            )`
        )
        .run();

    // Auto-migrate existing tables created before slug & description existed
    const info = await db.prepare('PRAGMA table_info(products)').all();
    const cols = new Set((info.results || []).map((c) => c.name));
    if (!cols.has('slug')) {
        await db.prepare("ALTER TABLE products ADD COLUMN slug TEXT NOT NULL DEFAULT ''").run();
    }
    if (!cols.has('description')) {
        await db.prepare("ALTER TABLE products ADD COLUMN description TEXT NOT NULL DEFAULT ''").run();
    }

    await db
        .prepare(
            `CREATE INDEX IF NOT EXISTS idx_products_type_order
             ON products(type, sort_order, created_at DESC)`
        )
        .run();
    await db
        .prepare('CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug)')
        .run();

    // Backfill slugs for any pre-existing rows so they immediately get shareable URLs
    const missingSlugs = await db
        .prepare("SELECT id, name FROM products WHERE slug = '' OR slug IS NULL")
        .all();
    for (const row of missingSlugs.results || []) {
        const slug = await generateUniqueSlug(db, row.name, row.id);
        await db.prepare('UPDATE products SET slug = ? WHERE id = ?').bind(slug, row.id).run();
    }

    initializedDbs.add(db);
}

function normalizeHttpUrl(raw, { allowRelative = false } = {}) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) return { value: '' };
    if (trimmed.length > MAX_URL_LEN) {
        return { error: 'URL is too long' };
    }
    if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
        return { value: trimmed };
    }

    // Convenience: auto-prepend https:// when user pastes "lynk.id/..." without scheme
    const candidate =
        !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(trimmed)
            ? `https://${trimmed}`
            : trimmed;

    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return { error: 'URL must start with https:// or http://' };
        }
        return { value: parsed.toString() };
    } catch {
        return { error: 'Invalid URL format' };
    }
}

export function validateProductInput(body) {
    if (!body || typeof body !== 'object') {
        return { error: 'Invalid JSON body' };
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return { error: 'Product name is required' };
    if (name.length > MAX_NAME_LEN) {
        return { error: `Product name must be at most ${MAX_NAME_LEN} characters` };
    }

    const rawSlug = typeof body.slug === 'string' ? body.slug.trim() : '';
    const slug = rawSlug ? slugify(rawSlug) : '';

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > MAX_DESC_LEN) {
        return { error: `Description must be at most ${MAX_DESC_LEN} characters` };
    }

    const rawType = typeof body.type === 'string' ? body.type.trim().toLowerCase() : 'shop';
    if (rawType !== 'shop' && rawType !== 'freebie') {
        return { error: 'Type must be "shop" or "freebie"' };
    }

    const checkout = normalizeHttpUrl(body.checkout_url ?? '');
    if (checkout.error) return { error: `Checkout URL: ${checkout.error}` };

    const thumbUrl = normalizeHttpUrl(body.thumbnail_url ?? '', { allowRelative: true });
    if (thumbUrl.error) return { error: `Thumbnail URL: ${thumbUrl.error}` };

    // undefined = keep existing on update; null or '' = clear; string = replace
    let thumbnailData;
    if (body.thumbnail_data === undefined) {
        thumbnailData = undefined;
    } else if (body.thumbnail_data === null || body.thumbnail_data === '') {
        thumbnailData = null;
    } else if (typeof body.thumbnail_data === 'string') {
        if (body.thumbnail_data.length > MAX_THUMB_DATA_LEN) {
            return { error: 'Uploaded thumbnail is too large (max ~500KB)' };
        }
        if (!DATA_URL_RE.test(body.thumbnail_data)) {
            return { error: 'Uploaded thumbnail must be a WebP, JPEG, or PNG image' };
        }
        thumbnailData = body.thumbnail_data;
    } else {
        return { error: 'Invalid thumbnail data' };
    }

    const price = typeof body.price === 'string' ? body.price.trim() : String(body.price ?? '').trim();
    const salePrice =
        typeof body.sale_price === 'string' ? body.sale_price.trim() : String(body.sale_price ?? '').trim();
    if (price.length > MAX_PRICE_LEN || salePrice.length > MAX_PRICE_LEN) {
        return { error: `Price must be at most ${MAX_PRICE_LEN} characters` };
    }

    const parsedOrder = Number(body.sort_order ?? 0);
    const sortOrder = Number.isFinite(parsedOrder) ? Math.trunc(parsedOrder) : 0;

    return {
        data: {
            name,
            slug,
            description,
            type: rawType,
            checkout_url: checkout.value,
            thumbnail_url: thumbUrl.value,
            thumbnail_data: thumbnailData,
            price,
            sale_price: salePrice,
            sort_order: sortOrder,
        },
    };
}

export function getProductSharePath(type, slugOrId) {
    const section = type === 'freebie' ? 'freebies' : 'shop';
    return `/hello/${section}/${encodeURIComponent(slugOrId)}`;
}

export function serializeProduct(row) {
    const hasUploadedThumb = Boolean(row.has_thumbnail_data);
    const version = encodeURIComponent(row.updated_at || '1');
    const image = hasUploadedThumb
        ? `/api/products/${encodeURIComponent(row.id)}/thumbnail?v=${version}`
        : row.thumbnail_url || '';
    const slug = row.slug || row.id;

    return {
        id: row.id,
        product_id: row.id,
        slug,
        share_path: getProductSharePath(row.type, slug),
        type: row.type,
        name: row.name,
        title: row.name,
        description: row.description || '',
        checkout_url: row.checkout_url || '',
        link: row.checkout_url || '',
        thumbnail_url: row.thumbnail_url || '',
        has_thumbnail_data: hasUploadedThumb,
        image,
        price: row.price || '',
        sale_price: row.sale_price || '',
        sort_order: row.sort_order ?? 0,
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
}

export function decodeDataUrl(dataUrl) {
    if (typeof dataUrl !== 'string') return null;
    const match = dataUrl.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return null;
    const [, mimeType, base64] = match;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return { mimeType, bytes };
}

export const SELECT_PRODUCT_COLUMNS = `
    id,
    slug,
    type,
    name,
    description,
    checkout_url,
    thumbnail_url,
    CASE WHEN thumbnail_data IS NOT NULL AND thumbnail_data != '' THEN 1 ELSE 0 END AS has_thumbnail_data,
    price,
    sale_price,
    sort_order,
    created_at,
    updated_at
`;
