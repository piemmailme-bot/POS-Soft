import React, { useState } from 'react';
import {
  Package,
  AlertTriangle,
  Search,
  Plus,
  QrCode,
  Edit2,
  TrendingUp,
  Boxes,
  CheckCircle,
  Filter,
  Barcode,
  Trash2,
  X,
  AlertCircle,
  ShieldAlert,
  PackagePlus,
  Receipt,
  FileSpreadsheet,
  Lock,
  Building2,
} from 'lucide-react';
import {
  Product,
  SocietyProfile,
  AdminStoreSettings,
  PurchaseTransaction,
  PurchaseEntryType,
  PartyAccount,
  AccountLedgerVoucher,
  ReturnNote,
} from '../types';
import { CATEGORIES } from '../data/initialData';
import { ProductFormModal, NewProductPurchaseMeta } from './ProductFormModal';
import { FillExistingProductModal, FillExistingOptions } from './FillExistingProductModal';
import { SupplierSaveResult } from './SupplierFormModal';
import {
  BulkExcelImportModal,
  BulkImportRowInput,
  BulkImportSummary,
} from './BulkExcelImportModal';
import { getTransactionMode, isPurchaseEnabled } from '../utils/transactionControl';
import { exportPurchaseTransactionsToCsv } from '../utils/csvExporter';

function getExpiryStatus(expiryDate?: string): {
  status: 'OK' | 'EXPIRED' | 'EXPIRING_30' | 'EXPIRING_60';
  daysLeft: number;
} {
  if (!expiryDate || !String(expiryDate).trim()) {
    return { status: 'OK', daysLeft: 999 };
  }
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) {
    return { status: 'OK', daysLeft: 999 };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.ceil((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) return { status: 'EXPIRED', daysLeft };
  if (daysLeft <= 30) return { status: 'EXPIRING_30', daysLeft };
  if (daysLeft <= 60) return { status: 'EXPIRING_60', daysLeft };
  return { status: 'OK', daysLeft };
}

interface InventoryManagerProps {
  products: Product[];
  onUpdateProduct: (product: Product, purchaseMeta?: NewProductPurchaseMeta) => void;
  onAddProduct: (product: Omit<Product, 'id'>, purchaseMeta?: NewProductPurchaseMeta) => void;
  onDeleteProduct?: (productId: number) => void;
  onFillExistingProduct?: (
    product: Product,
    addedQuantity: number,
    options?: FillExistingOptions & { entryType?: PurchaseEntryType }
  ) => Promise<boolean> | void;
  onBulkImportProducts?: (rows: BulkImportRowInput[]) => Promise<BulkImportSummary>;
  purchaseTransactions?: PurchaseTransaction[];
  isAdmin?: boolean;
  onOpenProductQr: (product: Product) => void;
  onOpenBarcodePrint: (product?: Product | null) => void;
  society: SocietyProfile;
  categories?: string[];
  onAddCategory?: (category: string) => void;
  onRenameCategory?: (oldCategory: string, newCategory: string) => void;
  adminSettings?: AdminStoreSettings;
  suppliers?: PartyAccount[];
  accountVouchers?: AccountLedgerVoucher[];
  returnNotes?: ReturnNote[];
  onSaveSupplier?: (supplier: PartyAccount) => Promise<SupplierSaveResult>;
  onOpenSupplierMaster?: () => void;
}

export const InventoryManager: React.FC<InventoryManagerProps> = ({
  products,
  onUpdateProduct,
  onAddProduct,
  onDeleteProduct,
  onFillExistingProduct,
  onBulkImportProducts,
  purchaseTransactions = [],
  isAdmin = false,
  onOpenProductQr,
  onOpenBarcodePrint,
  society,
  categories = CATEGORIES.filter((c) => c !== 'All Items'),
  onAddCategory,
  onRenameCategory,
  adminSettings,
  suppliers = [],
  accountVouchers = [],
  returnNotes = [],
  onSaveSupplier,
  onOpenSupplierMaster,
}) => {
  const [activeInventoryTab, setActiveInventoryTab] = useState<'catalog' | 'purchases'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Items');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out' | 'exp60' | 'exp30' | 'expired'>('all');
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [purchaseTypeFilter, setPurchaseTypeFilter] = useState<'ALL' | PurchaseEntryType>('ALL');
  
  // Product Form Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Fill Existing Product Modal state
  const [isFillModalOpen, setIsFillModalOpen] = useState(false);
  const [fillTargetProduct, setFillTargetProduct] = useState<Product | null>(null);

  // TEMPORARY FEATURE: Bulk Excel Import Modal state
  const [isBulkExcelOpen, setIsBulkExcelOpen] = useState(false);

  // Delete confirmation state
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = (text: string, isError = false) => {
    setToastMessage({ text, isError });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin || !deleteConfirmProduct) return;
    setIsDeleting(true);

    try {
      if (onDeleteProduct) {
        await onDeleteProduct(deleteConfirmProduct.id);
      }
      showToast(`Product "${deleteConfirmProduct.name}" deleted successfully.`);
    } catch (err) {
      console.error('Delete error:', err);
    } finally {
      setIsDeleting(false);
      setDeleteConfirmProduct(null);
    }
  };

  // Filter products and sort: available stock first (highest → lowest), then 0 stock at bottom
  const filteredProducts = products
    .filter((p) => {
      const matchesCat = selectedCategory === 'All Items' || p.category === selectedCategory;
      const q = (searchQuery || '').toLowerCase();
      const matchesSearch =
        (p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.barcode || '').includes(q) ||
        p.id?.toString() === q;

      let matchesStock = true;
      const exp = getExpiryStatus(p.expiryDate);
      if (stockFilter === 'low') {
        matchesStock = p.stock <= p.minStockLevel && p.stock > 0;
      } else if (stockFilter === 'out') {
        matchesStock = p.stock <= 0;
      } else if (stockFilter === 'expired') {
        matchesStock = exp.status === 'EXPIRED';
      } else if (stockFilter === 'exp30') {
        matchesStock = exp.status === 'EXPIRING_30';
      } else if (stockFilter === 'exp60') {
        matchesStock = exp.status === 'EXPIRING_30' || exp.status === 'EXPIRING_60';
      }

      return matchesCat && matchesSearch && matchesStock;
    })
    .sort((a, b) => {
      const stockA = Number(a.stock || 0);
      const stockB = Number(b.stock || 0);
      const hasStockA = stockA > 0 ? 1 : 0;
      const hasStockB = stockB > 0 ? 1 : 0;
      if (hasStockB !== hasStockA) return hasStockB - hasStockA;
      if (stockB !== stockA) return stockB - stockA;
      return (a.name || '').localeCompare(b.name || '');
    });

  // Filtered purchase transactions
  const filteredPurchases = purchaseTransactions.filter((tx) => {
    const matchesType =
      purchaseTypeFilter === 'ALL' || tx.entryType === purchaseTypeFilter;
    const q = purchaseSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (tx.productName || '').toLowerCase().includes(q) ||
      (tx.purchaseRef || '').toLowerCase().includes(q) ||
      (tx.barcode || '').toLowerCase().includes(q) ||
      (tx.category || '').toLowerCase().includes(q) ||
      (tx.supplierNote || '').toLowerCase().includes(q) ||
      (tx.supplierName || '').toLowerCase().includes(q) ||
      (tx.supplierInvoiceNo || '').toLowerCase().includes(q) ||
      (tx.paymentStatus || '').toLowerCase().includes(q) ||
      (tx.performedBy || '').toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  // Inventory stats
  const totalItems = products.length;
  const totalValuation = products.reduce((acc, p) => acc + p.stock * p.costPrice, 0);
  const totalRetailValuation = products.reduce((acc, p) => acc + p.stock * p.sellingPrice, 0);
  const lowStockCount = products.filter((p) => p.stock <= p.minStockLevel && p.stock > 0).length;
  const outOfStockCount = products.filter((p) => p.stock <= 0).length;
  const expiredCount = products.filter((p) => getExpiryStatus(p.expiryDate).status === 'EXPIRED').length;
  const exp30Count = products.filter((p) => getExpiryStatus(p.expiryDate).status === 'EXPIRING_30').length;
  const exp60Count = products.filter((p) => {
    const st = getExpiryStatus(p.expiryDate).status;
    return st === 'EXPIRING_30' || st === 'EXPIRING_60';
  }).length;

  const txMode = getTransactionMode(adminSettings);
  const purchaseAllowed = isPurchaseEnabled(adminSettings);

  // Open modal for new product
  const handleOpenAddModal = () => {
    if (!purchaseAllowed) return;
    setEditingProduct(null);
    setIsModalOpen(true);
  };

  // Open modal for filling/adding stock to existing product
  const handleOpenFillModal = (product?: Product | null) => {
    if (!purchaseAllowed) return;
    setFillTargetProduct(product || null);
    setIsFillModalOpen(true);
  };

  // Open modal for editing existing product (Admin only)
  const handleOpenEditModal = (product: Product) => {
    if (!isAdmin || !purchaseAllowed) return;
    setEditingProduct(product);
    setIsModalOpen(true);
  };

  // Unified save handler from ProductFormModal
  const handleSaveProduct = (
    productData: Omit<Product, 'id'>,
    existingId?: number,
    purchaseMeta?: NewProductPurchaseMeta
  ) => {
    if (!purchaseAllowed) return;
    if (existingId !== undefined) {
      if (!isAdmin) return;
      const previous = products.find((p) => p.id === existingId);
      const prevStock = previous ? Math.max(0, Number(previous.stock || 0)) : 0;
      const addedDelta = Number(Math.max(0, Number(productData.stock || 0) - prevStock).toFixed(3));
      const updated: Product = {
        ...productData,
        id: existingId,
      };
      onUpdateProduct(updated, purchaseMeta);
      const dateSuffix = purchaseMeta?.purchaseDate ? ` · Date: ${purchaseMeta.purchaseDate}` : '';
      if (addedDelta > 0) {
        showToast(
          `Updated "${productData.name}" (+${addedDelta} ${productData.unit}) · Purchase saved${dateSuffix}.`
        );
      } else {
        showToast(`Updated product "${productData.name}" details${dateSuffix}.`);
      }
    } else {
      onAddProduct(productData, purchaseMeta);
      const modeLabel =
        purchaseMeta?.paymentStatus === 'CASH'
          ? 'Paid Cash'
          : purchaseMeta?.paymentStatus === 'BANK_UPI'
          ? 'Paid Bank/UPI'
          : purchaseMeta?.paymentStatus === 'ADVANCE'
          ? 'Paid from Advance'
          : 'On Credit (Sundry Creditors)';
      const dateSuffix = purchaseMeta?.purchaseDate ? ` · Date: ${purchaseMeta.purchaseDate}` : '';
      showToast(
        `Added "${productData.name}" (${productData.stock} ${productData.unit}) · Purchase saved (${modeLabel}${dateSuffix}).`
      );
    }
  };

  const handleFillExistingSubmit = async (
    product: Product,
    addedQuantity: number,
    options?: FillExistingOptions
  ) => {
    if (!purchaseAllowed) return;
    if (onFillExistingProduct) {
      const displayUnit = options?.unit && options.unit !== '0' ? options.unit : product.unit;
      const ok = await onFillExistingProduct(product, addedQuantity, {
        ...options,
        entryType: 'FILL_EXISTING',
      });
      if (ok === false) {
        showToast(
          `Database sync failed for "${product.name}". Stock was not updated — please retry.`,
          true
        );
      } else {
        const dateSuffix = options?.purchaseDate ? ` (${options.purchaseDate})` : '';
        showToast(
          `Filled +${addedQuantity} ${displayUnit} to "${product.name}" · Saved Purchase Transaction${dateSuffix}.`
        );
      }
    }
  };

  // Get active categories list including any custom ones present in catalog
  const allActiveCategories = Array.from(
    new Set([...categories, ...products.map((p) => p.category)])
  ).filter(Boolean);

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 py-3 space-y-3">
      {/* Purchase Restriction Banner when Stop Transaction or Only Sell is active */}
      {!purchaseAllowed && (
        <div
          className={`p-3 border-2 rounded-xl flex items-center justify-between gap-2.5 shadow-sm animate-fadeIn ${
            txMode === 'ONLY_SELL'
              ? 'bg-amber-50 border-amber-500 text-amber-950'
              : 'bg-rose-50 border-rose-500 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert
              className={`w-5 h-5 flex-shrink-0 ${
                txMode === 'ONLY_SELL' ? 'text-amber-600' : 'text-rose-600'
              }`}
            />
            <div>
              <h4 className="font-extrabold text-xs">
                {txMode === 'ONLY_SELL'
                  ? 'Purchases & Stock Additions Paused — ONLY SELL Category Active'
                  : 'All Store Transactions STOPPED by Admin'}
              </h4>
              <p className="text-[11px] opacity-85">
                {adminSettings?.haltReason ||
                  'Adding new products, purchase entries, and stock adjustments are paused by Society Administration.'}
              </p>
            </div>
          </div>
          <span
            className={`text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-md shrink-0 ${
              txMode === 'ONLY_SELL' ? 'bg-amber-200 text-amber-950' : 'bg-rose-200 text-rose-900'
            }`}
          >
            {txMode === 'ONLY_SELL' ? 'ONLY SELL' : 'STOP TRANSACTION'}
          </span>
        </div>
      )}

      {/* Top Banner: Compact Inventory Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
              Total Catalog SKUs
            </span>
            <div className="text-lg font-extrabold text-slate-900 font-mono-code tabular-nums leading-tight mt-0.5">
              {totalItems}
            </div>
            <p className="text-[10px] text-slate-400">Active Products</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <Boxes className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
              Stock Retail Value
            </span>
            <div className="text-lg font-extrabold text-emerald-700 font-mono-code tabular-nums leading-tight mt-0.5 truncate">
              ₹{totalRetailValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </div>
            <p className="text-[10px] text-slate-400 font-mono-code tabular-nums truncate">
              Cost: ₹{totalValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
              Low Stock Warnings
            </span>
            <div className="text-lg font-extrabold text-amber-600 font-mono-code tabular-nums leading-tight mt-0.5">
              {lowStockCount}
            </div>
            <p className="text-[10px] text-slate-400">At or below min</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
              Out of Stock
            </span>
            <div className="text-lg font-extrabold text-rose-600 font-mono-code tabular-nums leading-tight mt-0.5">
              {outOfStockCount}
            </div>
            <p className="text-[10px] text-slate-400">Require indent</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
            <Package className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Stock Table Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Compact Table Toolbar */}
        <div className="px-3 py-2.5 border-b border-slate-200 space-y-2">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
                  Cooperative Society Inventory &amp; Stock Details
                </h3>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                    <Lock className="w-2.5 h-2.5" />
                    Edit &amp; Delete: Admin only
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-slate-500 leading-tight mt-0.5">
                Real-time stock balance, unique barcode mapping, and separate purchase entries
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* TEMPORARY FEATURE: Bulk Excel Category & Product Importer Button */}
              {onBulkImportProducts && (
                <button
                  onClick={() => setIsBulkExcelOpen(true)}
                  disabled={!purchaseAllowed}
                  title={
                    purchaseAllowed
                      ? 'Temporary Tool: Download Excel sheet & bulk add categories/products with ZERO defaults'
                      : 'Paused by Admin transaction control'
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    purchaseAllowed
                      ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-300 cursor-pointer'
                      : 'bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>Excel Bulk Setup</span>
                </button>
              )}
              {onOpenSupplierMaster && (
                <button
                  type="button"
                  onClick={onOpenSupplierMaster}
                  className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border border-blue-200 transition-colors cursor-pointer whitespace-nowrap"
                  title="Open Supplier / Company Master & Ledgers"
                >
                  <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Suppliers ({suppliers.length})</span>
                </button>
              )}
              <button
                onClick={() => onOpenBarcodePrint(null)}
                className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-colors border border-slate-700 cursor-pointer whitespace-nowrap"
                title="Print Barcode stickers with option to include/skip items"
              >
                <Barcode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Print Barcodes</span>
              </button>
              <button
                onClick={() => handleOpenFillModal(null)}
                disabled={!purchaseAllowed || products.length === 0}
                title={
                  purchaseAllowed
                    ? 'Fill / add stock to an existing product & record purchase transaction'
                    : 'Paused by Admin transaction control'
                }
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap ${
                  purchaseAllowed && products.length > 0
                    ? 'bg-teal-600 hover:bg-teal-500 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                <PackagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>{purchaseAllowed ? 'Fill Existing' : 'Paused'}</span>
              </button>
              <button
                onClick={handleOpenAddModal}
                disabled={!purchaseAllowed}
                title={purchaseAllowed ? 'Add new purchased product to inventory' : 'Paused by Admin transaction control'}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap ${
                  purchaseAllowed
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{purchaseAllowed ? 'Add Product' : 'Paused'}</span>
              </button>
            </div>
          </div>

          {/* Compact Sub-navigation + Search + Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveInventoryTab('catalog')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  activeInventoryTab === 'catalog'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Boxes className="w-3 h-3 text-emerald-600" />
                <span>Stock Catalog ({products.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveInventoryTab('purchases')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  activeInventoryTab === 'purchases'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3 h-3 text-teal-600" />
                <span>Purchase Log ({purchaseTransactions.length})</span>
              </button>
            </div>

            {activeInventoryTab === 'catalog' ? (
              <div className="flex flex-wrap items-center gap-1.5 flex-1 justify-end">
                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search SKU, name, barcode..."
                    className="w-full pl-8 pr-2.5 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Category Dropdown */}
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700"
                >
                  <option value="All Items">All Categories ({products.length})</option>
                  {allActiveCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} ({products.filter((p) => p.category === cat).length})
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10.5px] text-slate-400 inline-flex items-center gap-0.5 mr-0.5">
                    <Filter className="w-3 h-3" />
                  </span>
                  <button
                    onClick={() => setStockFilter('all')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap cursor-pointer ${
                      stockFilter === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All ({products.length})
                  </button>
                  <button
                    onClick={() => setStockFilter('low')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap cursor-pointer ${
                      stockFilter === 'low'
                        ? 'bg-amber-600 text-white'
                        : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                    }`}
                  >
                    Low ({lowStockCount})
                  </button>
                  <button
                    onClick={() => setStockFilter('out')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap cursor-pointer ${
                      stockFilter === 'out'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    Out ({outOfStockCount})
                  </button>
                  <button
                    onClick={() => setStockFilter('exp60')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap cursor-pointer ${
                      stockFilter === 'exp60'
                        ? 'bg-orange-600 text-white'
                        : 'bg-orange-50 text-orange-700 hover:bg-orange-100'
                    }`}
                  >
                    ≤60d ({exp60Count})
                  </button>
                  <button
                    onClick={() => setStockFilter('exp30')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap cursor-pointer ${
                      stockFilter === 'exp30'
                        ? 'bg-amber-700 text-white'
                        : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                    }`}
                  >
                    ≤30d ({exp30Count})
                  </button>
                  <button
                    onClick={() => setStockFilter('expired')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-bold whitespace-nowrap cursor-pointer ${
                      stockFilter === 'expired'
                        ? 'bg-red-700 text-white'
                        : 'bg-red-100 text-red-800 hover:bg-red-200'
                    }`}
                  >
                    Exp ({expiredCount})
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={purchaseSearch}
                    onChange={(e) => setPurchaseSearch(e.target.value)}
                    placeholder="Search ref, product, supplier..."
                    className="w-full pl-8 pr-2.5 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <select
                  value={purchaseTypeFilter}
                  onChange={(e) => setPurchaseTypeFilter(e.target.value as 'ALL' | PurchaseEntryType)}
                  className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 text-slate-700"
                >
                  <option value="ALL">All Types ({purchaseTransactions.length})</option>
                  <option value="NEW_PRODUCT">Added (New Product)</option>
                  <option value="FILL_EXISTING">Refill (Existing Product)</option>
                  <option value="QUICK_RESTOCK">Quick Refill</option>
                </select>

                <button
                  type="button"
                  onClick={() => exportPurchaseTransactionsToCsv(filteredPurchases, society.name)}
                  disabled={filteredPurchases.length === 0}
                  className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tab 1: High-Density Stock Table */}
        {activeInventoryTab === 'catalog' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wide">
                <tr>
                  <th className="py-2 px-2.5">Product Details</th>
                  <th className="py-2 px-2 whitespace-nowrap">Barcode / SKU</th>
                  <th className="py-2 px-2 whitespace-nowrap">Category</th>
                  <th className="py-2 px-2 text-right whitespace-nowrap">Price (WT GST)</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Stock</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Status</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      <Package className="w-8 h-8 mx-auto mb-1.5 text-slate-300" />
                      <p className="font-semibold text-slate-600 text-xs">No products found</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Try adjusting your search query, category filter, or add a new product.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const inStock = p.stock > 0;
                    const isLow = p.stock <= p.minStockLevel && inStock;
                    const expInfo = getExpiryStatus(p.expiryDate);
                    const sellingWt = p.sellingPriceWithGst || p.sellingPrice;
                    const hasBaseBreakdown =
                      p.sellingPriceWD !== undefined && p.sellingPriceWD !== sellingWt;
                    const costWarning = p.costPrice > (p.sellingPriceWD ?? p.sellingPrice);

                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Product Name & Metadata */}
                        <td className="py-1.5 px-2.5 max-w-[220px]">
                          <div className="font-bold text-slate-900 text-[11.5px] leading-tight flex items-center gap-1 min-w-0">
                            <span className="truncate" title={p.name}>
                              {p.name}
                            </span>
                            {expInfo.status === 'EXPIRED' && (
                              <span className="px-1 py-0 rounded bg-red-600 text-white text-[8.5px] font-black uppercase shrink-0">
                                EXP
                              </span>
                            )}
                            {expInfo.status === 'EXPIRING_30' && (
                              <span className="px-1 py-0 rounded bg-amber-500 text-white text-[8.5px] font-black shrink-0">
                                {expInfo.daysLeft}d
                              </span>
                            )}
                            {expInfo.status === 'EXPIRING_60' && (
                              <span className="px-1 py-0 rounded bg-orange-100 text-orange-800 border border-orange-300 text-[8.5px] font-bold shrink-0">
                                {expInfo.daysLeft}d
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] text-slate-500 mt-0.5 font-mono-code truncate leading-tight">
                            HSN {p.hsnCode || (p.category.toLowerCase().includes('pesti') ? '3808' : '3105')} · B:{p.batchNo}
                            {p.expiryDate ? ` · Exp ${p.expiryDate}` : ''}
                          </div>
                        </td>

                        {/* Barcode / SKU */}
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <div className="font-mono-code font-bold text-slate-900 text-[11px] leading-tight">
                            {p.barcode}
                          </div>
                          <div className="text-[9.5px] text-slate-400 font-mono-code leading-tight">
                            SKU #{p.id}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <span className="text-[10.5px] font-semibold text-slate-700">
                            {p.category}
                          </span>
                        </td>

                        {/* Compact 2-Line Selling Price & Cost */}
                        <td className="py-1.5 px-2 text-right whitespace-nowrap">
                          <div className="font-extrabold font-mono-code tabular-nums text-slate-900 text-[11.5px] leading-tight">
                            ₹{sellingWt.toFixed(2)}
                            <span className="text-[9.5px] font-normal text-slate-400">/{p.unit}</span>
                          </div>
                          <div className="text-[9.5px] font-mono-code tabular-nums leading-tight mt-0.5">
                            {hasBaseBreakdown && (
                              <span className="text-slate-500">
                                B:₹{p.sellingPriceWD!.toFixed(0)}
                                {p.gstPercent ? `+${p.gstPercent}%` : ''} ·{' '}
                              </span>
                            )}
                            <span className={costWarning ? 'text-red-600 font-bold' : 'text-slate-400'}>
                              Cost ₹{p.costPrice.toFixed(0)}
                              {costWarning ? ' ⚠' : ''}
                            </span>
                          </div>
                        </td>

                        {/* Available Stock */}
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          <div className="font-extrabold text-[11.5px] font-mono-code tabular-nums text-slate-900 leading-tight">
                            {p.stock.toFixed(1)} {p.unit}
                          </div>
                          <div className="text-[9.5px] text-slate-400 font-mono-code tabular-nums leading-tight">
                            Min {p.minStockLevel}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold font-mono-code whitespace-nowrap ${
                              !inStock
                                ? 'bg-rose-100 text-rose-800'
                                : isLow
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                            title={!inStock ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                          >
                            {!inStock ? 'OUT' : isLow ? 'LOW' : 'IN STOCK'}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handleOpenFillModal(p)}
                              disabled={!purchaseAllowed}
                              className={`p-1 rounded-md transition-colors ${
                                purchaseAllowed
                                  ? 'bg-teal-50 hover:bg-teal-100 text-teal-700 cursor-pointer'
                                  : 'bg-slate-100 text-slate-400 opacity-40 cursor-not-allowed'
                              }`}
                              title={purchaseAllowed ? 'Fill / Add stock to this existing product' : 'Purchases paused by Admin'}
                            >
                              <PackagePlus className="w-3.5 h-3.5 text-teal-600" />
                            </button>
                            <button
                              onClick={() => onOpenBarcodePrint(p)}
                              className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-md transition-colors cursor-pointer"
                              title="Print Barcode &amp; QR Sticker"
                            >
                              <Barcode className="w-3.5 h-3.5 text-emerald-600" />
                            </button>
                            <button
                              onClick={() => onOpenProductQr(p)}
                              className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors cursor-pointer"
                              title="View / Print QR Code Shelf Card"
                            >
                              <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  onClick={() => handleOpenEditModal(p)}
                                  disabled={!purchaseAllowed}
                                  className={`p-1 rounded-md transition-colors ${
                                    purchaseAllowed
                                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer'
                                      : 'bg-slate-100 text-slate-400 opacity-40 cursor-not-allowed'
                                  }`}
                                  title={purchaseAllowed ? 'Admin: Edit product details' : 'Purchases & stock edits paused by Admin'}
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                                </button>
                                <button
                                  onClick={() => setDeleteConfirmProduct(p)}
                                  className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-md transition-colors cursor-pointer"
                                  title="Admin: Delete product permanently"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Separate Purchase Transactions Log */}
        {activeInventoryTab === 'purchases' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wide">
                <tr>
                  <th className="py-2 px-2.5">Ref &amp; Date</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Product</th>
                  <th className="py-2 px-2 text-center">Stock Change</th>
                  <th className="py-2 px-2 text-right">Purchase Rate</th>
                  <th className="py-2 px-2 text-right">Total</th>
                  <th className="py-2 px-2">Supplier &amp; Mode</th>
                  <th className="py-2 px-2.5">Entered By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      <Receipt className="w-8 h-8 mx-auto mb-1.5 text-slate-300" />
                      <p className="font-semibold text-slate-600 text-xs">No purchase transactions recorded yet</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Every new product addition or existing product stock fill will be saved separately here.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredPurchases.map((tx) => {
                    const badgeClass =
                      tx.entryType === 'NEW_PRODUCT'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-teal-100 text-teal-800 border-teal-200';
                    const typeLabel =
                      tx.entryType === 'NEW_PRODUCT' ? 'Added' : 'Refill';

                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <div className="font-mono-code font-bold text-slate-900 text-[11px]">
                            {tx.purchaseRef}
                          </div>
                          <div className="text-[10px] font-mono-code text-slate-500">
                            {tx.purchaseDate}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-bold font-mono-code border ${badgeClass}`}
                          >
                            {typeLabel}
                          </span>
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="font-bold text-slate-900 text-[11.5px] leading-tight">{tx.productName}</div>
                          <div className="text-[10px] text-slate-500 font-mono-code">
                            {tx.category} · #{tx.barcode} {tx.batchNo ? `· B:${tx.batchNo}` : ''}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-code whitespace-nowrap">
                          <div className="font-black text-teal-700 text-[11.5px]">
                            +{tx.addedQuantity} {tx.unit}
                          </div>
                          <div className="text-[9.5px] text-slate-500">
                            {tx.previousStock}→<strong className="text-slate-800">{tx.newStock}</strong>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-code whitespace-nowrap">
                          <div className="font-bold text-slate-800 text-[11px]">
                            ₹{Number(tx.purchasePrice || 0).toFixed(2)}/{tx.unit}
                          </div>
                          <div className="text-[9.5px] text-slate-400">
                            +{tx.gstPercent}% (₹{Number(tx.totalGstAmount || 0).toFixed(2)})
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-code whitespace-nowrap">
                          <div className="font-extrabold text-slate-900 text-[11.5px]">
                            ₹{Number(tx.totalAmount || 0).toFixed(2)}
                          </div>
                          <div className="text-[9.5px] text-slate-400">
                            Base ₹{Number(tx.baseAmount || 0).toFixed(2)}
                          </div>
                          {Number(tx.commissionAmount || 0) > 0 && (
                            <div className="mt-1 space-y-0.5">
                              <span
                                className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[9.5px] font-bold"
                                title={tx.commissionNote || 'Company Commission / Rebate'}
                              >
                                Comm: ₹{Number(tx.commissionAmount || 0).toFixed(2)}
                                {Number(tx.commissionPercent || 0) > 0
                                  ? ` (${Number(tx.commissionPercent).toFixed(1)}%)`
                                  : ''}
                              </span>
                              {(tx.commissionMode || 'DEDUCT_BILL') === 'DEDUCT_BILL' && (
                                <div className="text-[10px] font-bold text-slate-700">
                                  Net: ₹
                                  {Number(
                                    tx.netPayableAmount !== undefined
                                      ? tx.netPayableAmount
                                      : Math.max(0, Number(tx.totalAmount || 0) - Number(tx.commissionAmount || 0))
                                  ).toFixed(2)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-[230px]">
                          {(() => {
                            const payStatus = tx.paymentStatus || 'CREDIT';
                            const payBadge =
                              payStatus === 'CASH'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : payStatus === 'BANK_UPI'
                                ? 'bg-sky-100 text-sky-800 border-sky-200'
                                : payStatus === 'ADVANCE'
                                ? 'bg-teal-100 text-teal-900 border-teal-300'
                                : 'bg-amber-100 text-amber-900 border-amber-300';
                            const payLabel =
                              payStatus === 'CASH'
                                ? 'PAID · CASH'
                                : payStatus === 'BANK_UPI'
                                ? 'PAID · BANK/UPI'
                                : payStatus === 'ADVANCE'
                                ? 'PAID · FROM ADVANCE'
                                : 'ON CREDIT (DUE)';
                            const resolvedSupplier =
                              tx.supplierName ||
                              (tx.supplierId
                                ? suppliers.find((s) => s.id === tx.supplierId)?.name
                                : undefined);
                            return (
                              <div className="space-y-1">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-extrabold font-mono-code border ${payBadge}`}
                                >
                                  {payLabel}
                                </span>
                                {resolvedSupplier && (
                                  <div className="text-xs font-bold text-slate-800 truncate" title={resolvedSupplier}>
                                    {resolvedSupplier}
                                  </div>
                                )}
                                {tx.supplierInvoiceNo && (
                                  <div className="text-[10px] font-mono-code text-slate-500 truncate">
                                    Bill: {tx.supplierInvoiceNo}
                                  </div>
                                )}
                                {tx.supplierNote && (
                                  <div className="text-[11px] text-slate-500 truncate" title={tx.supplierNote}>
                                    {tx.supplierNote}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700">
                          {tx.performedBy}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Toast Feedback Message */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 border px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-bold animate-fadeIn ${
            toastMessage.isError
              ? 'bg-rose-950 text-rose-200 border-rose-700'
              : 'bg-slate-900 text-emerald-400 border-slate-700'
          }`}
        >
          {toastMessage.isError ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Delete Confirmation Modal (Admin only) */}
      {isAdmin && deleteConfirmProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Delete Product Confirmation</h3>
                  <p className="text-xs text-slate-500 font-medium">Remove item permanently from inventory</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmProduct(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Product Summary Card */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-700 shrink-0 font-bold">
                <Package className="w-5 h-5 text-slate-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-bold text-sm text-slate-900 truncate">{deleteConfirmProduct.name}</h4>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                  <span className="font-mono text-slate-700 bg-slate-200/70 px-1.5 py-0.5 rounded font-bold">
                    {deleteConfirmProduct.barcode}
                  </span>
                  <span>·</span>
                  <span className="font-semibold">{deleteConfirmProduct.category}</span>
                </div>
                <div className="text-xs font-bold text-slate-800 mt-1">
                  Stock: <span className="text-emerald-700">{deleteConfirmProduct.stock} {deleteConfirmProduct.unit}</span> · Selling Price: <span className="text-slate-900">₹{deleteConfirmProduct.sellingPrice.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Warning Callout */}
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Warning:</strong> Are you sure you want to delete <strong className="text-slate-900">{deleteConfirmProduct.name}</strong>? This item will be removed from your store catalog and database. This action cannot be undone.
              </div>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmProduct(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Cancel / Keep Product
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-rose-600/20 transition-all active:scale-95 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Deleting...' : 'Yes, Delete Product'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comprehensive Product Form Modal */}
      <ProductFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProduct(null);
        }}
        productToEdit={editingProduct}
        existingProducts={products}
        categories={allActiveCategories}
        suppliers={suppliers}
        purchaseTransactions={purchaseTransactions}
        accountVouchers={accountVouchers}
        returnNotes={returnNotes}
        onSaveSupplier={onSaveSupplier}
        onSaveProduct={handleSaveProduct}
        onFillExistingProduct={(prod, qty, opts) => {
          handleFillExistingSubmit(prod, qty, opts);
        }}
        onAddNewCategory={onAddCategory}
        onRenameCategory={onRenameCategory}
      />

      {/* Fill / Add Existing Product Modal */}
      <FillExistingProductModal
        isOpen={isFillModalOpen}
        onClose={() => {
          setIsFillModalOpen(false);
          setFillTargetProduct(null);
        }}
        products={products}
        categories={allActiveCategories}
        suppliers={suppliers}
        purchaseTransactions={purchaseTransactions}
        accountVouchers={accountVouchers}
        returnNotes={returnNotes}
        onSaveSupplier={onSaveSupplier}
        initialProduct={fillTargetProduct}
        onFillExistingProduct={handleFillExistingSubmit}
      />

      {/* TEMPORARY FEATURE: Bulk Excel Category & Product Import Modal */}
      {onBulkImportProducts && (
        <BulkExcelImportModal
          isOpen={isBulkExcelOpen}
          onClose={() => setIsBulkExcelOpen(false)}
          existingProducts={products}
          categories={allActiveCategories}
          onBulkImport={async (rows) => {
            const summary = await onBulkImportProducts(rows);
            showToast(
              `Excel Bulk Import: +${summary.addedCategories} categories, +${summary.createdCount} new (0), ${summary.resetCount} adjusted to 0.`
            );
            return summary;
          }}
        />
      )}
    </div>
  );
};
