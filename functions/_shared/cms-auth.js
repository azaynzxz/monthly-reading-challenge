// Cookie-based HMAC-SHA256 auth for /cms write endpoints.
// Uses Web Crypto API so it runs natively on Cloudflare Pages Functions and Node 20+.

const COOKIE_NAME = 'cms_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const encoder = new TextEncoder();

function toHex(buffer) {
    return Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function constantTimeEqual(aBytes, bBytes) {
    if (aBytes.length !== bBytes.length) return false;
    let diff = 0;
    for (let i = 0; i < aBytes.length; i++) {
        diff |= aBytes[i] ^ bBytes[i];
    }
    return diff === 0;
}

async function signPayload(payload, secret) {
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
    return toHex(sig);
}

export async function verifyPassword(input, expected) {
    if (typeof input !== 'string' || typeof expected !== 'string' || !expected) {
        return false;
    }
    // Hash both to fixed 32-byte digests so password length cannot leak via timing
    const [aHash, bHash] = await Promise.all([
        crypto.subtle.digest('SHA-256', encoder.encode(input)),
        crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    ]);
    return constantTimeEqual(new Uint8Array(aHash), new Uint8Array(bHash));
}

export async function createSessionToken(secret, nowMs = Date.now()) {
    const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
    const payload = `v1.${exp}`;
    const sig = await signPayload(payload, secret);
    return `${payload}.${sig}`;
}

export async function verifySessionToken(token, secret, nowMs = Date.now()) {
    if (!token || !secret) return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [ver, expStr, sig] = parts;
    if (ver !== 'v1') return false;

    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp <= Math.floor(nowMs / 1000)) return false;

    const expectedSig = await signPayload(`${ver}.${expStr}`, secret);
    return constantTimeEqual(encoder.encode(sig), encoder.encode(expectedSig));
}

export function getCookie(request, name = COOKIE_NAME) {
    const header = request.headers.get('cookie') || '';
    for (const part of header.split(';')) {
        const [k, ...rest] = part.trim().split('=');
        if (k === name) return rest.join('=');
    }
    return null;
}

export function buildSessionCookie(token, requestUrl) {
    const isHttps = requestUrl.startsWith('https://');
    const parts = [
        `${COOKIE_NAME}=${token}`,
        'HttpOnly',
        'SameSite=Strict',
        'Path=/',
        `Max-Age=${SESSION_TTL_SECONDS}`,
    ];
    if (isHttps) parts.push('Secure');
    return parts.join('; ');
}

export function buildClearSessionCookie(requestUrl) {
    const isHttps = requestUrl.startsWith('https://');
    const parts = [
        `${COOKIE_NAME}=`,
        'HttpOnly',
        'SameSite=Strict',
        'Path=/',
        'Max-Age=0',
    ];
    if (isHttps) parts.push('Secure');
    return parts.join('; ');
}

export async function isAuthenticated(request, env) {
    if (!env?.CMS_PASSWORD) return false;
    const token = getCookie(request, COOKIE_NAME);
    return verifySessionToken(token, env.CMS_PASSWORD);
}
