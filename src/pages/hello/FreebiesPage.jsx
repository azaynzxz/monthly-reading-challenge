import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import SEO from '../../components/SEO';
import CatalogueGrid from '../../components/hello/CatalogueGrid';
import ProductDetailModal from '../../components/hello/ProductDetailModal';
import ComingSoonModal from '../../components/hello/ComingSoonModal';
import HelloFooter from '../../components/hello/HelloFooter';
import LangToggle from '../../components/hello/LangToggle';
import { fetchCatalogue } from '../../api/fetchCatalogue';
import { useHelloLang } from '../../contexts/HelloLangContext';

const FreebiesPage = () => {
    const navigate = useNavigate();
    const { slug } = useParams();
    const { t } = useHelloLang();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [isReady, setIsReady] = useState(false);

    const selectedItem = useMemo(() => {
        if (!slug) return null;
        return items.find((item) => item.slug === slug || item.product_id === slug) || null;
    }, [items, slug]);

    useEffect(() => {
        const timer = setTimeout(() => setIsReady(true), 50);
        return () => clearTimeout(timer);
    }, []);

    const loadItems = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchCatalogue('freebie');
            setItems(data);
        } catch (err) {
            console.error('[FreebiesPage] Failed to load freebies:', err);
            setError(t('failedToLoadFreebies'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadItems();
    }, []);

    return (
        <div
            className="min-h-screen bg-stone-50 flex flex-col transition-opacity duration-700"
            style={{ opacity: isReady ? 1 : 0 }}
        >
            <SEO
                title={selectedItem ? `${selectedItem.title} | Freebies | Mr. Zayn` : 'Free Resources | Mr. Zayn'}
                description={
                    selectedItem?.description ||
                    'Free English learning resources — PDF worksheets, vocabulary packs, and more. Completely free for all learners.'
                }
                ogImage={
                    selectedItem?.image
                        ? selectedItem.image.startsWith('http')
                            ? selectedItem.image
                            : `https://myenglish.my.id${selectedItem.image}`
                        : undefined
                }
                url={
                    selectedItem
                        ? `https://myenglish.my.id${selectedItem.share_path}`
                        : 'https://myenglish.my.id/hello/freebies'
                }
                type="website"
            />

            {/* Sticky mini header */}
            <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-100">
                <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
                    <button
                        onClick={() => navigate('/hello')}
                        className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors group"
                    >
                        <ArrowLeft
                            size={16}
                            className="group-hover:-translate-x-0.5 transition-transform"
                        />
                        <span className="text-xs uppercase tracking-[0.15em]">{t('back')}</span>
                    </button>

                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-1 bg-[#880000]" />
                            <span className="text-[10px] text-slate-400 uppercase tracking-[0.3em]">
                                {t('freebiesLabel')}
                            </span>
                        </div>
                        <LangToggle />
                    </div>
                </div>
            </header>

            {/* Page hero */}
            <section className="bg-gradient-to-br from-slate-800 via-slate-900 to-[#2a0a0a] px-6 py-12">
                <div className="max-w-4xl mx-auto">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-12 h-1 bg-[#880000]" />
                        <span className="text-xs text-white/50 uppercase tracking-[0.3em]">
                            {t('hundredPercentFree')}
                        </span>
                    </div>
                    <h1 className="text-3xl md:text-4xl text-white leading-tight">
                        <span className="font-extralight block">{t('freeResources').split(' ')[0]}</span>
                        <span className="font-bold text-[#ff6b6b]">
                            {t('freeResources').split(' ').slice(1).join(' ') || t('freeResources')}
                        </span>
                    </h1>
                    <p className="mt-3 text-sm text-white/50 max-w-sm leading-relaxed">
                        {t('freebiesHeroDesc')}
                    </p>
                </div>
            </section>

            {/* Grid section */}
            <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8">
                {error ? (
                    <div className="py-16 text-center">
                        <div className="flex items-center justify-center gap-3 mb-4">
                            <div className="w-8 h-px bg-[#880000]" />
                            <span className="text-xs text-slate-400 uppercase tracking-[0.3em]">
                                {t('error')}
                            </span>
                            <div className="w-8 h-px bg-[#880000]" />
                        </div>
                        <p className="text-sm text-slate-500 mb-6">{error}</p>
                        <button
                            onClick={loadItems}
                            className="group flex items-center gap-2 mx-auto px-5 py-2.5 bg-slate-900 text-white text-xs font-medium uppercase tracking-[0.15em] hover:bg-[#880000] transition-colors"
                        >
                            <RotateCcw
                                size={14}
                                className="group-hover:rotate-180 transition-transform duration-500"
                            />
                            {t('tryAgain')}
                        </button>
                    </div>
                ) : (
                    <CatalogueGrid
                        items={items}
                        loading={loading}
                        onSelect={(item) =>
                            navigate(`/hello/freebies/${encodeURIComponent(item.slug || item.product_id)}`)
                        }
                        onComingSoon={() => setModalOpen(true)}
                    />
                )}
            </main>

            <HelloFooter />

            <ProductDetailModal
                item={selectedItem}
                onClose={() => navigate('/hello/freebies')}
                onComingSoon={() => setModalOpen(true)}
            />

            <ComingSoonModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
        </div>
    );
};

export default FreebiesPage;
