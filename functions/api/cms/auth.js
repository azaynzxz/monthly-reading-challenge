import {
    buildClearSessionCookie,
    buildSessionCookie,
    createSessionToken,
    isAuthenticated,
    verifyPassword,
} from '../../_shared/cms-auth.js';
import { getDb, json } from '../../_shared/products-db.js';

export async function onRequestGet({ request, env }) {
    const configured = Boolean(env?.CMS_PASSWORD);
    const dbBound = Boolean(getDb(env));
    const authenticated = configured ? await isAuthenticated(request, env) : false;
    return json({ authenticated, configured, dbBound });
}

export async function onRequestPost({ request, env }) {
    if (!env?.CMS_PASSWORD) {
        return json(
            { error: 'CMS_PASSWORD environment variable is not set in Cloudflare Pages.' },
            503
        );
    }

    let body;
    try {
        body = await request.json();
    } catch {
        return json({ error: 'Invalid JSON body' }, 400);
    }

    const ok = await verifyPassword(body?.password ?? '', env.CMS_PASSWORD);
    if (!ok) {
        return json({ error: 'Invalid password' }, 401);
    }

    const token = await createSessionToken(env.CMS_PASSWORD);
    return json(
        { authenticated: true },
        200,
        { 'set-cookie': buildSessionCookie(token, request.url) }
    );
}

export async function onRequestDelete({ request }) {
    return json(
        { authenticated: false },
        200,
        { 'set-cookie': buildClearSessionCookie(request.url) }
    );
}
