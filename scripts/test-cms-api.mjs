import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createSessionToken,
    verifyPassword,
    verifySessionToken,
} from '../functions/_shared/cms-auth.js';
import {
    decodeDataUrl,
    serializeProduct,
    slugify,
    validateProductInput,
} from '../functions/_shared/products-db.js';
import { formatRupiah } from '../src/api/fetchCatalogue.js';

test('cms-auth verifies passwords and signed session tokens', async () => {
    assert.equal(await verifyPassword('secret123', 'secret123'), true);
    assert.equal(await verifyPassword('wrong', 'secret123'), false);
    assert.equal(await verifyPassword('', ''), false);

    const now = 1_700_000_000_000;
    const token = await createSessionToken('secret123', now);
    assert.equal(await verifySessionToken(token, 'secret123', now + 1000), true);
    assert.equal(await verifySessionToken(token, 'other-secret', now + 1000), false);
    assert.equal(await verifySessionToken(token, 'secret123', now + 8 * 86400 * 1000), false);
    assert.equal(await verifySessionToken(`${token}x`, 'secret123', now + 1000), false);
});

test('validateProductInput accepts valid payloads and normalizes lynk.id URLs', () => {
    const res = validateProductInput({
        name: 'Anti Blank Sheet',
        slug: 'Anti Blank Sheet!',
        description: 'A quick cheat sheet for speaking without freezing.',
        type: 'freebie',
        checkout_url: 'lynk.id/azaynzxz/anti-blank-sheet',
        thumbnail_url: 'https://example.com/thumb.webp',
        price: '',
    });
    assert.equal(res.error, undefined);
    assert.equal(res.data.name, 'Anti Blank Sheet');
    assert.equal(res.data.slug, 'anti-blank-sheet');
    assert.equal(res.data.description, 'A quick cheat sheet for speaking without freezing.');
    assert.equal(res.data.checkout_url, 'https://lynk.id/azaynzxz/anti-blank-sheet');
    assert.equal(res.data.thumbnail_data, undefined);
    assert.equal(slugify('  Hello, World!!  '), 'hello-world');
});

test('validateProductInput rejects missing name, XSS URLs, and invalid image data', () => {
    assert.ok(validateProductInput({ name: '   ' }).error);
    assert.ok(validateProductInput({ name: 'Bad', checkout_url: 'javascript:alert(1)' }).error);
    assert.ok(validateProductInput({ name: 'Bad', thumbnail_url: '//evil.com/x.png' }).error);
    assert.ok(validateProductInput({ name: 'Bad', type: 'other' }).error);
    assert.ok(validateProductInput({ name: 'Bad', thumbnail_data: 'data:text/html;base64,QQ==' }).error);
});

test('serializeProduct and decodeDataUrl handle D1-stored thumbnails cleanly', () => {
    const dataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const decoded = decodeDataUrl(dataUrl);
    assert.equal(decoded.mimeType, 'image/webp');
    assert.ok(decoded.bytes.length > 0);

    const row = serializeProduct({
        id: 'prod-1',
        slug: 'vocab-deck',
        type: 'shop',
        name: 'Vocab Deck',
        description: '500 core words',
        checkout_url: 'https://lynk.id/azaynzxz/vocab',
        thumbnail_url: '',
        has_thumbnail_data: 1,
        price: '50000',
        sale_price: '',
        updated_at: '2026-11-29T00:00:00Z',
    });
    assert.equal(row.image, '/api/products/prod-1/thumbnail?v=2026-11-29T00%3A00%3A00Z');
    assert.equal(row.share_path, '/hello/shop/vocab-deck');
    assert.equal(row.description, '500 core words');
    assert.equal(row.title, 'Vocab Deck');
    assert.equal(row.link, 'https://lynk.id/azaynzxz/vocab');
});

test('formatRupiah handles numbers, 0, Free, and blank strings', () => {
    assert.equal(formatRupiah('49000'), 'Rp 49.000');
    assert.equal(formatRupiah('0'), 'Free');
    assert.equal(formatRupiah('free'), 'Free');
    assert.equal(formatRupiah(''), '');
    assert.equal(formatRupiah('Rp 99.000'), 'Rp 99.000');
});
