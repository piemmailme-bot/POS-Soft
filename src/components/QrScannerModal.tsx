import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Zap,
  Barcode,
  Search,
  CheckCircle2,
  ShoppingCart,
  Trash2,
  PackageCheck,
  AlertCircle,
  Percent,
  PauseCircle,
  PlayCircle,
  QrCode,
  Banknote,
  Split,
  Scale,
  Tag,
  Users,
  ShieldAlert,
} from 'lucide-react';
import {
  Product,
  CartItem,
  LoosePacket,
  PaymentMode,
  PartyAccount,
  HeldCartBill,
  SocietyProfile,
  AdminStoreSettings,
} from '../types';
import { playScannerBeep } from '../utils/audio';
import { parseLooseBarcode, formatQuantityWithSubunit } from '../utils/looseBarcode';
import { getTransactionMode, isSellEnabled } from '../utils/transactionControl';

function getExGstSellingPrice(product: Product): number {
  if (product.sellingPriceWD && product.sellingPriceWD > 0) {
    return Number(product.sellingPriceWD);
  }
  const gstPct = Number(product.gstPercent || 0);
  const rawSp = Number(product.sellingPrice || 0);
  if (gstPct > 0 && product.sellingPriceWithGst && product.sellingPriceWithGst > 0) {
    return Number((product.sellingPriceWithGst / (1 + gstPct / 100)).toFixed(2));
  }
  return rawSp;
}

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  currentCart: CartItem[];
  loosePackets?: LoosePacket[];
  onProductScanned: (product: Product, quantity?: number, packetBarcode?: string) => void;
  onUpdateCartItem: (
    productId: number,
    quantity: number,
    barcodeMode?: 'WITH_BARCODE' | 'WITHOUT_BARCODE',
    packetBarcode?: string
  ) => void;
  onRemoveCartItem: (
    productId: number,
    barcodeMode?: 'WITH_BARCODE' | 'WITHOUT_BARCODE',
    packetBarcode?: string
  ) => void;
  onClearCart?: () => void;
  onProceedToPayment?: (mode: PaymentMode) => void;
  onProceedToCheckout?: () => void;
  discountMode?: 'AMOUNT' | 'PERCENT';
  setDiscountMode?: (mode: 'AMOUNT' | 'PERCENT') => void;
  discountValue?: string;
  setDiscountValue?: (val: string) => void;
  selectedMemberId?: string;
  setSelectedMemberId?: (id: string) => void;
  setSelectedCustomer?: (name: string) => void;
  setBuyerGstin?: (gstin: string) => void;
  members?: PartyAccount[];
  heldBills?: HeldCartBill[];
  onHoldCurrentBill?: () => void;
  onResumeHeldBill?: (billId: string) => void;
  onDiscardHeldBill?: (billId: string) => void;
  society?: SocietyProfile;
  adminSettings?: AdminStoreSettings;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  products,
  currentCart,
  loosePackets,
  onProductScanned,
  onUpdateCartItem,
  onRemoveCartItem,
  onClearCart,
  onProceedToPayment,
  onProceedToCheckout,
  discountMode = 'AMOUNT',
  setDiscountMode,
  discountValue = '',
  setDiscountValue,
  selectedMemberId = '',
  setSelectedMemberId,
  setSelectedCustomer,
  setBuyerGstin,
  members = [],
  heldBills = [],
  onHoldCurrentBill,
  onResumeHeldBill,
  onDiscardHeldBill,
  society,
  adminSettings,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [recentlyScannedId, setRecentlyScannedId] = useState<number | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [showHeldList, setShowHeldList] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedCategory('All');
    }
  }, [isOpen]);

  const categoryTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      const cat = (p.category || '').trim();
      if (cat) {
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }
    return [
      { name: 'All', count: products.length },
      ...Array.from(counts.entries()).map(([name, count]) => ({ name, count })),
    ];
  }, [products]);

  const txMode = getTransactionMode(adminSettings);
  const sellAllowed = isSellEnabled(adminSettings);
  const memberParties = members.filter((m) => m.partyType === 'MEMBER' && m.isActive !== false);

  const triggerPayment = (mode: PaymentMode) => {
    if (!sellAllowed || currentCart.length === 0) return;
    if (mode === 'UPI' && adminSettings?.upiPaymentsEnabled === false) return;
    if (mode === 'CASH' && adminSettings?.cashPaymentsEnabled === false) return;
    if (
      mode === 'SPLIT' &&
      (adminSettings?.cashPaymentsEnabled === false || adminSettings?.upiPaymentsEnabled === false)
    ) {
      return;
    }
    if (onProceedToPayment) {
      onProceedToPayment(mode);
    } else if (onProceedToCheckout) {
      onProceedToCheckout();
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'F8' && currentCart.length > 0 && sellAllowed) {
        e.preventDefault();
        triggerPayment('UPI');
      } else if (e.key === 'F9' && currentCart.length > 0 && sellAllowed) {
        e.preventDefault();
        triggerPayment('CASH');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentCart.length, sellAllowed, adminSettings]);

  const showNotification = (message: string, type: 'success' | 'error', duration = 2500) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), duration);
  };

  // Normalize query (strip leading # so #890100765964 matches 890100765964)
  const trimmedQuery = manualCode.trim();
  const normalizedQuery = trimmedQuery.replace(/^#+/, '').trim().toLowerCase();
  const textQuery = trimmedQuery.toLowerCase();

  // Matching loose packets by unique/base barcode
  const matchingLooseProductIds = new Set<number>();
  if (trimmedQuery && loosePackets && loosePackets.length > 0) {
    for (const lp of loosePackets) {
      const uniqueCode = (lp.uniqueBarcode || '').toLowerCase();
      const baseCode = (lp.baseBarcode || '').toLowerCase();
      if (
        normalizedQuery &&
        (uniqueCode.includes(normalizedQuery) || baseCode.includes(normalizedQuery))
      ) {
        matchingLooseProductIds.add(lp.productId);
      }
    }
  }

  // Filter products by selected category tab + optional search query
  const categoryFilteredProducts =
    selectedCategory === 'All'
      ? products
      : products.filter((p) => (p.category || '').trim() === selectedCategory);

  const rawFilteredProducts = !trimmedQuery
    ? categoryFilteredProducts
    : categoryFilteredProducts.filter((p) => {
        const barcodeLower = (p.barcode || '').toLowerCase();
        const nameLower = (p.name || '').toLowerCase();
        const categoryLower = (p.category || '').toLowerCase();

        return (
          (normalizedQuery.length > 0 && barcodeLower.includes(normalizedQuery)) ||
          (normalizedQuery.length > 0 && p.id.toString() === normalizedQuery) ||
          nameLower.includes(textQuery) ||
          (normalizedQuery.length > 0 && nameLower.includes(normalizedQuery)) ||
          categoryLower.includes(textQuery) ||
          matchingLooseProductIds.has(p.id)
        );
      });

  // Sort: available stock first (highest → lowest), followed by 0 / out-of-stock items at the bottom
  const filteredProducts = [...rawFilteredProducts].sort((a, b) => {
    const stockA = Number(a.stock || 0);
    const stockB = Number(b.stock || 0);
    const hasStockA = stockA > 0 ? 1 : 0;
    const hasStockB = stockB > 0 ? 1 : 0;
    if (hasStockB !== hasStockA) return hasStockB - hasStockA;
    if (stockB !== stockA) return stockB - stockA;
    return (a.name || '').localeCompare(b.name || '');
  });

  // Calculate bill totals matching Active Sales Bill (Excl.-GST Base + Discount + Output GST + Round Off)
  const rawExGstSubtotal = currentCart.reduce(
    (sum, item) => sum + getExGstSellingPrice(item.product) * item.quantity,
    0
  );
  const parsedDiscountNum = Math.max(0, Number(discountValue || 0) || 0);
  const billDiscountAmt =
    rawExGstSubtotal > 0 && parsedDiscountNum > 0
      ? discountMode === 'PERCENT'
        ? Number(((rawExGstSubtotal * Math.min(100, parsedDiscountNum)) / 100).toFixed(2))
        : Number(Math.min(rawExGstSubtotal, parsedDiscountNum).toFixed(2))
      : 0;
  const discFactor =
    rawExGstSubtotal > 0 ? Math.max(0, (rawExGstSubtotal - billDiscountAmt) / rawExGstSubtotal) : 1;
  const taxableSubtotal = Number(Math.max(0, rawExGstSubtotal - billDiscountAmt).toFixed(2));
  const totalGst = currentCart.reduce((sum, item) => {
    const gstPct = Number(item.product.gstPercent || 0);
    const itemBaseAfterDisc = getExGstSellingPrice(item.product) * discFactor * item.quantity;
    return sum + (itemBaseAfterDisc * gstPct) / 100;
  }, 0);
  const rawTotal = Math.max(0, Number((taxableSubtotal + totalGst).toFixed(2)));
  const grandTotal = Math.ceil(rawTotal);
  const roundOff = Number((grandTotal - rawTotal).toFixed(2));
  const totalItemUnits = currentCart.reduce((sum, item) => sum + item.quantity, 0);

  // Handle scanned barcode / text
  const handleBarcodeDetection = (decodedText: string) => {
    const rawText = decodedText.trim();
    const cleanText = rawText.replace(/^#+/, '').trim();
    if (!cleanText) return;

    // Check loose barcode parser first (supports loose suffix e.g. BASECODE-250G and EAN-13 scale codes)
    const looseResult = parseLooseBarcode(cleanText, products, loosePackets);

    if (looseResult) {
      const { product, quantityInBaseUnit, weightText, calculatedPrice, alreadySold, alreadySoldInfo, packet } = looseResult;

      if (alreadySold) {
        showNotification(alreadySoldInfo || `Package #${cleanText} was ALREADY SOLD!`, 'error', 4500);
        return;
      }

      if (product.stock <= 0) {
        showNotification(`${product.name} is OUT OF STOCK.`, 'error', 3000);
        return;
      }

      playScannerBeep();
      onProductScanned(product, quantityInBaseUnit, packet?.uniqueBarcode);
      setRecentlyScannedId(product.id);
      showNotification(`Added to Bill: ${product.name} (${weightText} - ₹${calculatedPrice.toFixed(2)})`, 'success', 2500);
      setTimeout(() => setRecentlyScannedId(null), 1800);
      return;
    }

    const cleanLower = cleanText.toLowerCase();

    // Direct match by barcode, substring, ID, or exact/unique product name
    const found =
      products.find((p) => (p.barcode || '').toLowerCase() === cleanLower) ||
      products.find((p) => p.barcode && cleanLower.includes(p.barcode.toLowerCase())) ||
      products.find((p) => p.id.toString() === cleanText) ||
      products.find((p) => (p.name || '').trim().toLowerCase() === cleanLower) ||
      (filteredProducts.length === 1 && rawText === trimmedQuery ? filteredProducts[0] : undefined);

    if (found) {
      if (found.stock <= 0) {
        showNotification(`${found.name} is OUT OF STOCK.`, 'error', 3000);
        return;
      }

      playScannerBeep();
      onProductScanned(found, 1);
      setRecentlyScannedId(found.id);
      showNotification(`Added to Bill: ${found.name}`, 'success', 2500);
      setTimeout(() => setRecentlyScannedId(null), 1800);
    } else {
      showNotification(`No matching product found for "${rawText}".`, 'error', 3000);
    }
  };

  // Handle manual or USB barcode gun input
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleBarcodeDetection(manualCode);
    setManualCode('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/40 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
              <Barcode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">Product Barcode & QR Reader</h3>
              <p className="text-xs text-slate-400">
                Scan with USB gun or click items to instantly add them to the bill on the right
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="group flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-xs font-bold border border-slate-700 hover:border-rose-500 transition-all shadow-sm active:scale-95 cursor-pointer"
            title="Close Window (or press Esc key)"
          >
            <X className="w-4 h-4 text-rose-400 group-hover:text-white transition-colors" />
            <span>Close ✕</span>
          </button>
        </div>

        {/* 2-Column Main Layout: Left = Scanner & Products | Right = Added Items */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT SIDE: USB SCANNER & QUICK DATABASE PRODUCTS */}
          <div className="lg:col-span-7 space-y-3.5">
            {notification && (
              <div
                className={`p-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold border animate-fadeIn ${
                  notification.type === 'error'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {notification.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                )}
                <span>{notification.message}</span>
              </div>
            )}

            {/* Barcode Gun / Manual Input */}
            <form onSubmit={handleManualSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Type barcode or product name (e.g. 890100765964)..."
                  className="w-full pl-10 pr-9 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono-code font-bold"
                  autoFocus
                />
                {manualCode && (
                  <button
                    type="button"
                    onClick={() => setManualCode('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
                    title="Clear search to show all products"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow"
              >
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Scan / Add</span>
              </button>
            </form>

            {/* Product Category Tabs */}
            {categoryTabs.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {categoryTabs.map((tab) => {
                  const isActive = selectedCategory === tab.name;
                  return (
                    <button
                      key={tab.name}
                      type="button"
                      onClick={() => setSelectedCategory(tab.name)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span>{tab.name}</span>
                      <span
                        className={`text-[10px] font-mono-code tabular-nums ${
                          isActive ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick-Scan Attached Database Products List */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {trimmedQuery
                    ? filteredProducts.length > 0
                      ? `Matching Products (${filteredProducts.length} Found${selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''} — Click to Add)`
                      : 'No Matching Product Found'
                    : `${selectedCategory === 'All' ? 'Database Products' : selectedCategory} (${filteredProducts.length} — Click to Beep & Add to Bill)`}
                </span>
                <span className="text-[10px] text-slate-400">
                  {trimmedQuery ? 'Live Database Match' : 'Instant 1-Click Scan'}
                </span>
              </div>

              {/* Compact product grid */}
              {filteredProducts.length === 0 ? (
                <div className="py-12 px-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-center">
                  <Barcode className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-xs font-bold text-slate-700">
                    {trimmedQuery
                      ? `No product matched "${trimmedQuery}"${selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}`
                      : `No products in ${selectedCategory}`}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Reset the category or search filter to view all database products.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setManualCode('');
                      setSelectedCategory('All');
                    }}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Show All Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[370px] overflow-y-auto pr-1">
                  {filteredProducts.map((item) => {
                    const isRecentlyAdded = recentlyScannedId === item.id;
                    const inCartItem = currentCart.find((c) => c.product.id === item.id);
                    const hasBatch = item.batchNo && item.batchNo !== '0';
                    const isOutOfStock = Number(item.stock || 0) <= 0;
                    const isLowStock =
                      !isOutOfStock && item.minStockLevel > 0 && Number(item.stock) <= Number(item.minStockLevel);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleBarcodeDetection(item.barcode)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between group ${
                          isRecentlyAdded
                            ? 'border-emerald-500 bg-emerald-100/70 ring-2 ring-emerald-500'
                            : inCartItem
                            ? 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-100/60'
                            : isOutOfStock
                            ? 'border-slate-200/80 bg-slate-50/70 opacity-75 hover:opacity-100 hover:border-slate-300'
                            : 'border-slate-200 bg-white hover:border-emerald-500 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 leading-snug line-clamp-1 block">
                              {item.name}
                            </span>
                            {trimmedQuery && (
                              <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                                {item.category}
                                {hasBatch ? ` · Batch: ${item.batchNo}` : ''}
                                {item.gstPercent ? ` · GST ${item.gstPercent}%` : ''}
                              </span>
                            )}
                          </div>
                          {inCartItem && (
                            <span className="text-[10px] font-extrabold bg-emerald-600 text-white px-1.5 py-0.5 rounded font-mono-code flex-shrink-0">
                              {inCartItem.quantity} in bill
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                          <div className="font-mono-code text-slate-500 text-[10px] truncate max-w-[140px]">
                            #{item.barcode}
                          </div>
                          <div className="flex items-center gap-1.5 font-mono-code">
                            <span className="font-bold text-emerald-800 text-xs">
                              ₹{(item.sellingPriceWithGst && item.sellingPriceWithGst > 0 ? item.sellingPriceWithGst : item.sellingPrice).toFixed(2)}/{item.unit}
                            </span>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                isOutOfStock
                                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                  : isLowStock
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {item.stock} left
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT SIDE: ACTIVE SALES BILL WINDOW */}
          <div className="lg:col-span-5 space-y-3">
            {heldBills.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowHeldList(!showHeldList)}
                    className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5 cursor-pointer"
                  >
                    <PauseCircle className="w-4 h-4 text-amber-700" />
                    <span>
                      {heldBills.length} Parked / Held {heldBills.length === 1 ? 'Bill' : 'Bills'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHeldList(!showHeldList)}
                    className="text-[11px] font-bold text-amber-800 underline cursor-pointer"
                  >
                    {showHeldList ? 'Hide' : 'Show & Resume'}
                  </button>
                </div>
                {showHeldList && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1 border-t border-amber-200">
                    {heldBills.map((hb) => (
                      <div
                        key={hb.id}
                        className="bg-white rounded-lg p-2 border border-amber-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {hb.customerName || 'Walk-in Customer'}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono-code">
                            {hb.items.length} items · Parked {hb.heldAt}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {onResumeHeldBill && (
                            <button
                              type="button"
                              onClick={() => {
                                onResumeHeldBill(hb.id);
                                setShowHeldList(false);
                              }}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <PlayCircle className="w-3 h-3" />
                              <span>Resume</span>
                            </button>
                          )}
                          {onDiscardHeldBill && (
                            <button
                              type="button"
                              onClick={() => onDiscardHeldBill(hb.id)}
                              className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                              title="Discard parked bill"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden flex flex-col">
              {/* Active Sales Bill Dark Header */}
              <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShoppingCart className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h4 className="font-bold text-xs leading-tight truncate">Active Sales Bill</h4>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {currentCart.length > 0 && onHoldCurrentBill && (
                    <button
                      type="button"
                      onClick={onHoldCurrentBill}
                      className="px-1.5 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 text-[10px] font-bold border border-amber-500/40 transition-all flex items-center gap-1 cursor-pointer"
                      title="Hold / Park this bill to serve next customer"
                    >
                      <PauseCircle className="w-3 h-3" />
                      <span>Hold</span>
                    </button>
                  )}
                  {currentCart.length > 0 && onClearCart && (
                    <button
                      type="button"
                      onClick={onClearCart}
                      className="px-1.5 py-0.5 rounded-md bg-rose-600/30 hover:bg-rose-600 text-rose-200 hover:text-white text-[10px] font-bold border border-rose-500/40 transition-all flex items-center gap-1 cursor-pointer"
                      title="Clear all items from cart"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono-code border border-emerald-500/30 font-bold"
                    title={`${totalItemUnits} total units`}
                  >
                    {currentCart.length}
                  </span>
                </div>
              </div>

              {/* Optional Cooperative Member Selector */}
              {memberParties.length > 0 && setSelectedMemberId && setSelectedCustomer && (
                <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
                  <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1 mb-0.5">
                    <Users className="w-2.5 h-2.5 text-emerald-600" />
                    <span>Member / Farmer (Optional)</span>
                  </label>
                  <select
                    value={selectedMemberId}
                    onChange={(e) => {
                      const mid = e.target.value;
                      setSelectedMemberId(mid);
                      const found = memberParties.find((m) => m.id === mid);
                      if (found) {
                        setSelectedCustomer(found.name);
                        if (setBuyerGstin) setBuyerGstin(found.gstin || '');
                      } else {
                        setSelectedCustomer('Walk-in Customer');
                        if (setBuyerGstin) setBuyerGstin('');
                      }
                    }}
                    className="w-full text-[11px] font-semibold bg-white border border-slate-300 rounded-md px-1.5 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">-- Walk-in / Cash Customer --</option>
                    {memberParties.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.memberNo ? `(${m.memberNo})` : ''} {m.phone ? `· ${m.phone}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Compact Cart Items */}
              <div className="px-2.5 py-1 max-h-[340px] overflow-y-auto divide-y divide-slate-100 flex-1">
                {currentCart.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">
                    <PackageCheck className="w-8 h-8 mx-auto mb-1.5 text-slate-300 opacity-70" />
                    <p className="text-xs font-semibold text-slate-600">Cart is empty</p>
                    <p className="text-[10.5px] text-slate-400 mt-0.5 max-w-[200px] mx-auto">
                      Scan a barcode or tap any product on the left to build the Active Sales Bill.
                    </p>
                  </div>
                ) : (
                  currentCart.map((item, idx) => {
                    const isWithoutBarcode = item.barcodeMode === 'WITHOUT_BARCODE';
                    const itemGstPct = Number(item.product.gstPercent || 0);
                    const itemBaseUnit = getExGstSellingPrice(item.product);
                    const itemLineWithGst = Number(
                      (itemBaseUnit * item.quantity * (1 + itemGstPct / 100)).toFixed(2)
                    );
                    return (
                      <div
                        key={`${item.product.id}-${item.barcodeMode || 'barcode'}-${item.packetBarcode || ''}-${idx}`}
                        className="py-1.5 flex items-center justify-between gap-1.5"
                      >
                        <div className="flex-1 min-w-0">
                          <h5 className="font-bold text-[11px] text-slate-900 truncate leading-tight" title={item.product.name}>
                            {item.product.name}
                          </h5>
                          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-0.5 leading-tight">
                            {isWithoutBarcode ? (
                              <span className="px-1 py-0 rounded text-[8.5px] font-black bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-0.5 shrink-0">
                                <Scale className="w-2 h-2 text-amber-700" />
                                Loose
                              </span>
                            ) : (
                              <span className="px-1 py-0 rounded text-[8.5px] font-black font-mono-code bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-0.5 shrink-0">
                                <Tag className="w-2 h-2 text-emerald-700 shrink-0" />
                                <span>{item.packetBarcode || item.product.barcode || `SKU ${item.product.id}`}</span>
                              </span>
                            )}
                            <span className="text-[9.5px] text-slate-500 font-mono-code">
                              ₹{itemBaseUnit.toFixed(2)}×
                              <strong className="text-emerald-800">
                                {item.measuredWeightText || formatQuantityWithSubunit(item.quantity, item.product.unit)}
                              </strong>
                              {itemGstPct > 0 && <span className="text-slate-400"> +{itemGstPct}%</span>}
                              {isWithoutBarcode && (item.product.barcode || item.product.id) && (
                                <span className="text-slate-400">
                                  {' '}· {item.product.barcode || `SKU ${item.product.id}`}
                                </span>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <div className="flex items-center border border-slate-200 rounded-md bg-slate-50">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCartItem(
                                  item.product.id,
                                  item.quantity - (isWithoutBarcode ? 0.25 : 1),
                                  item.barcodeMode,
                                  item.packetBarcode
                                )
                              }
                              className="px-1.5 py-0.5 text-slate-600 hover:bg-slate-200 text-[10.5px] font-bold cursor-pointer leading-none"
                              title="Decrease"
                            >
                              -
                            </button>
                            <span className="px-1 text-[10.5px] font-bold text-slate-800 font-mono-code tabular-nums">
                              {item.quantity >= 1 ? item.quantity.toFixed(1) : item.quantity.toFixed(3)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (item.quantity < item.product.stock) {
                                  onUpdateCartItem(
                                    item.product.id,
                                    item.quantity + (isWithoutBarcode ? 0.25 : 1),
                                    item.barcodeMode,
                                    item.packetBarcode
                                  );
                                }
                              }}
                              disabled={item.quantity >= item.product.stock}
                              className="px-1.5 py-0.5 text-slate-600 hover:bg-slate-200 text-[10.5px] font-bold disabled:opacity-30 cursor-pointer leading-none"
                              title="Increase"
                            >
                              +
                            </button>
                          </div>

                          <div className="text-right min-w-[52px]">
                            <span className="font-mono-code tabular-nums font-bold text-[11px] text-slate-900">
                              ₹{itemLineWithGst.toFixed(2)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onRemoveCartItem(item.product.id, item.barcodeMode, item.packetBarcode)
                            }
                            className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors cursor-pointer"
                            title="Remove from bill"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Compact Totals, Discount & Direct Payment Buttons */}
              {currentCart.length > 0 && (
                <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-200 space-y-1.5">
                  {setDiscountValue && setDiscountMode && (
                    <div className="flex items-center justify-between gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-1">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                        <Percent className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>Discount</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="flex rounded-md bg-slate-100 p-0.5 border border-slate-200 text-[9.5px] font-extrabold">
                          <button
                            type="button"
                            onClick={() => setDiscountMode('AMOUNT')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                              discountMode === 'AMOUNT'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ₹
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiscountMode('PERCENT')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                              discountMode === 'PERCENT'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            %
                          </button>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max={discountMode === 'PERCENT' ? 100 : undefined}
                          step="any"
                          value={discountValue}
                          onChange={(e) => setDiscountValue(e.target.value)}
                          placeholder="0"
                          className="w-16 px-1.5 py-0.5 text-right text-[11px] font-mono-code font-bold bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        {billDiscountAmt > 0 && (
                          <button
                            type="button"
                            onClick={() => setDiscountValue('')}
                            className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Clear discount"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-0.5 text-[11px]">
                    {billDiscountAmt > 0 && (
                      <>
                        <div className="flex justify-between text-slate-500">
                          <span>Gross Value (Excl. GST):</span>
                          <span className="font-mono-code">₹{rawExGstSubtotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>
                            - Discount ({discountMode === 'PERCENT' ? `${Math.min(100, parsedDiscountNum)}%` : 'Flat'}):
                          </span>
                          <span className="font-mono-code">-₹{billDiscountAmt.toFixed(2)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>Taxable Base (Excl. GST):</span>
                      <span className="font-mono-code font-bold text-slate-800">
                        ₹{taxableSubtotal.toFixed(2)}
                      </span>
                    </div>
                    {totalGst > 0 && (
                      <div className="flex justify-between text-emerald-800 font-bold">
                        <span>+ Output GST (CGST + SGST):</span>
                        <span className="font-mono-code">₹{totalGst.toFixed(2)}</span>
                      </div>
                    )}
                    {roundOff !== 0 && (
                      <div className="flex justify-between text-slate-500 font-semibold">
                        <span>+ Round Off Adj.:</span>
                        <span className="font-mono-code">
                          {roundOff > 0
                            ? `+₹${roundOff.toFixed(2)}`
                            : `-₹${Math.abs(roundOff).toFixed(2)}`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-baseline border-t border-slate-200 pt-1.5">
                    <span className="font-extrabold text-xs text-slate-900">
                      Net Payable (Rounded):
                    </span>
                    <span className="text-lg font-extrabold text-emerald-700 font-mono-code tabular-nums">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>

                  {!sellAllowed ? (
                    <div
                      className={`pt-1.5 p-2 border rounded-lg text-[11px] space-y-0.5 text-center ${
                        txMode === 'ONLY_PURCHASE'
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                          : 'bg-rose-50 border-rose-300 text-rose-800'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>
                          {txMode === 'ONLY_PURCHASE'
                            ? 'POS Sales Paused (Only Purchase Mode)'
                            : 'Billing Stopped by Admin'}
                        </span>
                      </div>
                      <p className="text-[10px] opacity-85">
                        {adminSettings?.haltReason ||
                          'Sales transactions are currently blocked by Society Administration.'}
                      </p>
                    </div>
                  ) : (
                    <div className="pt-1 space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => triggerPayment('UPI')}
                          disabled={adminSettings?.upiPaymentsEnabled === false}
                          title={
                            adminSettings?.upiPaymentsEnabled === false
                              ? 'UPI QR is paused in Admin Control Panel'
                              : 'Collect payment via UPI QR (Shortcut: F8)'
                          }
                          className={`py-2 px-2.5 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                            adminSettings?.upiPaymentsEnabled === false
                              ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                          }`}
                        >
                          <QrCode className="w-3.5 h-3.5 text-emerald-200" />
                          <span>UPI QR [F8]</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => triggerPayment('CASH')}
                          disabled={adminSettings?.cashPaymentsEnabled === false}
                          title={
                            adminSettings?.cashPaymentsEnabled === false
                              ? 'Cash payment is paused in Admin Control Panel'
                              : 'Collect payment in Cash (Shortcut: F9)'
                          }
                          className={`py-2 px-2.5 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                            adminSettings?.cashPaymentsEnabled === false
                              ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                              : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                          }`}
                        >
                          <Banknote className="w-3.5 h-3.5 text-amber-400" />
                          <span>Cash [F9]</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => triggerPayment('SPLIT')}
                        disabled={
                          adminSettings?.cashPaymentsEnabled === false ||
                          adminSettings?.upiPaymentsEnabled === false
                        }
                        title={
                          adminSettings?.cashPaymentsEnabled === false ||
                          adminSettings?.upiPaymentsEnabled === false
                            ? 'Requires both Cash and UPI to be enabled in Admin Control Panel'
                            : 'Split bill between Cash and UPI'
                        }
                        className="w-full py-1.5 px-2 rounded-lg font-bold text-[10.5px] flex items-center justify-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <Split className="w-3 h-3 text-indigo-600" />
                        <span>Split (Cash+UPI)</span>
                      </button>
                    </div>
                  )}

                  {society?.counterId && (
                    <div className="pt-1 text-right border-t border-slate-100">
                      <span className="text-[9.5px] text-slate-400 font-mono-code">
                        {society.counterId}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer info */}
        <div className="px-6 py-2.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Connected: USB Barcode Scanner &amp; Quick Tap Reader</span>
          <span>Shortcuts: F8 = UPI QR · F9 = Cash · Esc = Close</span>
        </div>
      </div>
    </div>
  );
};
