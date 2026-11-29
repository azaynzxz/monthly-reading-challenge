import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
    Lock,
    LogOut,
    Plus,
    Pencil,
    Trash2,
    Upload,
    Link2,
    ExternalLink,
    ShoppingBag,
    Gift,
    RotateCcw,
    X,
    Check,
    Copy,
    AlertCircle,
    Image as ImageIcon,
} from 'lucide-react';
import { formatRupiah } from '../api/fetchCatalogue';

const SQUARE_SIZE = 600;
const MAX_DATA_URL_CHARS = 700_000;

const EMPTY_FORM = {
    name: '',
    slug: '',
    description: '',
    type: 'shop',
    checkout_url: '',
    thumbnail_url: '',
    thumbnail_data: undefined, // undefined = keep existing on edit; null = clear; string = upload
    price: '',
    sale_price: '',
};

/**
 * Center-crop any image file to a strict 1:1 square and compress as WebP/JPEG data URL.
 */
function cropImageToSquareDataUrl(file) {
    return new Promise((resolve, reject) => {
        if (!file.type.startsWith('image/')) {
            reject(new Error('Please select an image file (JPG, PNG, or WebP).'));
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = SQUARE_SIZE;
                canvas.height = SQUARE_SIZE;
                const ctx = canvas.getContext('2d');

                const side = Math.min(img.naturalWidth, img.naturalHeight);
                const sx = Math.floor((img.naturalWidth - side) / 2);
                const sy = Math.floor((img.naturalHeight - side) / 2);

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, SQUARE_SIZE, SQUARE_SIZE);
                ctx.drawImage(img, sx, sy, side, side, 0, 0, SQUARE_SIZE, SQUARE_SIZE);

                // Prefer WebP; fall back to JPEG if browser cannot encode WebP
                let dataUrl = canvas.toDataURL('image/webp', 0.84);
                if (!dataUrl.startsWith('data:image/webp')) {
                    dataUrl = canvas.toDataURL('image/jpeg', 0.84);
                }
                if (dataUrl.length > MAX_DATA_URL_CHARS) {
                    const mime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
                    dataUrl = canvas.toDataURL(mime, 0.65);
                }
                if (dataUrl.length > MAX_DATA_URL_CHARS) {
                    reject(new Error('Image is still too large after compression. Try a simpler image.'));
                    return;
                }
                resolve(dataUrl);
            } catch (err) {
                reject(err);
            } finally {
                URL.revokeObjectURL(objectUrl);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Could not read image file.'));
        };
        img.src = objectUrl;
    });
}

function estimateKb(dataUrl) {
    if (!dataUrl) return 0;
    const base64 = dataUrl.split(',')[1] || '';
    return Math.max(1, Math.round((base64.length * 3) / 4 / 1024));
}

const ProductCMS = () => {
    const [authState, setAuthState] = useState({
        checking: true,
        authenticated: false,
        configured: true,
        dbBound: true,
    });
    const [password, setPassword] = useState('');
    const [authError, setAuthError] = useState('');
    const [authSubmitting, setAuthSubmitting] = useState(false);

    const [products, setProducts] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [listError, setListError] = useState('');
    const [filter, setFilter] = useState('all');

    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [thumbMode, setThumbMode] = useState('upload'); // 'upload' | 'url'
    const [existingPreview, setExistingPreview] = useState('');
    const [dragging, setDragging] = useState(false);
    const [processingImage, setProcessingImage] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [notice, setNotice] = useState('');
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    const fileInputRef = useRef(null);

    // Keep /cms out of search engines
    useEffect(() => {
        document.title = 'Product CMS | Mr. Zayn';
        let robots = document.querySelector('meta[name="robots"]');
        const prevContent = robots?.getAttribute('content');
        if (!robots) {
            robots = document.createElement('meta');
            robots.setAttribute('name', 'robots');
            document.head.appendChild(robots);
        }
        robots.setAttribute('content', 'noindex, nofollow');
        return () => {
            if (prevContent) robots.setAttribute('content', prevContent);
        };
    }, []);

    const checkAuth = async () => {
        try {
            const res = await fetch('/api/cms/auth', { credentials: 'same-origin' });
            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                setAuthState({
                    checking: false,
                    authenticated: false,
                    configured: false,
                    dbBound: false,
                });
                return;
            }
            const data = await res.json();
            setAuthState({
                checking: false,
                authenticated: Boolean(data.authenticated),
                configured: Boolean(data.configured),
                dbBound: Boolean(data.dbBound),
            });
        } catch {
            setAuthState({
                checking: false,
                authenticated: false,
                configured: false,
                dbBound: false,
            });
        }
    };

    useEffect(() => {
        checkAuth();
    }, []);

    const loadProducts = async () => {
        setLoadingList(true);
        setListError('');
        try {
            const res = await fetch('/api/products', { credentials: 'same-origin' });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
            setProducts(Array.isArray(data) ? data : []);
        } catch (err) {
            setListError(err.message || 'Failed to load products.');
        } finally {
            setLoadingList(false);
        }
    };

    useEffect(() => {
        if (authState.authenticated) {
            loadProducts();
        }
    }, [authState.authenticated]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setAuthError('');
        setAuthSubmitting(true);
        try {
            const res = await fetch('/api/cms/auth', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ password }),
            });
            const data = await res.json();
            if (!res.ok) {
                setAuthError(data?.error || 'Login failed');
                return;
            }
            setPassword('');
            setAuthState((prev) => ({ ...prev, authenticated: true }));
        } catch {
            setAuthError('Could not reach /api/cms/auth. Deploy on Cloudflare Pages or run wrangler pages dev.');
        } finally {
            setAuthSubmitting(false);
        }
    };

    const handleLogout = async () => {
        await fetch('/api/cms/auth', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
        setAuthState((prev) => ({ ...prev, authenticated: false }));
        setProducts([]);
        resetForm();
    };

    const resetForm = () => {
        setEditingId(null);
        setForm(EMPTY_FORM);
        setExistingPreview('');
        setThumbMode('upload');
        setFormError('');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const startEdit = (product) => {
        setEditingId(product.id);
        setForm({
            name: product.name || '',
            slug: product.slug || '',
            description: product.description || '',
            type: product.type || 'shop',
            checkout_url: product.checkout_url || '',
            thumbnail_url: product.thumbnail_url || '',
            thumbnail_data: undefined, // preserve uploaded bytes unless user replaces/clears
            price: product.price || '',
            sale_price: product.sale_price || '',
        });
        setExistingPreview(product.image || '');
        setThumbMode(product.has_thumbnail_data ? 'upload' : product.thumbnail_url ? 'url' : 'upload');
        setFormError('');
        setNotice('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const getShareUrl = (item) => {
        const section = item.type === 'freebie' ? 'freebies' : 'shop';
        const path = item.share_path || `/hello/${section}/${encodeURIComponent(item.slug || item.id)}`;
        return `${window.location.origin}${path}`;
    };

    const copyShareLink = async (item) => {
        const url = getShareUrl(item);
        try {
            await navigator.clipboard.writeText(url);
            setCopiedId(item.id);
            setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 2000);
        } catch {
            setNotice(`Share link: ${url}`);
        }
    };

    const handleFileSelect = async (file) => {
        if (!file) return;
        setFormError('');
        setProcessingImage(true);
        try {
            const dataUrl = await cropImageToSquareDataUrl(file);
            setForm((prev) => ({ ...prev, thumbnail_data: dataUrl, thumbnail_url: '' }));
            setExistingPreview(dataUrl);
        } catch (err) {
            setFormError(err.message || 'Failed to process image.');
        } finally {
            setProcessingImage(false);
        }
    };

    const clearThumbnail = () => {
        setForm((prev) => ({ ...prev, thumbnail_data: null, thumbnail_url: '' }));
        setExistingPreview('');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const switchThumbMode = (mode) => {
        setThumbMode(mode);
        if (mode === 'url') {
            // Clear uploaded thumbnail when switching to URL mode
            setForm((prev) => ({ ...prev, thumbnail_data: null }));
            if (existingPreview.startsWith('data:') || existingPreview.startsWith('/api/products/')) {
                setExistingPreview('');
            }
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');
        setNotice('');

        if (!form.name.trim()) {
            setFormError('Product name is required.');
            return;
        }

        const payload = {
            name: form.name.trim(),
            slug: form.slug.trim(),
            description: form.description.trim(),
            type: form.type,
            checkout_url: form.checkout_url.trim(),
            thumbnail_url: thumbMode === 'url' ? form.thumbnail_url.trim() : '',
            price: form.price.trim(),
            sale_price: form.sale_price.trim(),
        };

        if (thumbMode === 'url') {
            payload.thumbnail_data = null;
        } else if (form.thumbnail_data !== undefined) {
            payload.thumbnail_data = form.thumbnail_data;
        }

        setSaving(true);
        try {
            const url = editingId ? `/api/products/${encodeURIComponent(editingId)}` : '/api/products';
            const method = editingId ? 'PUT' : 'POST';
            const res = await fetch(url, {
                method,
                headers: { 'content-type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (res.status === 401) {
                setAuthState((prev) => ({ ...prev, authenticated: false }));
                return;
            }
            if (!res.ok) {
                setFormError(data?.error || `Save failed (HTTP ${res.status})`);
                return;
            }

            if (editingId) {
                setProducts((prev) => prev.map((p) => (p.id === data.id ? data : p)));
                setNotice(`Updated "${data.name}".`);
            } else {
                setProducts((prev) => [data, ...prev]);
                setNotice(`Added "${data.name}".`);
            }
            resetForm();
        } catch (err) {
            setFormError(err.message || 'Network error while saving.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        setDeletingId(id);
        setNotice('');
        try {
            const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
                method: 'DELETE',
                credentials: 'same-origin',
            });
            if (res.status === 401) {
                setAuthState((prev) => ({ ...prev, authenticated: false }));
                return;
            }
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                setListError(data?.error || 'Failed to delete product.');
                return;
            }
            setProducts((prev) => prev.filter((p) => p.id !== id));
            if (editingId === id) resetForm();
            setConfirmDeleteId(null);
            setNotice('Product deleted.');
        } finally {
            setDeletingId(null);
        }
    };

    const activePreview =
        thumbMode === 'url'
            ? form.thumbnail_url.trim()
            : typeof form.thumbnail_data === 'string'
                ? form.thumbnail_data
                : form.thumbnail_data === null
                    ? ''
                    : existingPreview;

    const filteredProducts =
        filter === 'all' ? products : products.filter((p) => p.type === filter);
    const shopCount = products.filter((p) => p.type === 'shop').length;
    const freebieCount = products.filter((p) => p.type === 'freebie').length;

    // ── Checking session ────────────────────────────────────────────────────
    if (authState.checking) {
        return (
            <div className="min-h-screen bg-stone-50 flex items-center justify-center">
                <span className="text-xs uppercase tracking-[0.25em] text-slate-400">
                    Loading CMS...
                </span>
            </div>
        );
    }

    // ── Login gate ──────────────────────────────────────────────────────────
    if (!authState.authenticated) {
        return (
            <div className="min-h-screen bg-stone-50 flex flex-col">
                <div className="h-1 bg-[#880000]" />
                <div className="flex-1 flex items-center justify-center px-4 py-12">
                    <div className="w-full max-w-sm bg-white border border-slate-200 p-8 shadow-sm">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-8 h-1 bg-[#880000]" />
                            <span className="text-[10px] text-slate-400 uppercase tracking-[0.3em]">
                                Digital Products
                            </span>
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900 mb-1">Product CMS</h1>
                        <p className="text-xs text-slate-500 mb-6">
                            Manage products for /hello/shop and /hello/freebies.
                        </p>

                        {(!authState.configured || !authState.dbBound) && (
                            <div className="mb-5 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                                <p className="font-semibold flex items-center gap-1.5">
                                    <AlertCircle size={14} />
                                    Cloudflare Pages setup required
                                </p>
                                {!authState.dbBound && (
                                    <p>Bind D1 database myenglish as variable name DB.</p>
                                )}
                                {!authState.configured && (
                                    <p>Add CMS_PASSWORD as a secret in Pages environment variables.</p>
                                )}
                            </div>
                        )}

                        <form onSubmit={handleLogin} className="space-y-4">
                            <div>
                                <label
                                    htmlFor="cms-password"
                                    className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                                >
                                    Admin Password
                                </label>
                                <div className="relative">
                                    <Lock
                                        size={14}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                    />
                                    <input
                                        id="cms-password"
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Enter CMS password"
                                        autoComplete="current-password"
                                        required
                                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white transition-colors"
                                    />
                                </div>
                            </div>

                            {authError && (
                                <p className="text-xs text-[#880000] flex items-center gap-1.5">
                                    <AlertCircle size={13} />
                                    {authError}
                                </p>
                            )}

                            <button
                                type="submit"
                                disabled={authSubmitting || !password}
                                className="w-full py-2.5 bg-slate-900 text-white text-xs font-bold uppercase tracking-[0.2em] hover:bg-[#880000] disabled:opacity-50 transition-colors"
                            >
                                {authSubmitting ? 'Signing in...' : 'Sign In'}
                            </button>
                        </form>

                        <div className="mt-6 pt-5 border-t border-slate-100 flex justify-between text-[11px] text-slate-400">
                            <Link to="/hello/shop" className="hover:text-slate-700">
                                View /hello/shop
                            </Link>
                            <Link to="/hello" className="hover:text-slate-700">
                                Back to /hello
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // ── Authenticated CMS Workspace ─────────────────────────────────────────
    return (
        <div className="min-h-screen bg-stone-50 flex flex-col">
            {/* Top header */}
            <header className="bg-gradient-to-br from-slate-800 via-slate-900 to-[#2a0a0a] text-white border-b border-slate-800">
                <div className="h-1 bg-[#880000]" />
                <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 mb-1">
                            <div className="w-6 h-0.5 bg-[#880000]" />
                            <span className="text-[10px] text-white/50 uppercase tracking-[0.3em]">
                                Cloudflare D1 · myenglish
                            </span>
                        </div>
                        <h1 className="text-xl font-bold tracking-tight">Digital Product CMS</h1>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 text-xs">
                        <Link
                            to="/hello/shop"
                            target="_blank"
                            className="flex items-center gap-1.5 px-3 py-1.5 border border-white/15 hover:border-white/40 text-white/80 hover:text-white transition-colors"
                        >
                            <ShoppingBag size={13} />
                            <span>Shop</span>
                        </Link>
                        <Link
                            to="/hello/freebies"
                            target="_blank"
                            className="flex items-center gap-1.5 px-3 py-1.5 border border-white/15 hover:border-white/40 text-white/80 hover:text-white transition-colors"
                        >
                            <Gift size={13} />
                            <span>Freebies</span>
                        </Link>
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-[#880000] text-white transition-colors"
                        >
                            <LogOut size={13} />
                            <span>Logout</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Main grid */}
            <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left column: Add / Edit form */}
                <section className="lg:col-span-5 bg-white border border-slate-200 p-6">
                    <div className="flex items-center justify-between mb-5">
                        <div className="flex items-center gap-2.5">
                            <div className="w-5 h-1 bg-[#880000]" />
                            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-900">
                                {editingId ? 'Edit Product' : 'Add Digital Product'}
                            </h2>
                        </div>
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-900"
                            >
                                <X size={13} />
                                Cancel
                            </button>
                        )}
                    </div>

                    {notice && (
                        <div className="mb-4 px-3 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                                <Check size={14} />
                                {notice}
                            </span>
                            <button onClick={() => setNotice('')} aria-label="Dismiss notice">
                                <X size={13} />
                            </button>
                        </div>
                    )}

                    {formError && (
                        <div className="mb-4 px-3 py-2 bg-red-50 border border-red-200 text-[#880000] text-xs flex items-center gap-1.5">
                            <AlertCircle size={14} className="shrink-0" />
                            <span>{formError}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Type selector */}
                        <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5">
                                Catalogue Section
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, type: 'shop' }))}
                                    className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border transition-colors ${
                                        form.type === 'shop'
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                                    }`}
                                >
                                    <ShoppingBag size={13} />
                                    Shop
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, type: 'freebie' }))}
                                    className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border transition-colors ${
                                        form.type === 'freebie'
                                            ? 'bg-[#880000] text-white border-[#880000]'
                                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                                    }`}
                                >
                                    <Gift size={13} />
                                    Freebie
                                </button>
                            </div>
                        </div>

                        {/* Product Name */}
                        <div>
                            <label
                                htmlFor="product-name"
                                className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                            >
                                Product Name *
                            </label>
                            <input
                                id="product-name"
                                type="text"
                                required
                                maxLength={120}
                                value={form.name}
                                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                                placeholder="e.g. Daily English Speaking Pack"
                                className="w-full px-3 py-2 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white"
                            />
                        </div>

                        {/* Custom URL Slug */}
                        <div>
                            <label
                                htmlFor="product-slug"
                                className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                            >
                                Share URL Slug (Optional)
                            </label>
                            <div className="flex items-center border border-slate-200 focus-within:border-[#880000] bg-stone-50 focus-within:bg-white">
                                <span className="pl-3 pr-1 text-xs text-slate-400 select-none shrink-0">
                                    /hello/{form.type === 'freebie' ? 'freebies' : 'shop'}/
                                </span>
                                <input
                                    id="product-slug"
                                    type="text"
                                    maxLength={80}
                                    value={form.slug}
                                    onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                                    placeholder="auto-generated-from-name"
                                    className="w-full pr-3 py-2 text-sm bg-transparent focus:outline-none"
                                />
                            </div>
                        </div>

                        {/* Description */}
                        <div>
                            <label
                                htmlFor="product-description"
                                className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                            >
                                Description
                            </label>
                            <textarea
                                id="product-description"
                                rows={3}
                                maxLength={2000}
                                value={form.description}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, description: e.target.value }))
                                }
                                placeholder="Describe what is inside this product or freebie..."
                                className="w-full px-3 py-2 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white resize-y"
                            />
                        </div>

                        {/* lynk.id Checkout URL */}
                        <div>
                            <label
                                htmlFor="checkout-url"
                                className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                            >
                                lynk.id Checkout Page URL
                            </label>
                            <input
                                id="checkout-url"
                                type="text"
                                value={form.checkout_url}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, checkout_url: e.target.value }))
                                }
                                placeholder="https://lynk.id/azaynzxz/..."
                                className="w-full px-3 py-2 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white"
                            />
                            <p className="mt-1 text-[11px] text-slate-400">
                                Leave blank to display as &quot;Coming Soon&quot;.
                            </p>
                        </div>

                        {/* 1:1 Thumbnail */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                                    1:1 Thumbnail
                                </label>
                                <div className="flex border border-slate-200 text-[10px] uppercase tracking-wider">
                                    <button
                                        type="button"
                                        onClick={() => switchThumbMode('upload')}
                                        className={`px-2 py-0.5 flex items-center gap-1 ${
                                            thumbMode === 'upload'
                                                ? 'bg-slate-900 text-white'
                                                : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <Upload size={10} />
                                        Upload
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => switchThumbMode('url')}
                                        className={`px-2 py-0.5 flex items-center gap-1 ${
                                            thumbMode === 'url'
                                                ? 'bg-slate-900 text-white'
                                                : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <Link2 size={10} />
                                        URL
                                    </button>
                                </div>
                            </div>

                            {thumbMode === 'upload' ? (
                                <div
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setDragging(true);
                                    }}
                                    onDragLeave={() => setDragging(false)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setDragging(false);
                                        const file = e.dataTransfer.files?.[0];
                                        if (file) handleFileSelect(file);
                                    }}
                                    className={`border border-dashed p-3 transition-colors ${
                                        dragging
                                            ? 'border-[#880000] bg-red-50/40'
                                            : 'border-slate-300 bg-stone-50'
                                    }`}
                                >
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => handleFileSelect(e.target.files?.[0])}
                                    />

                                    <div className="flex items-center gap-3">
                                        <div className="w-20 h-20 aspect-square shrink-0 bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
                                            {activePreview ? (
                                                <img
                                                    src={activePreview}
                                                    alt="1:1 Thumbnail preview"
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <ImageIcon size={20} className="text-slate-300" />
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <p className="text-xs text-slate-600">
                                                {processingImage
                                                    ? 'Cropping to 1:1...'
                                                    : 'Drop an image or click to upload. Auto-cropped to 600x600 (1:1).'}
                                            </p>
                                            {typeof form.thumbnail_data === 'string' && (
                                                <p className="text-[11px] text-emerald-700 font-medium">
                                                    Ready ({estimateKb(form.thumbnail_data)} KB)
                                                </p>
                                            )}
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="px-2.5 py-1 bg-white border border-slate-300 hover:border-slate-900 text-[11px] font-medium text-slate-700"
                                                >
                                                    {activePreview ? 'Replace Image' : 'Choose Image'}
                                                </button>
                                                {activePreview && (
                                                    <button
                                                        type="button"
                                                        onClick={clearThumbnail}
                                                        className="text-[11px] text-slate-400 hover:text-[#880000]"
                                                    >
                                                        Remove
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <input
                                        type="text"
                                        value={form.thumbnail_url}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, thumbnail_url: e.target.value }))
                                        }
                                        placeholder="https://example.com/cover.jpg"
                                        className="w-full px-3 py-2 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white"
                                    />
                                    {activePreview && (
                                        <div className="flex items-center gap-3">
                                            <img
                                                src={activePreview}
                                                alt="Thumbnail preview"
                                                className="w-16 h-16 aspect-square object-cover border border-slate-200 bg-stone-100"
                                            />
                                            <span className="text-[11px] text-slate-400">
                                                Displayed cropped 1:1 on cards
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Optional Prices */}
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label
                                    htmlFor="product-price"
                                    className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                                >
                                    Price (Optional)
                                </label>
                                <input
                                    id="product-price"
                                    type="text"
                                    maxLength={40}
                                    value={form.price}
                                    onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                                    placeholder="e.g. 49000"
                                    className="w-full px-3 py-2 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white"
                                />
                            </div>
                            <div>
                                <label
                                    htmlFor="product-sale-price"
                                    className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-1.5"
                                >
                                    Sale Price (Optional)
                                </label>
                                <input
                                    id="product-sale-price"
                                    type="text"
                                    maxLength={40}
                                    value={form.sale_price}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, sale_price: e.target.value }))
                                    }
                                    placeholder="e.g. 29000"
                                    className="w-full px-3 py-2 text-sm border border-slate-200 focus:border-[#880000] focus:outline-none bg-stone-50 focus:bg-white"
                                />
                            </div>
                        </div>
                        <p className="text-[11px] text-slate-400 -mt-2">
                            Numbers auto-format to Rupiah (e.g. 49000 becomes Rp 49.000). Use 0 for Free, or leave blank.
                        </p>

                        <button
                            type="submit"
                            disabled={saving || processingImage}
                            className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-900 text-white text-xs font-bold uppercase tracking-[0.2em] hover:bg-[#880000] disabled:opacity-50 transition-colors"
                        >
                            {editingId ? <Check size={14} /> : <Plus size={14} />}
                            {saving
                                ? 'Saving...'
                                : editingId
                                    ? 'Save Changes'
                                    : 'Add Product'}
                        </button>
                    </form>
                </section>

                {/* Right column: Product list */}
                <section className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 text-[11px] font-semibold uppercase tracking-wider">
                            <button
                                onClick={() => setFilter('all')}
                                className={`px-3 py-1 transition-colors ${
                                    filter === 'all'
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                All ({products.length})
                            </button>
                            <button
                                onClick={() => setFilter('shop')}
                                className={`px-3 py-1 transition-colors ${
                                    filter === 'shop'
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                Shop ({shopCount})
                            </button>
                            <button
                                onClick={() => setFilter('freebie')}
                                className={`px-3 py-1 transition-colors ${
                                    filter === 'freebie'
                                        ? 'bg-[#880000] text-white'
                                        : 'text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                Freebies ({freebieCount})
                            </button>
                        </div>

                        <button
                            onClick={loadProducts}
                            disabled={loadingList}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-slate-900 text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                        >
                            <RotateCcw size={12} className={loadingList ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                    </div>

                    {listError && (
                        <div className="p-4 bg-red-50 border border-red-200 text-xs text-[#880000] flex items-center gap-2">
                            <AlertCircle size={15} />
                            <span>{listError}</span>
                        </div>
                    )}

                    {loadingList && products.length === 0 ? (
                        <div className="bg-white border border-slate-200 p-12 text-center text-xs uppercase tracking-[0.2em] text-slate-400">
                            Loading products...
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="bg-white border border-slate-200 p-12 text-center">
                            <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400 mb-1">
                                No products yet
                            </p>
                            <p className="text-xs text-slate-400">
                                Add your first digital product using the form on the left.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredProducts.map((item) => {
                                const displayPrice = formatRupiah(item.price);
                                const displaySale = formatRupiah(item.sale_price);
                                const isEditingThis = editingId === item.id;
                                const isConfirmingDelete = confirmDeleteId === item.id;

                                return (
                                    <div
                                        key={item.id}
                                        className={`bg-white border p-3.5 flex items-center gap-4 transition-colors ${
                                            isEditingThis
                                                ? 'border-[#880000] ring-1 ring-[#880000]/20'
                                                : 'border-slate-200'
                                        }`}
                                    >
                                        {/* 1:1 thumbnail */}
                                        <div className="w-16 h-16 aspect-square shrink-0 bg-stone-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                                            {item.image ? (
                                                <img
                                                    src={item.image}
                                                    alt={item.name}
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <ImageIcon size={18} className="text-slate-300" />
                                            )}
                                        </div>

                                        {/* Info */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                                                <span
                                                    className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                                        item.type === 'freebie'
                                                            ? 'bg-[#880000] text-white'
                                                            : 'bg-slate-900 text-white'
                                                    }`}
                                                >
                                                    {item.type}
                                                </span>
                                                {displaySale ? (
                                                    <span className="text-xs">
                                                        <span className="text-slate-400 line-through mr-1.5">
                                                            {displayPrice}
                                                        </span>
                                                        <span className="font-bold text-[#880000]">
                                                            {displaySale}
                                                        </span>
                                                    </span>
                                                ) : displayPrice ? (
                                                    <span className="text-xs font-bold text-slate-700">
                                                        {displayPrice}
                                                    </span>
                                                ) : null}
                                            </div>

                                            <h3 className="text-sm font-bold text-slate-900 truncate">
                                                {item.name}
                                            </h3>

                                            {/* Direct shareable page link */}
                                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                                <a
                                                    href={item.share_path || `/hello/${item.type === 'freebie' ? 'freebies' : 'shop'}/${encodeURIComponent(item.slug || item.id)}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs font-medium text-[#880000] hover:underline truncate max-w-full"
                                                >
                                                    <span className="truncate">
                                                        {item.share_path || `/hello/${item.type === 'freebie' ? 'freebies' : 'shop'}/${item.slug || item.id}`}
                                                    </span>
                                                    <ExternalLink size={11} className="shrink-0" />
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => copyShareLink(item)}
                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider border border-slate-200 text-slate-600 hover:border-slate-900 hover:text-slate-900"
                                                >
                                                    {copiedId === item.id ? (
                                                        <>
                                                            <Check size={10} className="text-emerald-600" />
                                                            Copied
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy size={10} />
                                                            Copy Link
                                                        </>
                                                    )}
                                                </button>
                                            </div>

                                            {item.checkout_url ? (
                                                <a
                                                    href={item.checkout_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 truncate max-w-full mt-0.5"
                                                >
                                                    <span className="truncate">Download/Checkout: {item.checkout_url}</span>
                                                    <ExternalLink size={10} className="shrink-0" />
                                                </a>
                                            ) : (
                                                <span className="text-[11px] uppercase tracking-wider text-slate-400 block mt-0.5">
                                                    Coming Soon (no checkout link)
                                                </span>
                                            )}
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {isConfirmingDelete ? (
                                                <>
                                                    <button
                                                        onClick={() => handleDelete(item.id)}
                                                        disabled={deletingId === item.id}
                                                        className="px-2.5 py-1.5 bg-[#880000] text-white text-[10px] font-bold uppercase tracking-wider hover:bg-[#660000] disabled:opacity-50"
                                                    >
                                                        {deletingId === item.id ? '...' : 'Confirm'}
                                                    </button>
                                                    <button
                                                        onClick={() => setConfirmDeleteId(null)}
                                                        className="px-2 py-1.5 border border-slate-200 text-slate-500 text-[10px] font-bold uppercase tracking-wider hover:text-slate-900"
                                                    >
                                                        No
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        onClick={() => startEdit(item)}
                                                        title="Edit product"
                                                        className="p-2 border border-slate-200 text-slate-600 hover:border-slate-900 hover:text-slate-900 transition-colors"
                                                    >
                                                        <Pencil size={14} />
                                                    </button>
                                                    <button
                                                        onClick={() => setConfirmDeleteId(item.id)}
                                                        title="Delete product"
                                                        className="p-2 border border-slate-200 text-slate-600 hover:border-[#880000] hover:text-[#880000] transition-colors"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
};

export default ProductCMS;
