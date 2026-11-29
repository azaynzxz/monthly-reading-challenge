import React from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useHelloLang } from '../../contexts/HelloLangContext';

const ProductCard = ({ item, onSelect, onComingSoon }) => {
    const { t } = useHelloLang();
    const { title, image, price, sale_price, link, isComingSoon, type } = item;

    // "Free" detection — explicit Free/0 price, or a freebie with no price set
    const hasPrice = Boolean(price && price.trim() !== '');
    const isFree =
        price === 'Free' ||
        price === 'free' ||
        sale_price === 'Free' ||
        sale_price === 'free' ||
        (type === 'freebie' && !hasPrice && !sale_price);

    // Only show sale price row if it exists, is non-empty, and is not 'Free'
    // (when sale_price is Free the whole item is free — handled above)
    const hasSalePrice =
        sale_price &&
        sale_price.trim() !== '' &&
        sale_price !== 'Free' &&
        sale_price !== 'free' &&
        !isFree;

    const showPriceRow = isComingSoon || isFree || hasSalePrice || hasPrice;

    const handleOpen = () => {
        if (onSelect) {
            onSelect(item);
        } else if (isComingSoon) {
            onComingSoon?.();
        } else {
            window.open(link, '_blank', 'noopener,noreferrer');
        }
    };

    // ── Button label & style ────────────────────────────────────────────────
    let buttonLabel, buttonClass;
    if (isComingSoon) {
        buttonLabel = t('notifyMe');
        buttonClass = 'bg-slate-100 text-slate-400 hover:bg-slate-200';
    } else if (isFree) {
        buttonLabel = t('viewDetails');
        buttonClass = 'bg-[#880000] text-white hover:bg-[#660000]';
    } else {
        buttonLabel = t('viewDetails');
        buttonClass = 'bg-slate-900 text-white hover:bg-[#880000]';
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={handleOpen}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpen();
                }
            }}
            className="group cursor-pointer bg-white border border-slate-200 hover:border-[#880000] hover:shadow-md transition-all duration-200 flex flex-col overflow-hidden text-left"
        >
            {/* Image — strict 1:1 ratio */}
            <div className="aspect-square w-full overflow-hidden relative bg-stone-100">
                {image ? (
                    <img
                        src={image}
                        alt={title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        onError={(e) => {
                            e.target.style.display = 'none';
                            e.target.nextSibling.style.display = 'flex';
                        }}
                    />
                ) : null}
                {/* Fallback placeholder */}
                <div
                    className="absolute inset-0 bg-stone-100 items-center justify-center"
                    style={{ display: image ? 'none' : 'flex' }}
                >
                    <div className="w-10 h-10 border border-slate-200 flex items-center justify-center">
                        <div className="w-4 h-0.5 bg-[#880000]" />
                    </div>
                </div>

                {/* Coming Soon badge overlay */}
                {isComingSoon && (
                    <div className="absolute top-2 right-2 bg-slate-900/80 backdrop-blur-sm px-2 py-1 flex items-center gap-1">
                        <Sparkles size={10} className="text-[#ff6b6b]" />
                        <span className="text-[9px] text-white uppercase tracking-[0.15em] font-medium">
                            {t('comingSoon')}
                        </span>
                    </div>
                )}

                {/* Free badge overlay */}
                {isFree && !isComingSoon && (
                    <div className="absolute top-2 right-2 bg-[#880000] px-2 py-1">
                        <span className="text-[9px] text-white uppercase tracking-[0.15em] font-bold">
                            {t('free')}
                        </span>
                    </div>
                )}
            </div>

            {/* Card body */}
            <div className="p-3 flex flex-col flex-1">
                {/* Title */}
                <p className="text-xs font-bold text-slate-900 leading-snug mb-2 line-clamp-2 uppercase tracking-[0.06em]">
                    {title}
                </p>

                {/* Price area (hidden when a shop item has no price set) */}
                {showPriceRow ? (
                    <div className="mb-3 mt-auto">
                        {isComingSoon ? (
                            <span className="text-[11px] text-slate-400 uppercase tracking-wider">
                                {t('comingSoon')}
                            </span>
                        ) : isFree ? (
                            <span className="text-sm font-bold text-[#880000]">
                                {t('free')}
                            </span>
                        ) : hasSalePrice ? (
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="text-[11px] text-slate-400 line-through">{price}</span>
                                <span className="text-sm font-bold text-[#880000]">{sale_price}</span>
                            </div>
                        ) : (
                            <span className="text-sm font-bold text-slate-900">{price}</span>
                        )}
                    </div>
                ) : (
                    <div className="mt-auto" />
                )}

                {/* Action button */}
                <div
                    className={`w-full flex items-center justify-between px-3 py-2 text-[10px] font-bold uppercase tracking-[0.15em] transition-colors duration-200 ${buttonClass}`}
                >
                    <span>{buttonLabel}</span>
                    {isComingSoon ? (
                        <Sparkles size={12} />
                    ) : (
                        <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
                    )}
                </div>
            </div>
        </div>
    );
};

export default ProductCard;
