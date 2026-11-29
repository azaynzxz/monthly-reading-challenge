import React, { useEffect, useState } from 'react';
import {
    X,
    Sparkles,
    ExternalLink,
    Download,
    Share2,
    Copy,
    Check,
} from 'lucide-react';
import { useHelloLang } from '../../contexts/HelloLangContext';

const ProductDetailModal = ({ item, onClose, onComingSoon }) => {
    const { t } = useHelloLang();
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!item) return;
        document.body.style.overflow = 'hidden';
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [item, onClose]);

    useEffect(() => {
        setCopied(false);
    }, [item?.product_id]);

    if (!item) return null;

    const { title, description, image, price, sale_price, link, isComingSoon, type, share_path } = item;

    const hasPrice = Boolean(price && price.trim() !== '');
    const isFree =
        price === 'Free' ||
        price === 'free' ||
        sale_price === 'Free' ||
        sale_price === 'free' ||
        (type === 'freebie' && !hasPrice && !sale_price);

    const hasSalePrice =
        sale_price &&
        sale_price.trim() !== '' &&
        sale_price !== 'Free' &&
        sale_price !== 'free' &&
        !isFree;

    const showPriceRow = isComingSoon || isFree || hasSalePrice || hasPrice;

    const shareUrl = `${window.location.origin}${share_path || window.location.pathname}`;

    const handlePrimaryAction = () => {
        if (isComingSoon) {
            onComingSoon?.();
        } else {
            window.open(link, '_blank', 'noopener,noreferrer');
        }
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
        } catch {
            window.prompt(t('copyLinkPrompt'), shareUrl);
        }
    };

    const handleShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title,
                    text: description || title,
                    url: shareUrl,
                });
                return;
            } catch (err) {
                if (err?.name === 'AbortError') return;
            }
        }
        handleCopyLink();
    };

    let buttonLabel;
    let buttonClass;
    if (isComingSoon) {
        buttonLabel = t('notifyMe');
        buttonClass = 'bg-slate-100 text-slate-600 hover:bg-slate-200';
    } else if (isFree) {
        buttonLabel = t('getFree');
        buttonClass = 'bg-[#880000] text-white hover:bg-[#660000]';
    } else {
        buttonLabel = t('buyNow');
        buttonClass = 'bg-slate-900 text-white hover:bg-[#880000]';
    }

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/60 z-40 animate-backdrop-in"
                onClick={onClose}
            />

            {/* Dialog */}
            <div className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-none">
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={title}
                    className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto pointer-events-auto animate-modal-in shadow-xl"
                >
                    {/* Swiss header bar */}
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 sticky top-0 bg-white z-10">
                        <div className="flex items-center gap-3">
                            <div className="w-6 h-1 bg-[#880000]" />
                            <span className="text-[10px] text-slate-400 uppercase tracking-[0.3em]">
                                {type === 'freebie' ? t('freebiesLabel') : t('shopLabel')}
                            </span>
                        </div>
                        <button
                            onClick={onClose}
                            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-stone-100 transition-colors"
                            aria-label={t('close')}
                        >
                            <X size={16} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
                        {/* 1:1 Thumbnail */}
                        <div className="sm:col-span-5">
                            <div className="aspect-square w-full overflow-hidden relative bg-stone-100 border border-slate-200">
                                {image ? (
                                    <img
                                        src={image}
                                        alt={title}
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                            e.target.style.display = 'none';
                                            e.target.nextSibling.style.display = 'flex';
                                        }}
                                    />
                                ) : null}
                                <div
                                    className="absolute inset-0 bg-stone-100 items-center justify-center"
                                    style={{ display: image ? 'none' : 'flex' }}
                                >
                                    <div className="w-12 h-12 border border-slate-200 flex items-center justify-center">
                                        <div className="w-5 h-0.5 bg-[#880000]" />
                                    </div>
                                </div>

                                {isComingSoon && (
                                    <div className="absolute top-2.5 right-2.5 bg-slate-900/85 backdrop-blur-sm px-2.5 py-1 flex items-center gap-1">
                                        <Sparkles size={10} className="text-[#ff6b6b]" />
                                        <span className="text-[9px] text-white uppercase tracking-[0.15em] font-medium">
                                            {t('comingSoon')}
                                        </span>
                                    </div>
                                )}

                                {isFree && !isComingSoon && (
                                    <div className="absolute top-2.5 right-2.5 bg-[#880000] px-2.5 py-1">
                                        <span className="text-[9px] text-white uppercase tracking-[0.15em] font-bold">
                                            {t('free')}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Details + Actions */}
                        <div className="sm:col-span-7 flex flex-col h-full">
                            <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug uppercase tracking-[0.04em]">
                                {title}
                            </h2>

                            {showPriceRow && (
                                <div className="mt-2">
                                    {isComingSoon ? (
                                        <span className="text-xs text-slate-400 uppercase tracking-wider">
                                            {t('comingSoon')}
                                        </span>
                                    ) : isFree ? (
                                        <span className="text-base font-bold text-[#880000]">
                                            {t('free')}
                                        </span>
                                    ) : hasSalePrice ? (
                                        <div className="flex items-baseline gap-2 flex-wrap">
                                            <span className="text-xs text-slate-400 line-through">
                                                {price}
                                            </span>
                                            <span className="text-base font-bold text-[#880000]">
                                                {sale_price}
                                            </span>
                                        </div>
                                    ) : (
                                        <span className="text-base font-bold text-slate-900">
                                            {price}
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Description */}
                            <div className="mt-4 pt-4 border-t border-slate-100 flex-1">
                                <span className="block text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400 mb-2">
                                    {t('description')}
                                </span>
                                {description ? (
                                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                                        {description}
                                    </p>
                                ) : (
                                    <p className="text-xs text-slate-400 italic">
                                        {t('noDescription')}
                                    </p>
                                )}
                            </div>

                            {/* Primary CTA + Share controls */}
                            <div className="mt-6 pt-4 border-t border-slate-100 space-y-2.5">
                                <button
                                    onClick={handlePrimaryAction}
                                    className={`w-full flex items-center justify-between px-4 py-3 text-xs font-bold uppercase tracking-[0.15em] transition-colors duration-200 ${buttonClass}`}
                                >
                                    <span>{buttonLabel}</span>
                                    {isComingSoon ? (
                                        <Sparkles size={14} />
                                    ) : isFree ? (
                                        <Download size={14} />
                                    ) : (
                                        <ExternalLink size={14} />
                                    )}
                                </button>

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={handleCopyLink}
                                        className="flex items-center justify-center gap-2 px-3 py-2.5 border border-slate-200 hover:border-slate-900 text-[11px] font-bold uppercase tracking-[0.15em] text-slate-700 hover:text-slate-900 transition-colors"
                                    >
                                        {copied ? (
                                            <>
                                                <Check size={13} className="text-emerald-600" />
                                                <span className="text-emerald-700">{t('linkCopied')}</span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={13} />
                                                <span>{t('copyLink')}</span>
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleShare}
                                        className="flex items-center justify-center gap-2 px-3 py-2.5 border border-slate-200 hover:border-[#880000] text-[11px] font-bold uppercase tracking-[0.15em] text-slate-700 hover:text-[#880000] transition-colors"
                                    >
                                        <Share2 size={13} />
                                        <span>{t('share')}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default ProductDetailModal;
