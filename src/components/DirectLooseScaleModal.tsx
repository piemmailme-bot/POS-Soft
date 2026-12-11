import React, { useEffect, useMemo, useState } from 'react';
import {
  Scale,
  X,
  Search,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { Product } from '../types';
import { playScannerBeep } from '../utils/audio';

interface DirectLooseScaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onAddToCart: (
    product: Product,
    quantityInBaseUnit: number,
    packetBarcode?: string,
    barcodeMode?: 'WITH_BARCODE' | 'WITHOUT_BARCODE',
    measuredWeightText?: string
  ) => void;
  initialProductId?: number;
}

const CATEGORY_DOT_PALETTE = [
  'bg-emerald-600',
  'bg-orange-500',
  'bg-sky-600',
  'bg-amber-500',
  'bg-violet-500',
  'bg-teal-600',
];

const getCategoryDotClass = (category: string): string => {
  const normalized = (category || '').trim().toLowerCase();
  if (normalized.includes('fertilizer') || normalized.includes('manure')) return 'bg-emerald-600';
  if (normalized.includes('pesticide') || normalized.includes('insecticide') || normalized.includes('fungicide')) {
    return 'bg-orange-500';
  }
  if (normalized.includes('seed')) return 'bg-sky-600';
  if (normalized.includes('grain') || normalized.includes('grocery') || normalized.includes('food')) {
    return 'bg-amber-500';
  }
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % CATEGORY_DOT_PALETTE.length;
  }
  return CATEGORY_DOT_PALETTE[Math.abs(hash) % CATEGORY_DOT_PALETTE.length];
};

const formatCleanRate = (rate: number): string => {
  if (!Number.isFinite(rate)) return '0';
  if (Number.isInteger(rate)) return String(rate);
  return rate.toFixed(2).replace(/0$/, '');
};

const formatCleanQty = (val: number): string => {
  if (!Number.isFinite(val) || val <= 0) return '0';
  return Number(val.toFixed(3)).toString();
};

export const DirectLooseScaleModal: React.FC<DirectLooseScaleModalProps> = ({
  isOpen,
  onClose,
  products,
  onAddToCart,
  initialProductId,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [weightInput, setWeightInput] = useState<string>('');
  const [unitScale, setUnitScale] = useState<'SMALL' | 'LARGE'>('SMALL'); // SMALL = Gm/ml, LARGE = Kg/ltr
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleReset = () => {
    setSelectedProductId(null);
    setSearchQuery('');
    setSelectedCategory('All');
    setWeightInput('');
    setUnitScale('SMALL');
    setSuccessMessage(null);
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedProductId(initialProductId ?? null);
      setSearchQuery('');
      setSelectedCategory('All');
      setWeightInput('');
      setUnitScale('SMALL');
      setSuccessMessage(null);
    }
  }, [isOpen, initialProductId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const inStockProducts = useMemo(
    () => products.filter((p) => Number(p.stock || 0) > 0),
    [products]
  );

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const p of inStockProducts) {
      const cat = (p.category || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return ['All', ...list];
  }, [inStockProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return inStockProducts
      .filter((p) => {
        if (selectedCategory !== 'All' && (p.category || '').trim() !== selectedCategory) {
          return false;
        }
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const stockA = Number(a.stock || 0);
        const stockB = Number(b.stock || 0);
        if (stockB !== stockA) return stockB - stockA;
        return (a.name || '').localeCompare(b.name || '');
      });
  }, [inStockProducts, selectedCategory, searchQuery]);

  const selectedProduct =
    selectedProductId !== null
      ? inStockProducts.find((p) => p.id === selectedProductId) || null
      : null;

  if (!isOpen) return null;

  const parsedWeight = parseFloat(weightInput);
  const weightValue = Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 0;

  const getProductRate = (p: Product): number =>
    p.sellingPriceWithGst && p.sellingPriceWithGst > 0
      ? p.sellingPriceWithGst
      : p.sellingPrice;

  const unitRate = selectedProduct ? getProductRate(selectedProduct) : 0;

  const isLiquidProduct =
    selectedProduct?.unit === 'LTR' || selectedProduct?.unit === 'ML';

  const calculateQuantities = () => {
    if (weightValue <= 0) {
      return {
        qtyInBaseUnit: 0,
        displayWeightText: '0',
        calculatedPrice: 0,
      };
    }

    if (!selectedProduct) {
      return {
        qtyInBaseUnit: 0,
        displayWeightText:
          unitScale === 'LARGE'
            ? `${formatCleanQty(weightValue)} KG`
            : `${formatCleanQty(weightValue / 1000)} KG`,
        calculatedPrice: 0,
      };
    }

    const pUnit = selectedProduct.unit;
    let qtyInBaseUnit = 0;
    let displayWeightText = '0';

    if (pUnit === 'KG') {
      qtyInBaseUnit = unitScale === 'LARGE' ? weightValue : weightValue / 1000;
      displayWeightText = `${formatCleanQty(qtyInBaseUnit)} KG`;
    } else if (pUnit === 'LTR') {
      qtyInBaseUnit = unitScale === 'LARGE' ? weightValue : weightValue / 1000;
      displayWeightText = `${formatCleanQty(qtyInBaseUnit)} LTR`;
    } else if (pUnit === 'GM') {
      qtyInBaseUnit = unitScale === 'LARGE' ? weightValue * 1000 : weightValue;
      displayWeightText =
        qtyInBaseUnit >= 1000
          ? `${formatCleanQty(qtyInBaseUnit / 1000)} KG`
          : `${formatCleanQty(qtyInBaseUnit)} GM`;
    } else if (pUnit === 'ML') {
      qtyInBaseUnit = unitScale === 'LARGE' ? weightValue * 1000 : weightValue;
      displayWeightText =
        qtyInBaseUnit >= 1000
          ? `${formatCleanQty(qtyInBaseUnit / 1000)} LTR`
          : `${formatCleanQty(qtyInBaseUnit)} ML`;
    } else {
      qtyInBaseUnit = weightValue;
      displayWeightText = `${formatCleanQty(qtyInBaseUnit)} ${pUnit}`;
    }

    const calculatedPrice = qtyInBaseUnit * unitRate;
    return { qtyInBaseUnit, displayWeightText, calculatedPrice };
  };

  const { qtyInBaseUnit, displayWeightText, calculatedPrice } = calculateQuantities();

  const handleAddDirectToCart = () => {
    if (!selectedProduct || weightValue <= 0 || qtyInBaseUnit <= 0) return;

    playScannerBeep();
    onAddToCart(
      selectedProduct,
      qtyInBaseUnit,
      undefined,
      'WITHOUT_BARCODE',
      displayWeightText
    );

    setSuccessMessage(`Added ${displayWeightText} of ${selectedProduct.name} to bill.`);
    setTimeout(() => {
      setSuccessMessage(null);
      onClose();
    }, 850);
  };

  const smallUnitLabel = isLiquidProduct ? 'ml' : 'gm';
  const largeUnitLabel = isLiquidProduct ? 'ltr' : 'kg';

  const smallPresets = [
    { value: 100, mode: 'SMALL' as const, label: `100 ${smallUnitLabel}` },
    { value: 250, mode: 'SMALL' as const, label: `250 ${smallUnitLabel}` },
    { value: 500, mode: 'SMALL' as const, label: `500 ${smallUnitLabel}` },
    { value: 1, mode: 'LARGE' as const, label: `1 ${largeUnitLabel}` },
  ];

  const largePresets = [
    { value: 1.5, mode: 'LARGE' as const, label: `1.5 ${largeUnitLabel}` },
    { value: 2, mode: 'LARGE' as const, label: `2 ${largeUnitLabel}` },
    { value: 2.5, mode: 'LARGE' as const, label: `2.5 ${largeUnitLabel}` },
    { value: 5, mode: 'LARGE' as const, label: `5 ${largeUnitLabel}` },
  ];

  const canAdd = Boolean(selectedProduct && weightValue > 0 && qtyInBaseUnit > 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm sm:text-base tracking-tight text-white truncate">
                Direct Loose Scale & Billing
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Without barcode · Automatic stock deduction
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-medium border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Reset selected product and scale weight"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-xs font-medium border border-slate-700 hover:border-rose-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Close Window (Esc)"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto">
          {successMessage && (
            <div className="mb-4 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Left Column: Search, Category Filters & Dense Product List */}
            <div className="md:col-span-6 flex flex-col gap-2.5 min-w-0">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, barcode, category"
                  className="w-full pl-9 pr-8 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {categories.map((category) => {
                  const isActive = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>

              {/* High-Density Product List */}
              <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                <div className="max-h-[370px] overflow-y-auto divide-y divide-slate-100">
                  {filteredProducts.length === 0 ? (
                    <div className="py-12 px-4 text-center text-xs text-slate-500">
                      {searchQuery.trim() || selectedCategory !== 'All'
                        ? 'No matching in-stock products found.'
                        : 'No in-stock products available.'}
                    </div>
                  ) : (
                    filteredProducts.map((p) => {
                      const isSelected = p.id === selectedProductId;
                      const rate = getProductRate(p);
                      const lowThreshold = Number(p.minStockLevel) > 0 ? Number(p.minStockLevel) : 15;
                      const isLowStock = Number(p.stock || 0) <= lowThreshold;
                      const dotClass = getCategoryDotClass(p.category);

                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedProductId(p.id)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50/90 ring-1 ring-inset ring-emerald-500/40'
                              : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`}
                              title={p.category}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-semibold text-slate-900 truncate leading-snug">
                                {p.name}
                              </div>
                              <div className="text-[11px] font-mono-code tabular-nums text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5 leading-tight">
                                <span className="truncate max-w-[140px]">
                                  {p.barcode || 'No Barcode'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {p.stock} {p.unit}
                                </span>
                                {isLowStock && (
                                  <span className="font-sans text-[11px] font-medium text-rose-600">
                                    Low stock
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-[13px] font-semibold font-mono-code tabular-nums text-slate-900 whitespace-nowrap">
                              ₹{formatCleanRate(rate)} / {p.unit}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* List Count Footer */}
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums px-0.5">
                <span>
                  {filteredProducts.length}{' '}
                  {filteredProducts.length === 1 ? 'product' : 'products'} shown
                </span>
                {selectedProduct && (
                  <span className="text-emerald-700 font-medium truncate max-w-[60%]">
                    Selected: {selectedProduct.name}
                  </span>
                )}
              </div>
            </div>

            {/* Right Column: Digital Weight Scale, Presets, Custom Quantity & CTA */}
            <div className="md:col-span-6 flex flex-col gap-3 min-w-0">
              {/* Digital Weight Scale Display */}
              <div className="bg-[#0B1220] rounded-2xl p-4 sm:p-5 border border-slate-800 text-white shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-mono-code tracking-wider border-b border-slate-800/90 pb-2.5">
                  <span className="text-slate-400">DIGITAL WEIGHT SCALE</span>
                  <span className="text-emerald-400 font-semibold">ONLINE</span>
                </div>

                <div className="mt-3 text-sm font-medium truncate">
                  {selectedProduct ? (
                    <span className="text-slate-100">{selectedProduct.name}</span>
                  ) : (
                    <span className="text-slate-500">Select a product from the list</span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 items-end">
                  <div>
                    <span className="text-[10px] font-mono-code tracking-wider text-slate-400 block">
                      MEASURED
                    </span>
                    <span className="text-2xl sm:text-[28px] font-bold font-mono-code tabular-nums text-emerald-400 leading-none mt-1.5 block tracking-tight">
                      {displayWeightText}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-mono-code tracking-wider text-slate-400 block">
                      AMOUNT
                    </span>
                    <span className="text-2xl sm:text-[28px] font-bold font-mono-code tabular-nums text-amber-400 leading-none mt-1.5 block tracking-tight">
                      ₹{calculatedPrice.toFixed(2)}
                    </span>
                  </div>
                </div>

                {selectedProduct && (
                  <div className="mt-3.5 pt-2.5 border-t border-slate-800/90 flex items-center justify-between text-[11px] font-mono-code tabular-nums text-slate-400">
                    <span>
                      Rate: ₹{formatCleanRate(unitRate)} / {selectedProduct.unit}
                    </span>
                    <span>
                      Stock: {selectedProduct.stock} {selectedProduct.unit}
                    </span>
                  </div>
                )}
              </div>

              {/* 4x2 Quick Weight Presets */}
              <div className="grid grid-cols-4 gap-2">
                {[...smallPresets, ...largePresets].map((preset) => {
                  const isActive =
                    weightValue === preset.value && unitScale === preset.mode;
                  return (
                    <button
                      key={`${preset.mode}-${preset.value}`}
                      type="button"
                      onClick={() => {
                        setWeightInput(String(preset.value));
                        setUnitScale(preset.mode);
                      }}
                      className={`py-2.5 px-1.5 rounded-xl border text-xs sm:text-[13px] font-medium tabular-nums text-center transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Custom Quantity + Unit Toggle Single Row */}
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canAdd) {
                      e.preventDefault();
                      handleAddDirectToCart();
                    }
                  }}
                  placeholder="Custom quantity"
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-medium font-mono-code tabular-nums bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                />

                <button
                  type="button"
                  onClick={() => setUnitScale('SMALL')}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    unitScale === 'SMALL'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  Gm / ml
                </button>

                <button
                  type="button"
                  onClick={() => setUnitScale('LARGE')}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    unitScale === 'LARGE'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  Kg / ltr
                </button>
              </div>

              {/* Primary Add to Bill Button */}
              <button
                type="button"
                onClick={handleAddDirectToCart}
                disabled={!canAdd}
                className={`w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all ${
                  canAdd
                    ? 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white shadow-sm cursor-pointer'
                    : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                }`}
              >
                Add to bill
              </button>

              <p className="text-[11px] text-slate-500 text-center leading-relaxed px-1">
                {selectedProduct
                  ? `Recorded as Direct Loose (Without Barcode) · Deducts ${formatCleanQty(qtyInBaseUnit)} ${selectedProduct.unit} from stock.`
                  : 'Select a product and tap a preset or enter a custom quantity to add directly to the bill.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
