import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  PackagePlus,
  Search,
  Package,
  Receipt,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Plus,
  Building2,
  Percent,
  Wallet,
  Calendar,
  Banknote,
} from 'lucide-react';
import {
  AccountLedgerVoucher,
  PartyAccount,
  Product,
  PurchaseCommissionMode,
  PurchaseCommissionType,
  PurchasePaymentStatus,
  PurchaseTransaction,
  ReturnNote,
} from '../types';
import { computeSupplierLedger } from '../utils/supplierLedger';
import { getIstDateStr } from '../utils/dateUtils';
import { SupplierFormModal, SupplierSaveResult } from './SupplierFormModal';
import { CashDrawerBalanceBanner, useCashDrawerGuard } from './CashDrawerGuardContext';

export interface FillExistingOptions {
  purchaseDate?: string;
  purchasePrice?: number;
  weightedAverageCost?: number;
  gstPercent?: number;
  baseAmountOverride?: number;
  isManualGst?: boolean;
  manualGstAmount?: number;
  gstAdjustmentReason?: string;
  batchNo?: string;
  expiryDate?: string;
  hsnCode?: string;
  supplierId?: string;
  supplierName?: string;
  supplierInvoiceNo?: string;
  paymentStatus?: PurchasePaymentStatus;
  supplierNote?: string;
  unit?: Product['unit'];
  minStockLevel?: number;
  sellingPrice?: number;
  sellingPriceWD?: number;
  sellingPriceWithGst?: number;
  commissionType?: PurchaseCommissionType;
  commissionPercent?: number;
  commissionAmount?: number;
  commissionMode?: PurchaseCommissionMode;
  commissionNote?: string;
  netPayableAmount?: number;
}

interface FillExistingProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  categories: string[];
  suppliers?: PartyAccount[];
  purchaseTransactions?: PurchaseTransaction[];
  accountVouchers?: AccountLedgerVoucher[];
  returnNotes?: ReturnNote[];
  onSaveSupplier?: (supplier: PartyAccount) => Promise<SupplierSaveResult>;
  initialProduct?: Product | null;
  onFillExistingProduct: (
    product: Product,
    addedQuantity: number,
    options?: FillExistingOptions
  ) => void;
}

export const FillExistingProductModal: React.FC<FillExistingProductModalProps> = ({
  isOpen,
  onClose,
  products,
  categories,
  suppliers = [],
  purchaseTransactions = [],
  accountVouchers = [],
  returnNotes = [],
  onSaveSupplier,
  initialProduct,
  onFillExistingProduct,
}) => {
  const { confirmCashPayment } = useCashDrawerGuard();
  const todayIst = getIstDateStr();
  const [selectedCategory, setSelectedCategory] = useState<string>('All Items');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [purchaseDate, setPurchaseDate] = useState<string>(todayIst);
  const [addedQuantity, setAddedQuantity] = useState<string>('');
  const [purchasePrice, setPurchasePrice] = useState<string>('');
  const [sellingPriceWD, setSellingPriceWD] = useState<string>('');
  const [gstPercent, setGstPercent] = useState<string>('5');
  const [manualGstInput, setManualGstInput] = useState<string>('');
  const [gstAdjustmentReason, setGstAdjustmentReason] = useState<string>('');
  const [batchNo, setBatchNo] = useState<string>('');
  const [expiryDate, setExpiryDate] = useState<string>('');
  const [expiryNA, setExpiryNA] = useState<boolean>(false);
  const [hsnCode, setHsnCode] = useState<string>('3105');
  const [supplierId, setSupplierId] = useState<string>('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>('BANK_UPI');
  const [useWeightedAverage, setUseWeightedAverage] = useState<boolean>(true);
  const [supplierNote, setSupplierNote] = useState<string>('');
  const [commissionType, setCommissionType] = useState<PurchaseCommissionType>('NONE');
  const [commissionInput, setCommissionInput] = useState<string>('');
  const [commissionMode, setCommissionMode] = useState<PurchaseCommissionMode>('DEDUCT_BILL');
  const [commissionNote, setCommissionNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCreditConfirm, setShowCreditConfirm] = useState<boolean>(false);
  const [isQuickAddSupplierOpen, setIsQuickAddSupplierOpen] = useState<boolean>(false);

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive !== false),
    [suppliers]
  );

  const selectedSupplierObj = useMemo(
    () => (supplierId && supplierId !== '__NA__' ? suppliers.find((s) => s.id === supplierId) || null : null),
    [suppliers, supplierId]
  );

  const selectedSupplierLedger = useMemo(() => {
    if (!selectedSupplierObj) return null;
    return computeSupplierLedger(
      selectedSupplierObj,
      purchaseTransactions,
      accountVouchers,
      returnNotes
    );
  }, [selectedSupplierObj, purchaseTransactions, accountVouchers, returnNotes]);

  const supplierAdvanceAmt = selectedSupplierLedger?.availableAdvance ?? 0;
  const supplierCreditorAmt = selectedSupplierLedger?.outstandingBalance ?? 0;

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === 'All Items' || p.category === selectedCategory;
      const matchesSearch =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        String(p.id) === q;
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const initializedSessionKeyRef = React.useRef<string | null>(null);

  // Populate fields only when modal opens or initialProduct changes (never wipe during background sync)
  useEffect(() => {
    if (!isOpen) {
      initializedSessionKeyRef.current = null;
      return;
    }
    const sessionKey = initialProduct ? `prod:${initialProduct.id}` : 'default';
    if (initializedSessionKeyRef.current === sessionKey) return;
    initializedSessionKeyRef.current = sessionKey;

    setErrorMsg(null);
    setPurchaseDate(getIstDateStr());
    setAddedQuantity('');
    setManualGstInput('');
    setGstAdjustmentReason('');
    setSupplierNote('');
    setSupplierId('');
    setSupplierInvoiceNo('');
    setPaymentStatus('BANK_UPI');
    setUseWeightedAverage(true);
    setCommissionType('NONE');
    setCommissionInput('');
    setCommissionMode('DEDUCT_BILL');
    setCommissionNote('');
    setExpiryNA(false);
    setShowCreditConfirm(false);

    if (initialProduct) {
      setSelectedCategory('All Items');
      setSearchQuery('');
      setSelectedProductId(initialProduct.id);
      setPurchasePrice(String(initialProduct.costPrice ?? 0));
      setSellingPriceWD(
        String(
          initialProduct.sellingPriceWD !== undefined
            ? initialProduct.sellingPriceWD
            : initialProduct.sellingPrice ?? 0
        )
      );
      setGstPercent(String(initialProduct.gstPercent ?? 5));
      setBatchNo(initialProduct.batchNo || '');
      setExpiryDate('');
      setHsnCode(
        initialProduct.hsnCode ||
          ((initialProduct.category || '').toLowerCase().includes('pesti') ? '3808' : '3105')
      );
    } else {
      setSelectedCategory('All Items');
      setSearchQuery('');
      const first = products[0] || null;
      if (first) {
        setSelectedProductId(first.id);
        setPurchasePrice(String(first.costPrice ?? 0));
        setSellingPriceWD(
          String(
            first.sellingPriceWD !== undefined
              ? first.sellingPriceWD
              : first.sellingPrice ?? 0
          )
        );
        setGstPercent(String(first.gstPercent ?? 5));
        setBatchNo(first.batchNo || '');
        setExpiryDate('');
        setHsnCode(
          first.hsnCode || ((first.category || '').toLowerCase().includes('pesti') ? '3808' : '3105')
        );
      } else {
        setSelectedProductId('');
        setPurchasePrice('');
        setSellingPriceWD('');
        setGstPercent('5');
        setBatchNo('');
        setExpiryDate('');
        setHsnCode('3105');
      }
    }
  }, [isOpen, initialProduct, products]);

  // Update pricing/batch defaults when user switches selected product
  const handleSelectProduct = (prodId: number) => {
    const prod = products.find((p) => p.id === prodId);
    setSelectedProductId(prodId);
    setErrorMsg(null);
    setExpiryNA(false);
    setManualGstInput('');
    setGstAdjustmentReason('');
    if (prod) {
      setPurchasePrice(String(prod.costPrice ?? 0));
      setSellingPriceWD(
        String(
          prod.sellingPriceWD !== undefined
            ? prod.sellingPriceWD
            : prod.sellingPrice ?? 0
        )
      );
      setGstPercent(String(prod.gstPercent ?? 5));
      setBatchNo(prod.batchNo || '');
      setExpiryDate('');
      setHsnCode(
        prod.hsnCode || ((prod.category || '').toLowerCase().includes('pesti') ? '3808' : '3105')
      );
    }
  };

  if (!isOpen) return null;

  const qtyNum = Number(addedQuantity || 0);
  const priceNum = Number(purchasePrice || 0);
  const sellingPriceWDNum = Number(sellingPriceWD || 0);
  const gstNum = Number(gstPercent || 0);
  const isPurchasePriceHigher = Boolean(
    purchasePrice.trim() !== '' && sellingPriceWD.trim() !== '' && priceNum > sellingPriceWDNum
  );
  const halfGstPercent = gstNum > 0 ? gstNum / 2 : 0;
  const halfGstDisplay = Number(halfGstPercent.toFixed(2));
  const gstAmountOnSelling = (sellingPriceWDNum * gstNum) / 100;
  const calculatedSellingPriceWT = Number((sellingPriceWDNum + gstAmountOnSelling).toFixed(2));
  const sellingCgstAmt = (sellingPriceWDNum * halfGstPercent) / 100;
  const sellingSgstAmt = (sellingPriceWDNum * halfGstPercent) / 100;
  const purchaseUnitCgst = (priceNum * halfGstPercent) / 100;
  const purchaseUnitSgst = (priceNum * halfGstPercent) / 100;
  const prevStock = selectedProduct ? Math.max(0, Number(selectedProduct.stock || 0)) : 0;
  const prevCost = selectedProduct ? Math.max(0, Number(selectedProduct.costPrice || 0)) : 0;
  const newStock = Number((prevStock + (qtyNum > 0 ? qtyNum : 0)).toFixed(3));
  const weightedAvgCost =
    newStock > 0 && qtyNum > 0
      ? Number(((prevStock * prevCost + qtyNum * priceNum) / newStock).toFixed(2))
      : priceNum;
  const unitPurchaseWithGst = Number((priceNum * (1 + gstNum / 100)).toFixed(2));
  const basePurchaseAmount = qtyNum > 0 ? Number((qtyNum * priceNum).toFixed(2)) : 0;
  const autoGstAmount = qtyNum > 0 ? Number(((basePurchaseAmount * gstNum) / 100).toFixed(2)) : 0;
  const hasManualGstEntered = manualGstInput.trim() !== '';
  const parsedManualGst = hasManualGstEntered ? Number(manualGstInput) : NaN;
  const isManualGstValid =
    !hasManualGstEntered || (Number.isFinite(parsedManualGst) && parsedManualGst >= 0);
  const effectiveManualGstPaid =
    hasManualGstEntered && Number.isFinite(parsedManualGst) && parsedManualGst >= 0
      ? Number(parsedManualGst.toFixed(2))
      : undefined;
  const totalGstAmount =
    effectiveManualGstPaid !== undefined ? effectiveManualGstPaid : autoGstAmount;
  const totalPurchaseAmount = Number((basePurchaseAmount + totalGstAmount).toFixed(2));
  const cgstAmt = Number((totalGstAmount / 2).toFixed(2));
  const sgstAmt = Number((totalGstAmount - cgstAmt).toFixed(2));
  const gstVariance = Number((totalGstAmount - autoGstAmount).toFixed(2));

  const rawCommInput = Math.max(0, Number(commissionInput || 0) || 0);
  const rawCommissionAmount =
    commissionType === 'PERCENT'
      ? Number(((basePurchaseAmount * Math.min(100, rawCommInput)) / 100).toFixed(2))
      : commissionType === 'FIXED'
      ? Number(rawCommInput.toFixed(2))
      : 0;
  const commissionAmount =
    commissionMode === 'DEDUCT_BILL'
      ? Number(Math.min(totalPurchaseAmount, rawCommissionAmount).toFixed(2))
      : rawCommissionAmount;
  const commissionPercent =
    commissionType === 'PERCENT'
      ? Number(Math.min(100, rawCommInput).toFixed(2))
      : basePurchaseAmount > 0 && commissionAmount > 0
      ? Number(((commissionAmount / basePurchaseAmount) * 100).toFixed(2))
      : 0;
  const netPayableAmount =
    commissionAmount > 0 && commissionMode === 'DEDUCT_BILL'
      ? Number(Math.max(0, totalPurchaseAmount - commissionAmount).toFixed(2))
      : totalPurchaseAmount;

  const isBackdated = Boolean(purchaseDate && purchaseDate < todayIst);

  // Mandatory validation: every field must be filled (or explicitly marked NA where applicable)
  const missingRequiredFields: string[] = [];
  if (!selectedProduct) missingRequiredFields.push('Product');
  if (!purchaseDate.trim()) missingRequiredFields.push('Purchase Date');
  if (addedQuantity.trim() === '' || !Number.isFinite(qtyNum) || qtyNum <= 0) {
    missingRequiredFields.push('Quantity to Fill');
  }
  if (purchasePrice.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
    missingRequiredFields.push('Purchase Price');
  }
  if (sellingPriceWD.trim() === '' || !Number.isFinite(sellingPriceWDNum) || sellingPriceWDNum <= 0) {
    missingRequiredFields.push('Selling Price');
  }
  if (gstPercent.trim() === '' || !Number.isFinite(gstNum) || gstNum < 0) {
    missingRequiredFields.push('GST %');
  }
  if (!isManualGstValid) {
    missingRequiredFields.push('Total GST Paid (must be ≥ 0)');
  }
  if (!hsnCode.trim()) missingRequiredFields.push('HSN / SAC Code');
  if (!batchNo.trim()) missingRequiredFields.push('Batch Number');
  if (!expiryNA && !expiryDate.trim()) missingRequiredFields.push('Expiry Date');
  if (paymentStatus === 'ADVANCE') {
    if (!supplierId || supplierId === '__NA__') {
      missingRequiredFields.push('Supplier (for Advance)');
    }
  } else if (!supplierId) {
    missingRequiredFields.push('Supplier / Company');
  }
  if (!paymentStatus) missingRequiredFields.push('Settlement Mode');
  if (!supplierInvoiceNo.trim()) missingRequiredFields.push('Bill / Chalan No.');
  if (!supplierNote.trim()) missingRequiredFields.push('Remarks');
  if (commissionType !== 'NONE') {
    if (
      commissionInput.trim() === '' ||
      !Number.isFinite(Number(commissionInput)) ||
      Number(commissionInput) <= 0
    ) {
      missingRequiredFields.push('Commission Value');
    }
    if (!commissionNote.trim()) missingRequiredFields.push('Commission Note');
  }

  const isFormComplete = missingRequiredFields.length === 0;

  const handleQuickQty = (val: number) => {
    const current = Number(addedQuantity || 0);
    setAddedQuantity(String(Number((current + val).toFixed(3))));
    setErrorMsg(null);
  };

  const executeFinalFill = () => {
    if (!selectedProduct || !isFormComplete) return;
    const resolvedSupplierId = supplierId && supplierId !== '__NA__' ? supplierId : undefined;
    const selectedSup = resolvedSupplierId ? suppliers.find((s) => s.id === resolvedSupplierId) : undefined;
    const resolvedExpiryDate = expiryNA ? '' : expiryDate.trim();
    const combinedNote = [
      selectedSup ? selectedSup.name : '',
      supplierInvoiceNo.trim() ? `Inv #${supplierInvoiceNo.trim()}` : '',
      supplierNote.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    const effectiveIsManualGst = effectiveManualGstPaid !== undefined;

    onFillExistingProduct(selectedProduct, qtyNum, {
      purchaseDate: purchaseDate.trim() || todayIst,
      purchasePrice: priceNum,
      weightedAverageCost: useWeightedAverage ? weightedAvgCost : priceNum,
      gstPercent: Number.isFinite(gstNum) && gstNum >= 0 ? gstNum : selectedProduct.gstPercent ?? 5,
      sellingPriceWD: sellingPriceWDNum,
      sellingPriceWithGst: calculatedSellingPriceWT,
      sellingPrice: calculatedSellingPriceWT > 0 ? calculatedSellingPriceWT : sellingPriceWDNum,
      isManualGst: effectiveIsManualGst,
      manualGstAmount: effectiveManualGstPaid,
      gstAdjustmentReason: effectiveIsManualGst
        ? gstAdjustmentReason.trim() || 'Supplier invoice GST match'
        : undefined,
      batchNo: batchNo.trim() || selectedProduct.batchNo,
      expiryDate: resolvedExpiryDate,
      hsnCode: hsnCode.trim() || selectedProduct.hsnCode || '3105',
      supplierId: resolvedSupplierId,
      supplierName: selectedSup?.name || undefined,
      supplierInvoiceNo: supplierInvoiceNo.trim() || undefined,
      paymentStatus,
      supplierNote: combinedNote || undefined,
      commissionType: commissionAmount > 0 ? commissionType : 'NONE',
      commissionPercent: commissionAmount > 0 ? commissionPercent : 0,
      commissionAmount: commissionAmount > 0 ? commissionAmount : 0,
      commissionMode: commissionAmount > 0 ? commissionMode : 'DEDUCT_BILL',
      commissionNote: commissionAmount > 0 ? commissionNote.trim() || undefined : undefined,
      netPayableAmount,
    });
    setShowCreditConfirm(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormComplete) {
      setErrorMsg(`Please fill all mandatory fields (or enter NA): ${missingRequiredFields.join(', ')}.`);
      return;
    }

    if (paymentStatus === 'CREDIT') {
      setShowCreditConfirm(true);
      return;
    }

    if (paymentStatus === 'CASH' && netPayableAmount > 0) {
      const selectedSup =
        supplierId && supplierId !== '__NA__'
          ? suppliers.find((s) => s.id === supplierId)
          : undefined;
      const ok = await confirmCashPayment({
        amount: netPayableAmount,
        date: purchaseDate.trim() || todayIst,
        purpose: `Cash stock purchase of ${selectedProduct?.name || 'product'}`,
        payee: selectedSup?.name || 'Supplier Cash Purchase',
      });
      if (!ok) return;
    }

    executeFinalFill();
  };

  const allCategories = Array.from(
    new Set([...categories, ...products.map((p) => p.category)])
  ).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3 overflow-y-auto animate-fadeIn">
      <div className="bg-white rounded-xl max-w-6xl w-[96vw] shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Compact Header */}
        <div className="px-4 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2">
              <h3 className="font-bold text-sm leading-tight">Fill / Add Existing Product Stock</h3>
              <p className="text-[10.5px] text-slate-400 truncate">
                Increment stock on an existing catalog item &amp; save as a separate purchase transaction
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-[11px] font-bold border border-slate-700 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Compact Body */}
        <form onSubmit={handleSubmit} className="p-3 space-y-2.5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="px-2.5 py-1.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-[11px] font-bold flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Top Compact Bar: Product Selector + Purchase Date + Selected Product Strip */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
              {/* Search */}
              <div className="md:col-span-3">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10.5px] font-bold text-slate-700">
                    1. Select Existing Product *
                  </label>
                  <span className="text-[9.5px] font-mono-code font-semibold text-slate-500">
                    {filteredProducts.length} items
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name or barcode..."
                    className="w-full pl-7 pr-2 py-1 text-[11px] bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Category */}
              <div className="md:col-span-2">
                <label className="text-[10.5px] font-bold text-slate-700 block mb-0.5">
                  Category Filter
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-slate-700"
                >
                  <option value="All Items">All ({products.length})</option>
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Product Dropdown */}
              <div className="md:col-span-4">
                <label className="text-[10.5px] font-bold text-slate-700 block mb-0.5">
                  Product *
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleSelectProduct(Number(e.target.value))}
                  className="w-full px-2 py-1 text-[11px] font-bold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-slate-900"
                  required
                >
                  {filteredProducts.length === 0 ? (
                    <option value="">No existing products match your search</option>
                  ) : (
                    filteredProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · [{p.category}] · #{p.barcode} · Stock: {p.stock} {p.unit}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Purchase Date */}
              <div className="md:col-span-3">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <label className="text-[10.5px] font-bold text-slate-700 flex items-center gap-1">
                    <Calendar
                      className={`w-3 h-3 shrink-0 ${
                        isBackdated ? 'text-amber-600' : 'text-teal-600'
                      }`}
                    />
                    <span>Purchase Date *</span>
                  </label>
                  <div className="flex items-center gap-1">
                    {isBackdated ? (
                      <>
                        <span className="px-1.5 py-[1px] rounded bg-amber-200 text-amber-950 text-[9px] font-extrabold uppercase">
                          Backdated
                        </span>
                        <button
                          type="button"
                          onClick={() => setPurchaseDate(todayIst)}
                          className="text-[9px] font-bold text-teal-700 hover:underline cursor-pointer"
                          title="Reset to today's date"
                        >
                          Today
                        </button>
                      </>
                    ) : (
                      <span className="px-1.5 py-[1px] rounded bg-teal-100 text-teal-800 text-[9px] font-bold">
                        Today
                      </span>
                    )}
                  </div>
                </div>
                <input
                  type="date"
                  value={purchaseDate}
                  max={todayIst}
                  onChange={(e) => {
                    setPurchaseDate(e.target.value);
                    setErrorMsg(null);
                  }}
                  className={`w-full px-2 py-1 text-[11px] border rounded-md font-mono-code font-bold focus:outline-none focus:ring-2 ${
                    !purchaseDate.trim()
                      ? 'border-rose-400 bg-rose-50/40 focus:ring-rose-500 text-slate-900'
                      : isBackdated
                      ? 'border-amber-400 bg-amber-50/60 focus:ring-amber-500 text-amber-950'
                      : 'border-slate-300 bg-white focus:ring-teal-500 text-slate-900'
                  }`}
                  required
                />
              </div>
            </div>

            {/* Slim Live Selected Product Status Strip */}
            {selectedProduct && (
              <div className="px-2.5 py-1.5 rounded-md bg-teal-50/70 border border-teal-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="font-extrabold text-xs text-slate-900 truncate">
                    {selectedProduct.name}
                  </span>
                  <span className="text-[10px] font-mono-code text-slate-600 hidden sm:inline">
                    #{selectedProduct.barcode} · {selectedProduct.category} · Selling: ₹
                    {(selectedProduct.sellingPriceWithGst || selectedProduct.sellingPrice).toFixed(2)}/
                    {selectedProduct.unit}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white px-2 py-0.5 rounded border border-teal-200 shrink-0">
                  <span className="text-[9.5px] font-bold uppercase text-slate-500">
                    Current Stock:
                  </span>
                  <span className="text-xs font-black font-mono-code text-teal-800">
                    {selectedProduct.stock} {selectedProduct.unit}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Balanced 2-Column Main Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
            {/* LEFT COLUMN (7 cols): Quantity, Pricing & GST, Manual GST, HSN/Batch/Expiry */}
            <div className="lg:col-span-7 space-y-2.5">
              {/* Quantity to Fill / Add */}
              <div className="px-2.5 py-2 rounded-lg bg-teal-50/40 border border-teal-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <label className="text-[11px] font-bold text-slate-800 whitespace-nowrap">
                    Qty to Fill ({selectedProduct?.unit || 'Unit'}) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    placeholder="e.g. 25"
                    value={addedQuantity}
                    onChange={(e) => {
                      setAddedQuantity(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-28 sm:w-32 px-2.5 py-1 text-xs border-2 border-teal-400 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono-code font-black text-slate-900"
                    required
                    autoFocus
                  />
                </div>
                <div className="flex items-center flex-wrap gap-1.5">
                  <div className="flex items-center gap-1">
                    {[5, 10, 25, 50].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleQuickQty(q)}
                        className="px-2 py-0.5 text-[10px] font-bold font-mono-code bg-white hover:bg-teal-100 text-slate-700 hover:text-teal-800 rounded border border-teal-200 transition-colors cursor-pointer"
                      >
                        +{q}
                      </button>
                    ))}
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-teal-200 text-[10.5px] font-mono-code font-bold text-teal-800 whitespace-nowrap">
                    {prevStock} → {newStock} {selectedProduct?.unit || 'Unit'}
                  </span>
                </div>
              </div>

              {/* Pricing & GST Configuration */}
              <div className="bg-slate-50/80 p-2.5 rounded-lg border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[10.5px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Pricing &amp; GST Configuration</span>
                  </span>
                  {isPurchasePriceHigher && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white flex items-center gap-1 shadow-xs animate-pulse">
                      ⚠️ Purchase Price Exceeds Selling Price!
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {/* 1. Purchase Price-WD GST */}
                  <div>
                    <label
                      className="text-[10px] font-bold text-slate-700 block mb-0.5 truncate"
                      title={`Purchase Price-WD GST / ${selectedProduct?.unit || 'Unit'} (₹)`}
                    >
                      Purchase-WD GST (₹) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={purchasePrice}
                      onChange={(e) => {
                        setPurchasePrice(e.target.value);
                        setErrorMsg(null);
                      }}
                      className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none font-mono-code transition-colors ${
                        isPurchasePriceHigher
                          ? 'bg-red-600 text-white font-bold border-red-700 placeholder:text-red-200 ring-1 ring-red-400'
                          : 'bg-white border-slate-300 text-slate-800 focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400'
                      }`}
                      required
                    />
                    <span
                      className={`text-[9px] font-mono-code block mt-0.5 truncate ${
                        isPurchasePriceHigher ? 'text-red-600 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {isPurchasePriceHigher
                        ? '⚠️ Exceeds Selling'
                        : priceNum > 0
                        ? `WT: ₹${unitPurchaseWithGst.toFixed(2)}`
                        : 'Without GST'}
                    </span>
                  </div>

                  {/* 2. Selling Price-WD GST */}
                  <div>
                    <label
                      className="text-[10px] font-bold text-slate-700 block mb-0.5 truncate"
                      title="Selling Price-WD GST (₹)"
                    >
                      Selling-WD GST (₹) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={sellingPriceWD}
                      onChange={(e) => {
                        setSellingPriceWD(e.target.value);
                        setErrorMsg(null);
                      }}
                      className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none font-mono-code font-bold transition-colors ${
                        isPurchasePriceHigher
                          ? 'bg-red-50 text-red-900 border-red-400 focus:ring-1 focus:ring-red-400'
                          : sellingPriceWD.trim() === '' || sellingPriceWDNum <= 0
                          ? 'bg-amber-50/40 border-amber-400 text-emerald-800 focus:ring-2 focus:ring-emerald-500'
                          : 'bg-white border-slate-300 text-emerald-800 focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400'
                      }`}
                      required
                    />
                    <span className="text-[9px] text-slate-400 block mt-0.5 truncate">Without GST</span>
                  </div>

                  {/* 3. GST Charge (%) */}
                  <div>
                    <label
                      className="text-[10px] font-bold text-slate-700 block mb-0.5 truncate"
                      title="GST Charge (%)"
                    >
                      GST Charge (%) *
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        placeholder="0"
                        value={gstPercent}
                        onChange={(e) => {
                          setGstPercent(e.target.value);
                          setErrorMsg(null);
                        }}
                        className="w-full px-2 py-1 pr-5 text-[11px] border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono-code font-bold bg-white text-slate-800 placeholder:text-slate-400"
                        required
                      />
                      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-slate-400 pointer-events-none">
                        %
                      </span>
                    </div>
                    <span className="text-[9px] text-slate-400 block mt-0.5 truncate">Tax rate</span>
                  </div>

                  {/* 4. Selling Price-WT GST (Calculated) */}
                  <div>
                    <label
                      className="text-[10px] font-bold text-slate-700 block mb-0.5 truncate"
                      title="Selling Price-WT GST (₹)"
                    >
                      Selling-WT GST (₹)
                    </label>
                    <div className="w-full px-2 py-1 text-[11px] border border-emerald-300 bg-emerald-50 rounded-md font-mono-code font-black text-emerald-900 flex items-center justify-between">
                      <span className="truncate">₹{calculatedSellingPriceWT.toFixed(2)}</span>
                      <span className="text-[8px] font-bold uppercase bg-emerald-200 text-emerald-800 px-1 py-[1px] rounded shrink-0 ml-1">
                        WT
                      </span>
                    </div>
                    <span
                      className="text-[9px] text-slate-500 font-mono-code block mt-0.5 truncate"
                      title={`Base ₹${sellingPriceWDNum.toFixed(2)} + GST ₹${gstAmountOnSelling.toFixed(2)}`}
                    >
                      With GST
                    </span>
                  </div>
                </div>

                {/* Compact Purchase & Selling Unit Breakdown Strips */}
                <div className="space-y-1">
                  {purchasePrice.trim() !== '' && priceNum > 0 && (
                    <div className="text-center py-1 px-2 rounded-md bg-slate-100/90 border border-slate-300/80">
                      <p className="text-[10.5px] font-semibold text-slate-800 font-mono-code inline-flex flex-wrap items-center justify-center gap-x-2">
                        <span>
                          <strong className="text-slate-600">Buy Base:</strong> ₹{priceNum.toFixed(2)}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-amber-700">CGST:</strong> {halfGstDisplay}%
                          {gstNum > 0 ? ` (₹${purchaseUnitCgst.toFixed(2)})` : ''}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-amber-700">SGST:</strong> {halfGstDisplay}%
                          {gstNum > 0 ? ` (₹${purchaseUnitSgst.toFixed(2)})` : ''}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-slate-700">WT:</strong>{' '}
                          <span className="font-extrabold">₹{unitPurchaseWithGst.toFixed(2)}</span>
                        </span>
                      </p>
                    </div>
                  )}

                  <div className="text-center py-1 px-2 rounded-md bg-emerald-50/90 border border-emerald-200/90">
                    <p className="text-[10.5px] font-semibold text-slate-800 font-mono-code inline-flex flex-wrap items-center justify-center gap-x-2">
                      <span>
                        <strong className="text-slate-600">Selling Base:</strong> ₹
                        {sellingPriceWDNum.toFixed(2)}
                      </span>
                      <span>·</span>
                      <span>
                        <strong className="text-emerald-700">CGST:</strong> {halfGstDisplay}%
                        {gstNum > 0 ? ` (₹${sellingCgstAmt.toFixed(2)})` : ''}
                      </span>
                      <span>·</span>
                      <span>
                        <strong className="text-emerald-700">SGST:</strong> {halfGstDisplay}%
                        {gstNum > 0 ? ` (₹${sellingSgstAmt.toFixed(2)})` : ''}
                      </span>
                    </p>
                  </div>
                </div>

                {isPurchasePriceHigher && (
                  <div className="bg-red-50 border border-red-200 text-red-800 px-2.5 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1.5">
                    <span>⚠️</span>
                    <span>
                      Purchase Price-WD GST (₹{priceNum.toFixed(2)}) exceeds Selling Price-WD GST (₹
                      {sellingPriceWDNum.toFixed(2)}).
                    </span>
                  </div>
                )}
              </div>

              {/* Manual Total GST Paid Input */}
              <div className="p-2.5 rounded-lg border bg-amber-50/90 border-amber-300 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[10.5px] font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Total GST Paid (Manual Entry — As Per Supplier Invoice)</span>
                  </span>
                  {qtyNum > 0 && priceNum > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualGstInput(autoGstAmount.toFixed(2));
                        setErrorMsg(null);
                      }}
                      className="text-[10px] font-mono-code font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                    >
                      Ref @ {gstNum}%: ₹{autoGstAmount.toFixed(2)}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-amber-950 block mb-0.5">
                      Manual Total GST Paid Amount (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={manualGstInput}
                      onChange={(e) => {
                        setManualGstInput(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder={
                        qtyNum > 0 && priceNum > 0
                          ? `e.g. ${autoGstAmount.toFixed(2)} (optional)`
                          : 'Leave blank for auto GST'
                      }
                      className={`w-full px-2.5 py-1 text-[11px] rounded-md bg-white border font-mono-code font-extrabold text-amber-950 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                        !isManualGstValid ? 'border-rose-500 bg-rose-50/40' : 'border-amber-400'
                      }`}
                    />
                    <span className="text-[9.5px] font-mono-code text-amber-900 block mt-0.5 truncate">
                      {effectiveManualGstPaid !== undefined
                        ? `ITC → C: ₹${cgstAmt.toFixed(2)} · S: ₹${sgstAmt.toFixed(2)}${
                            qtyNum > 0 && priceNum > 0 && Math.abs(gstVariance) >= 0.005
                              ? ` (${gstVariance > 0 ? '+' : ''}₹${gstVariance.toFixed(2)})`
                              : ''
                          }`
                        : 'Optional: leave blank for auto GST, or enter invoice GST.'}
                    </span>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-amber-950 block mb-0.5">
                      GST Note / Reason (Optional)
                    </label>
                    <input
                      type="text"
                      value={gstAdjustmentReason}
                      onChange={(e) => setGstAdjustmentReason(e.target.value)}
                      placeholder="e.g. Supplier bill rounding match"
                      className="w-full px-2.5 py-1 text-[11px] rounded-md bg-white border border-amber-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <span className="text-[9.5px] text-amber-800/80 block mt-0.5 truncate">
                      Syncs across Purchase Log, GST ITC, Supplier &amp; Balance Sheet.
                    </span>
                  </div>
                </div>
              </div>

              {/* HSN, Batch, Expiry */}
              <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="text-[10px] font-bold text-slate-700">HSN / SAC Code *</label>
                    <button
                      type="button"
                      onClick={() => setHsnCode('NA')}
                      className="text-[9px] font-bold px-1.5 py-[1px] rounded border border-slate-300 bg-white hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      NA
                    </button>
                  </div>
                  <input
                    type="text"
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    placeholder="3105 / NA"
                    className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono-code font-bold ${
                      !hsnCode.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300 bg-white'
                    }`}
                    required
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="text-[10px] font-bold text-slate-700">Batch Number *</label>
                    <button
                      type="button"
                      onClick={() => setBatchNo('NA')}
                      className="text-[9px] font-bold px-1.5 py-[1px] rounded border border-slate-300 bg-white hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      NA
                    </button>
                  </div>
                  <input
                    type="text"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    placeholder="B-2026 / NA"
                    className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono-code ${
                      !batchNo.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300 bg-white'
                    }`}
                    required
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="text-[10px] font-bold text-slate-700">Expiry Date *</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (expiryNA) {
                          setExpiryNA(false);
                        } else {
                          setExpiryNA(true);
                          setExpiryDate('');
                        }
                      }}
                      className={`text-[9px] font-bold px-1.5 py-[1px] rounded border transition-colors cursor-pointer ${
                        expiryNA
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'border-slate-300 bg-white hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {expiryNA ? 'NA ✓' : 'NA'}
                    </button>
                  </div>
                  {expiryNA ? (
                    <div className="w-full px-2 py-1 text-[11px] border border-teal-300 bg-teal-50/70 rounded-md font-mono-code font-bold text-teal-800 flex items-center justify-between">
                      <span>NA</span>
                      <button
                        type="button"
                        onClick={() => setExpiryNA(false)}
                        className="text-[9.5px] font-sans font-bold text-teal-700 hover:text-teal-950 underline cursor-pointer"
                      >
                        Set Date
                      </button>
                    </div>
                  ) : (
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => {
                        setExpiryDate(e.target.value);
                        if (e.target.value) setExpiryNA(false);
                      }}
                      className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                        !expiryDate.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300 bg-white'
                      }`}
                      required
                    />
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (5 cols): Supplier, Settlement, Commission & Summary */}
            <div className="lg:col-span-5 space-y-2.5">
              {/* Supplier, Advance/Creditor Boxes, Payment Mode & Chalan Note */}
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                {/* Supplier Selector */}
                <div className="w-full">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <label className="text-[10.5px] font-bold text-slate-700 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>
                        Supplier / Company * {paymentStatus === 'ADVANCE' ? '(Required)' : '(or NA)'}
                      </span>
                    </label>
                    {onSaveSupplier && (
                      <button
                        type="button"
                        onClick={() => setIsQuickAddSupplierOpen(true)}
                        className="text-[9.5px] font-extrabold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-1.5 py-0.5 rounded border border-blue-200 inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        title="Register a new supplier without leaving Purchase Entry"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>New Supplier</span>
                      </button>
                    )}
                  </div>
                  <select
                    value={supplierId}
                    onChange={(e) => {
                      setSupplierId(e.target.value);
                      setErrorMsg(null);
                    }}
                    className={`w-full px-2 py-1 text-[11px] border rounded-md bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                      !supplierId || (paymentStatus === 'ADVANCE' && supplierId === '__NA__')
                        ? 'border-amber-400 bg-amber-50/30'
                        : 'border-slate-300'
                    }`}
                    required
                  >
                    <option value="">-- Select Supplier / Company --</option>
                    {paymentStatus !== 'ADVANCE' && (
                      <option value="__NA__">NA (General / Unspecified Supplier)</option>
                    )}
                    {activeSuppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.supplierCode ? `[${sup.supplierCode}] ` : ''}
                        {sup.name}
                        {sup.supplierCategory ? ` · ${sup.supplierCategory}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Compact Live Advance & Sundry Creditors Strip */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div
                    className={`px-2 py-1 rounded-md border flex items-center justify-between gap-1 ${
                      supplierAdvanceAmt > 0
                        ? 'bg-teal-50 border-teal-300 text-teal-950'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="text-[9.5px] font-bold uppercase text-teal-700 truncate">
                      Advance
                    </span>
                    <span
                      className={`text-[11px] font-black font-mono-code shrink-0 ${
                        supplierAdvanceAmt > 0 ? 'text-teal-700' : 'text-slate-400'
                      }`}
                    >
                      ₹{supplierAdvanceAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div
                    className={`px-2 py-1 rounded-md border flex items-center justify-between gap-1 ${
                      supplierCreditorAmt > 0
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="text-[9.5px] font-bold uppercase text-amber-800 truncate">
                      Creditor Due
                    </span>
                    <span
                      className={`text-[11px] font-black font-mono-code shrink-0 ${
                        supplierCreditorAmt > 0 ? 'text-amber-700' : 'text-slate-400'
                      }`}
                    >
                      ₹{supplierCreditorAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Settlement Mode & Bill / Chalan No. */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                      Settlement Mode *
                    </label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => {
                        const nextStatus = e.target.value as PurchasePaymentStatus;
                        setPaymentStatus(nextStatus);
                        if (nextStatus === 'ADVANCE' && supplierId === '__NA__') {
                          setSupplierId('');
                        }
                        setShowCreditConfirm(false);
                        setErrorMsg(null);
                      }}
                      className={`w-full px-2 py-1 text-[11px] border rounded-md font-bold focus:outline-none focus:ring-2 ${
                        paymentStatus === 'CREDIT'
                          ? 'bg-amber-100/80 border-amber-400 text-amber-950 focus:ring-amber-500'
                          : paymentStatus === 'ADVANCE'
                          ? 'bg-teal-100/70 border-teal-400 text-teal-950 focus:ring-teal-500'
                          : paymentStatus === 'BANK_UPI'
                          ? 'bg-white border-sky-400 text-sky-950 focus:ring-sky-500'
                          : 'bg-white border-emerald-400 text-emerald-950 focus:ring-emerald-500'
                      }`}
                    >
                      <option value="BANK_UPI">Bank / NEFT / UPI</option>
                      <option value="CASH">Cash Drawer</option>
                      <option value="ADVANCE">From Advance</option>
                      <option value="CREDIT">On Credit (Creditor)</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label className="text-[10px] font-bold text-slate-700">
                        Bill / Chalan No. *
                      </label>
                      <button
                        type="button"
                        onClick={() => setSupplierInvoiceNo('NA')}
                        className="text-[9px] font-bold px-1.5 py-[1px] rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        NA
                      </button>
                    </div>
                    <input
                      type="text"
                      value={supplierInvoiceNo}
                      onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                      placeholder="INV-2026 / NA"
                      className={`w-full px-2 py-1 text-[11px] border rounded-md bg-white font-mono-code focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                        !supplierInvoiceNo.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300'
                      }`}
                      required
                    />
                  </div>
                </div>

                {paymentStatus === 'CASH' && (
                  <CashDrawerBalanceBanner
                    amount={netPayableAmount}
                    date={purchaseDate || todayIst}
                    compact
                  />
                )}

                {paymentStatus === 'ADVANCE' && (
                  <div className="px-2 py-1 rounded-md bg-teal-50/80 border border-teal-200 text-[10px] flex items-center gap-1.5">
                    {!selectedSupplierObj ? (
                      <span className="text-rose-700 font-bold flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>Select a Supplier above to adjust payment from Advance.</span>
                      </span>
                    ) : netPayableAmount > supplierAdvanceAmt ? (
                      <span className="text-amber-800 font-semibold flex items-center gap-1">
                        <Wallet className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>
                          Uses ₹{supplierAdvanceAmt.toFixed(2)} advance; balance{' '}
                          <strong>₹{(netPayableAmount - supplierAdvanceAmt).toFixed(2)}</strong> → Creditors.
                        </span>
                      </span>
                    ) : (
                      <span className="text-teal-800 font-semibold flex items-center gap-1">
                        <Wallet className="w-3 h-3 text-teal-600 shrink-0" />
                        <span>
                          Covered by Advance · Left:{' '}
                          <strong className="font-mono-code">
                            ₹{Math.max(0, supplierAdvanceAmt - netPayableAmount).toFixed(2)}
                          </strong>
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {/* Remarks & Weighted Avg Toggle */}
                <div className="space-y-1.5">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label className="text-[10px] font-bold text-slate-700">
                        Supplier Note / Remarks *
                      </label>
                      <button
                        type="button"
                        onClick={() => setSupplierNote('NA')}
                        className="text-[9px] font-bold px-1.5 py-[1px] rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        NA
                      </button>
                    </div>
                    <input
                      type="text"
                      value={supplierNote}
                      onChange={(e) => setSupplierNote(e.target.value)}
                      placeholder="e.g. IFFCO Truck Delivery or NA"
                      className={`w-full px-2 py-1 text-[11px] border rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                        !supplierNote.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300'
                      }`}
                      required
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={useWeightedAverage}
                      onChange={(e) => setUseWeightedAverage(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-3.5 h-3.5"
                    />
                    <span>
                      Use Weighted-Avg Cost (₹{weightedAvgCost.toFixed(2)}/{selectedProduct?.unit || 'Unit'})
                    </span>
                  </label>
                </div>
              </div>

              {/* Compact Company Commission / Rebate */}
              <div className="p-2 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-[10.5px] font-extrabold text-emerald-950 flex items-center gap-1">
                    <Percent className="w-3 h-3 text-emerald-700" />
                    <span>Commission / Rebate</span>
                  </label>
                  <div className="inline-flex items-center bg-white rounded-md border border-emerald-200 p-0.5 text-[9.5px] font-bold">
                    {(
                      [
                        { id: 'NONE', label: 'None' },
                        { id: 'PERCENT', label: '% Base' },
                        { id: 'FIXED', label: 'Fixed ₹' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCommissionType(opt.id);
                          if (opt.id === 'NONE') {
                            setCommissionInput('');
                            setCommissionNote('');
                          }
                        }}
                        className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                          commissionType === opt.id
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-emerald-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {commissionType !== 'NONE' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[9.5px] font-bold text-emerald-900 block mb-0.5">
                        {commissionType === 'PERCENT' ? 'Rate (%) *' : 'Amount (₹) *'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={commissionType === 'PERCENT' ? '100' : undefined}
                        value={commissionInput}
                        onChange={(e) => setCommissionInput(e.target.value)}
                        placeholder={commissionType === 'PERCENT' ? '2.5' : '500'}
                        className="w-full px-2 py-1 text-[11px] bg-white border border-emerald-300 rounded-md font-mono-code font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                      {commissionAmount > 0 && (
                        <span className="text-[9px] font-mono-code font-bold text-emerald-700 block mt-0.5">
                          ₹{commissionAmount.toFixed(2)} ({commissionPercent}%)
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="text-[9.5px] font-bold text-emerald-900 block mb-0.5">
                        Settlement *
                      </label>
                      <select
                        value={commissionMode}
                        onChange={(e) => setCommissionMode(e.target.value as PurchaseCommissionMode)}
                        className="w-full px-1.5 py-1 text-[10.5px] bg-white border border-emerald-300 rounded-md font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="DEDUCT_BILL">Deduct Bill</option>
                        <option value="SEPARATE_BANK">Bank / UPI</option>
                        <option value="SEPARATE_CASH">Cash</option>
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <label className="text-[9.5px] font-bold text-emerald-900">Note *</label>
                        <button
                          type="button"
                          onClick={() => setCommissionNote('NA')}
                          className="text-[8.5px] font-bold px-1 py-[1px] rounded border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 cursor-pointer"
                        >
                          NA
                        </button>
                      </div>
                      <input
                        type="text"
                        value={commissionNote}
                        onChange={(e) => setCommissionNote(e.target.value)}
                        placeholder="Scheme / NA"
                        className={`w-full px-2 py-1 text-[11px] bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                          !commissionNote.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-emerald-300'
                        }`}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Compact Live Purchase Transaction Summary */}
              {selectedProduct && (
                <div className="p-2.5 rounded-lg bg-slate-900 text-white space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] border-b border-slate-800 pb-1.5">
                    <span className="font-bold text-teal-300 flex items-center gap-1">
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Purchase Summary</span>
                      <span
                        className={`px-1.5 py-[1px] rounded font-mono-code text-[9px] ${
                          isBackdated
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {purchaseDate || todayIst}
                      </span>
                      {effectiveManualGstPaid !== undefined && (
                        <span className="px-1 py-[1px] rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[9px] font-bold">
                          Manual GST
                        </span>
                      )}
                    </span>
                    <span className="text-[9.5px] font-mono-code text-slate-400">
                      {qtyNum > 0 ? qtyNum : 0} × ₹{priceNum.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-mono-code">
                    <div>
                      <span className="text-[9.5px] text-slate-400 font-sans block">New Total Stock</span>
                      <span className="text-xs font-black text-emerald-400 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        {newStock} {selectedProduct.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9.5px] text-slate-400 font-sans block">Base Price (WD GST)</span>
                      <span className="text-xs font-bold text-white">₹{basePurchaseAmount.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[9.5px] text-slate-400 font-sans block">
                        Total GST Paid ({effectiveManualGstPaid !== undefined ? 'Manual' : `${gstNum}%`})
                      </span>
                      <span className="text-xs font-bold text-amber-300">₹{totalGstAmount.toFixed(2)}</span>
                      <span className="text-[9px] text-slate-400 block">
                        C: ₹{cgstAmt.toFixed(2)} · S: ₹{sgstAmt.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9.5px] text-slate-400 font-sans block">Total With GST</span>
                      <span className="text-sm font-black text-teal-300">₹{totalPurchaseAmount.toFixed(2)}</span>
                    </div>
                  </div>

                  {commissionAmount > 0 && (
                    <div className="pt-1.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-1 text-[10.5px] font-mono-code">
                      <span className="text-emerald-300 font-bold">
                        Comm: ₹{commissionAmount.toFixed(2)}
                      </span>
                      <span>
                        <span className="font-sans text-[9.5px] text-slate-400 mr-1">Net Payable:</span>
                        <span className="text-xs font-black text-white">
                          ₹{netPayableAmount.toFixed(2)}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Compact Footer */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="min-w-0 max-w-full sm:max-w-[60%]">
            {missingRequiredFields.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold border bg-amber-50 border-amber-300 text-amber-900">
                <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                <span className="truncate">
                  Fill required (or NA): {missingRequiredFields.slice(0, 4).join(', ')}
                  {missingRequiredFields.length > 4 ? ` +${missingRequiredFields.length - 4} more` : ''}
                </span>
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold border ${
                  paymentStatus === 'CREDIT'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : paymentStatus === 'ADVANCE'
                    ? 'bg-teal-50 border-teal-300 text-teal-900'
                    : paymentStatus === 'BANK_UPI'
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                }`}
              >
                {paymentStatus === 'CREDIT'
                  ? 'Mode: ON CREDIT (Sundry Creditors)'
                  : paymentStatus === 'ADVANCE'
                  ? 'Mode: Payment from Advance'
                  : paymentStatus === 'BANK_UPI'
                  ? 'Mode: Bank / NEFT / UPI'
                  : 'Mode: Cash Drawer'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!isFormComplete}
              title={
                !isFormComplete
                  ? `Complete required fields (or enter NA): ${missingRequiredFields.join(', ')}`
                  : undefined
              }
              className={`px-4 py-1.5 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow transition-all cursor-pointer ${
                paymentStatus === 'CREDIT'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {paymentStatus === 'CREDIT'
                  ? 'Review Credit Purchase →'
                  : 'Save Fill & Record Purchase'}
              </span>
            </button>
          </div>
        </div>


        {/* Sundry Creditor (On Credit) Final Reconfirmation Dialog */}
        {showCreditConfirm && selectedProduct && (
          <div className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border-2 border-amber-400 overflow-hidden">
              <div className="px-5 py-3.5 bg-amber-600 text-white flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <div>
                  <h4 className="font-extrabold text-sm">
                    Reconfirm Sundry Creditor (Credit) Purchase
                  </h4>
                  <p className="text-[11px] text-amber-100">
                    Please verify before recording this purchase on credit
                  </p>
                </div>
              </div>
              <div className="p-5 space-y-3.5 text-xs">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Purchase Date:</span>
                    <span className="font-mono-code font-bold text-slate-900">
                      {purchaseDate || todayIst}
                      {isBackdated ? ' (Backdated)' : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Product:</span>
                    <span className="font-bold text-slate-900 text-right">{selectedProduct.name}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Added Quantity:</span>
                    <span className="font-mono-code font-bold text-slate-900">
                      +{qtyNum} {selectedProduct.unit}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Total Bill (Incl. GST):</span>
                    <span className="font-mono-code font-bold text-slate-900">
                      ₹{totalPurchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  {commissionAmount > 0 && (
                    <>
                      <div className="flex justify-between gap-2 text-emerald-800">
                        <span className="font-semibold">
                          Company Commission ({commissionMode === 'DEDUCT_BILL' ? 'Deducted' : commissionMode === 'SEPARATE_BANK' ? 'Bank' : 'Cash'}):
                        </span>
                        <span className="font-mono-code font-bold">
                          -₹{commissionAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-amber-200 pt-1">
                        <span className="text-slate-700 font-extrabold">Net Payable (Creditor):</span>
                        <span className="font-mono-code font-black text-amber-900 text-sm">
                          ₹{netPayableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Supplier (Creditor):</span>
                    <span className="font-bold text-slate-900 text-right">
                      {suppliers.find((s) => s.id === supplierId)?.name || 'General / Unspecified Supplier'}
                    </span>
                  </div>
                  {supplierInvoiceNo.trim() && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600 font-semibold">Bill / Chalan No.:</span>
                      <span className="font-mono-code font-bold text-slate-800">{supplierInvoiceNo.trim()}</span>
                    </div>
                  )}
                </div>

                <p className="text-[11.5px] text-slate-700 leading-relaxed">
                  You selected <strong className="text-amber-800">On Credit (Sundry Creditors)</strong>.
                  This will <strong>NOT</strong> deduct from Bank/NEFT or Cash now — it will be added to{' '}
                  <strong>Sundry Creditors (Payable)</strong> on your Balance Sheet until you pay it back via{' '}
                  <strong>Accounts &amp; Balance Sheet → Pay Supplier</strong>.
                </p>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowCreditConfirm(false)}
                    className="px-3.5 py-2 rounded-lg text-slate-700 bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
                  >
                    Go Back / Change Mode
                  </button>
                  <button
                    type="button"
                    onClick={executeFinalFill}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold shadow cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm &amp; Save Credit Purchase</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quick Register New Supplier Modal from Purchase Entry */}
        {onSaveSupplier && (
          <SupplierFormModal
            isOpen={isQuickAddSupplierOpen}
            onClose={() => setIsQuickAddSupplierOpen(false)}
            existingSuppliers={suppliers}
            onSaveSupplier={onSaveSupplier}
            onSavedCallback={(saved) => {
              setSupplierId(saved.id);
            }}
          />
        )}
      </div>
    </div>
  );
};
