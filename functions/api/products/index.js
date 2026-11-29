import { isAuthenticated } from '../../_shared/cms-auth.js';
import {
    SELECT_PRODUCT_COLUMNS,
    ensureProductsTable,
    generateUniqueSlug,
    getDb,
    json,
    serializeProduct,
    validateProductInput,
} from '../../_shared/products-db.js';

export async function onRequestGet({ request, env }) {
    const db = getDb(env);
    if (!db) {
        return json({ error: 'Cloudflare D1 binding "DB" is not configured.' }, 503);
    }

    try {
        await ensureProductsTable(db);
        const url = new URL(request.url);
        const type = url.searchParams.get('type');

        let result;
        if (type === 'shop' || type === 'freebie') {
            result = await db
                .prepare(
                    `SELECT ${SELECT_PRODUCT_COLUMNS}
                     FROM products
                     WHERE type = ?
                     ORDER BY sort_order ASC, created_at DESC`
                )
                .bind(type)
                .all();
        } else {
            result = await db
                .prepare(
                    `SELECT ${SELECT_PRODUCT_COLUMNS}
                     FROM products
                     ORDER BY sort_order ASC, created_at DESC`
                )
                .all();
        }

        const products = (result.results || []).map(serializeProduct);
        return json(products, 200);
    } catch (err) {
        console.error('[api/products GET]', err);
        return json({ error: 'Failed to load products' }, 500);
    }
}

export async function onRequestPost({ request, env }) {
    if (!env?.CMS_PASSWORD) {
        return json({ error: 'CMS_PASSWORD is not configured.' }, 503);
    }
    if (!(await isAuthenticated(request, env))) {
        return json({ error: 'Unauthorized' }, 401);
    }

    const db = getDb(env);
    if (!db) {
        return json({ error: 'Cloudflare D1 binding "DB" is not configured.' }, 503);
    }

    let body;
    try {
        body = await request.json();
    } catch {
        return json({ error: 'Invalid JSON body' }, 400);
    }

    const { data, error } = validateProductInput(body);
    if (error) return json({ error }, 400);

    try {
        await ensureProductsTable(db);
        const id = crypto.randomUUID();
        const slug = await generateUniqueSlug(db, data.slug || data.name);
        const now = new Date().toISOString();

        await db
            .prepare(
                `INSERT INTO products (
                    id, slug, type, name, description, checkout_url, thumbnail_url, thumbnail_data,
                    price, sale_price, sort_order, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
                id,
                slug,
                data.type,
                data.name,
                data.description,
                data.checkout_url,
                data.thumbnail_url,
                data.thumbnail_data ?? null,
                data.price,
                data.sale_price,
                data.sort_order,
                now,
                now
            )
            .run();

        const created = await db
            .prepare(`SELECT ${SELECT_PRODUCT_COLUMNS} FROM products WHERE id = ?`)
            .bind(id)
            .first();

        return json(serializeProduct(created), 201);
    } catch (err) {
        console.error('[api/products POST]', err);
        return json({ error: 'Failed to create product' }, 500);
    }
}
