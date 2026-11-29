import { decodeDataUrl, ensureProductsTable, getDb } from '../../../_shared/products-db.js';

export async function onRequestGet({ env, params }) {
    const db = getDb(env);
    if (!db) return new Response('Database not configured', { status: 503 });

    const id = params?.id;
    if (!id) return new Response('Not found', { status: 404 });

    try {
        await ensureProductsTable(db);
        const row = await db
            .prepare('SELECT thumbnail_data FROM products WHERE id = ?')
            .bind(id)
            .first();

        const decoded = decodeDataUrl(row?.thumbnail_data);
        if (!decoded) return new Response('Not found', { status: 404 });

        return new Response(decoded.bytes, {
            status: 200,
            headers: {
                'content-type': decoded.mimeType,
                'cache-control': 'public, max-age=31536000, immutable',
            },
        });
    } catch (err) {
        console.error('[api/products/thumbnail GET]', err);
        return new Response('Failed to load thumbnail', { status: 500 });
    }
}
