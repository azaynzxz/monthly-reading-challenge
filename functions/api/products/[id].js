import { isAuthenticated } from '../../_shared/cms-auth.js';
import {
    SELECT_PRODUCT_COLUMNS,
    ensureProductsTable,
    getDb,
    json,
    serializeProduct,
    validateProductInput,
} from '../../_shared/products-db.js';

export async function onRequestPut({ request, env, params }) {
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

    const id = params?.id;
    if (!id) return json({ error: 'Missing product ID' }, 400);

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
        const existing = await db
            .prepare('SELECT id FROM products WHERE id = ?')
            .bind(id)
            .first();
        if (!existing) return json({ error: 'Product not found' }, 404);

        const now = new Date().toISOString();
        if (data.thumbnail_data === undefined) {
            await db
                .prepare(
                    `UPDATE products
                     SET type = ?, name = ?, checkout_url = ?, thumbnail_url = ?,
                         price = ?, sale_price = ?, sort_order = ?, updated_at = ?
                     WHERE id = ?`
                )
                .bind(
                    data.type,
                    data.name,
                    data.checkout_url,
                    data.thumbnail_url,
                    data.price,
                    data.sale_price,
                    data.sort_order,
                    now,
                    id
                )
                .run();
        } else {
            await db
                .prepare(
                    `UPDATE products
                     SET type = ?, name = ?, checkout_url = ?, thumbnail_url = ?,
                         thumbnail_data = ?, price = ?, sale_price = ?, sort_order = ?, updated_at = ?
                     WHERE id = ?`
                )
                .bind(
                    data.type,
                    data.name,
                    data.checkout_url,
                    data.thumbnail_url,
                    data.thumbnail_data,
                    data.price,
                    data.sale_price,
                    data.sort_order,
                    now,
                    id
                )
                .run();
        }

        const updated = await db
            .prepare(`SELECT ${SELECT_PRODUCT_COLUMNS} FROM products WHERE id = ?`)
            .bind(id)
            .first();

        return json(serializeProduct(updated), 200);
    } catch (err) {
        console.error('[api/products PUT]', err);
        return json({ error: 'Failed to update product' }, 500);
    }
}

export async function onRequestDelete({ request, env, params }) {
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

    const id = params?.id;
    if (!id) return json({ error: 'Missing product ID' }, 400);

    try {
        await ensureProductsTable(db);
        const res = await db
            .prepare('DELETE FROM products WHERE id = ?')
            .bind(id)
            .run();

        if (!res?.meta?.changes) {
            return json({ error: 'Product not found' }, 404);
        }
        return json({ deleted: true, id }, 200);
    } catch (err) {
        console.error('[api/products DELETE]', err);
        return json({ error: 'Failed to delete product' }, 500);
    }
}
