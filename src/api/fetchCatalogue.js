// Fetches digital products from the Cloudflare D1-backed Pages Function (/api/products).

export function formatRupiah(value) {
    if (value === null || value === undefined) return '';
    const str = String(value).trim();
    if (!str) return '';
    if (str.toLowerCase() === 'free') return 'Free';
    if (str.includes('Rp')) return str;
    const digits = str.replace(/[^0-9]/g, '');
    if (!digits) return str;
    const num = Number(digits);
    if (num === 0) return 'Free';
    if (!Number.isNaN(num) && num > 0) {
        return 'Rp ' + num.toLocaleString('id-ID');
    }
    return str;
}

/**
 * Fetch catalogue items from Cloudflare D1 (/api/products).
 * @param {'shop'|'freebie'|undefined} type
 * @returns {Promise<Array>}
 */
export async function fetchCatalogue(type) {
    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    const response = await fetch(`/api/products${query}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status} — ${response.statusText}`);
    }

    const raw = await response.json();
    if (!Array.isArray(raw)) {
        throw new Error('Unexpected response format — expected JSON array');
    }

    return raw.map((item) => {
        const id = item.id ?? item.product_id ?? '';
        const type = item.type ?? 'shop';
        const slug = item.slug || id;
        const link = item.checkout_url ?? item.link ?? '';
        const section = type === 'freebie' ? 'freebies' : 'shop';
        return {
            product_id: id,
            id,
            slug,
            share_path: item.share_path || `/hello/${section}/${encodeURIComponent(slug)}`,
            type,
            title: item.name ?? item.title ?? 'Untitled Product',
            description: item.description ?? '',
            link,
            image: item.image ?? item.thumbnail_url ?? '',
            price: formatRupiah(item.price),
            sale_price: formatRupiah(item.sale_price),
            isComingSoon: !link || link === '#coming-soon',
        };
    });
}
