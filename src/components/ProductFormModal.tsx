import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Save,
  AlertTriangle,
  CheckCircle,
  RotateCcw,
  Zap,
  Edit3,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Banknote,
  Package,
  Percent,
  Wallet,
  Calendar,
} from 'lucide-react';
import {
  AccountLedgerVoucher,
  Product,
  UnitType,
  PartyAccount,
  PurchaseCommissionMode,
  PurchaseCommissionType,
  PurchasePaymentStatus,
  PurchaseTransaction,
  ReturnNote,
} from '../types';
import {
  checkDuplicateBarcode,
  generateUniqueBarcode,
} from '../utils/productImages';
import { computeSupplierLedger } from '../utils/supplierLedger';
import { getIstDateStr } from '../utils/dateUtils';
import { SupplierFormModal, SupplierSaveResult } from './SupplierFormModal';
import { CashDrawerBalanceBanner, useCashDrawerGuard } from './CashDrawerGuardContext';

export interface NewProductPurchaseMeta {
  purchaseDate?: string;
  supplierId?: string;
  supplierName?: string;
  supplierInvoiceNo?: string;
  paymentStatus?: PurchasePaymentStatus;
  supplierNote?: string;
  commissionType?: PurchaseCommissionType;
  commissionPercent?: number;
  commissionAmount?: number;
  commissionMode?: PurchaseCommissionMode;
  commissionNote?: string;
  netPayableAmount?: number;
  baseAmountOverride?: number;
  isManualGst?: boolean;
  manualGstAmount?: number;
  gstAdjustmentReason?: string;
}

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  productToEdit?: Product | null;
  existingProducts: Product[];
  categories: string[];
  suppliers?: PartyAccount[];
  purchaseTransactions?: PurchaseTransaction[];
  accountVouchers?: AccountLedgerVoucher[];
  returnNotes?: ReturnNote[];
  onSaveSupplier?: (supplier: PartyAccount) => Promise<SupplierSaveResult>;
  onSaveProduct: (
    productData: Omit<Product, 'id'>,
    existingId?: number,
    purchaseMeta?: NewProductPurchaseMeta
  ) => void;
  onFillExistingProduct?: (
    product: Product,
    addedQuantity: number,
    options?: {
      purchaseDate?: string;
      purchasePrice?: number;
      gstPercent?: number;
      baseAmountOverride?: number;
      isManualGst?: boolean;
      manualGstAmount?: number;
      gstAdjustmentReason?: string;
      batchNo?: string;
      expiryDate?: string;
      supplierNote?: string;
      supplierId?: string;
      supplierName?: string;
      supplierInvoiceNo?: string;
      paymentStatus?: PurchasePaymentStatus;
      unit?: UnitType;
      minStockLevel?: number;
      sellingPrice?: number;
      sellingPriceWD?: number;
      sellingPriceWithGst?: number;
      hsnCode?: string;
      commissionType?: PurchaseCommissionType;
      commissionPercent?: number;
      commissionAmount?: number;
      commissionMode?: PurchaseCommissionMode;
      commissionNote?: string;
      netPayableAmount?: number;
    }
  ) => void;
  onAddNewCategory?: (newCategoryName: string) => void;
  onRenameCategory?: (oldCategoryName: string, newCategoryName: string) => void;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  onClose,
  productToEdit,
  existingProducts,
  categories,
  suppliers = [],
  purchaseTransactions = [],
  accountVouchers = [],
  returnNotes = [],
  onSaveSupplier,
  onSaveProduct,
  onFillExistingProduct,
  onAddNewCategory,
  onRenameCategory,
}) => {
  const isEditing = !!productToEdit;
  const { confirmCashPayment } = useCashDrawerGuard();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const categoryDropdownRef = useRef<HTMLDivElement | null>(null);

  // Form Fields - support empty string state so fields can be completely cleared
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('Fertilizer');
  const [unit, setUnit] = useState<UnitType>('KG');
  const [stock, setStock] = useState<number | ''>('');
  const [sellingPrice, setSellingPrice] = useState<number | ''>('');
  const [costPrice, setCostPrice] = useState<number | ''>('');
  const [gstPercent, setGstPercent] = useState<number | ''>(0);
  const [manualGstInput, setManualGstInput] = useState<string>('');
  const [gstAdjustmentReason, setGstAdjustmentReason] = useState<string>('');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [expiryNA, setExpiryNA] = useState(false);
  const [hsnCode, setHsnCode] = useState('3105');
  const [description, setDescription] = useState('');
  const todayIst = getIstDateStr();
  const [purchaseDate, setPurchaseDate] = useState<string>(todayIst);
  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>('BANK_UPI');
  const [supplierNote, setSupplierNote] = useState('');
  const [commissionType, setCommissionType] = useState<PurchaseCommissionType>('NONE');
  const [commissionInput, setCommissionInput] = useState('');
  const [commissionMode, setCommissionMode] = useState<PurchaseCommissionMode>('DEDUCT_BILL');
  const [commissionNote, setCommissionNote] = useState('');
  const [showCreditConfirm, setShowCreditConfirm] = useState(false);
  const [isQuickAddSupplierOpen, setIsQuickAddSupplierOpen] = useState(false);

  const isBackdated = Boolean(purchaseDate && purchaseDate < todayIst);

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

  const numSellingPrice = sellingPrice === '' ? 0 : Number(sellingPrice);
  const numPurchasePrice = costPrice === '' ? 0 : Number(costPrice);
  const numGstPercent = gstPercent === '' ? 0 : Number(gstPercent);

  // Requirement: if purchase price is greater than selling price then text box back color will change as red else remain same
  const isPurchasePriceHigher = Boolean(costPrice !== '' && sellingPrice !== '' && numPurchasePrice > numSellingPrice);

  // 'Selling Price-WT GST' = 'Selling Price-WD GST' + (% of GST Charge on Selling Price)
  const gstAmountOnSelling = (numSellingPrice * numGstPercent) / 100;
  const calculatedSellingPriceWT = numSellingPrice + gstAmountOnSelling;

  // Base : amt, CGST : half of GST%, SGST: half of GST%
  const halfGstPercent = numGstPercent > 0 ? numGstPercent / 2 : 0;
  const halfGstDisplay = Number(halfGstPercent.toFixed(2));
  const cgstAmount = (numSellingPrice * halfGstPercent) / 100;
  const sgstAmount = (numSellingPrice * halfGstPercent) / 100;

  // Purchase Price (costPrice) is WITHOUT GST (Buy Price-WD GST)
  const gstAmountOnPurchase = (numPurchasePrice * numGstPercent) / 100;
  const calculatedPurchasePriceWT = numPurchasePrice + gstAmountOnPurchase;
  const purchaseUnitCgst = gstAmountOnPurchase / 2;
  const purchaseUnitSgst = gstAmountOnPurchase / 2;

  // Total Purchase Transaction Calculation (Edit mode strictly locks stock — purchase flow applies only on Add/Fill)
  const enteredStock = stock === '' ? 0 : Math.max(0, Number(stock) || 0);
  const isPurchaseFlow = !isEditing;
  const qtyToPurchase = isPurchaseFlow ? enteredStock : 0;
  const showPurchaseSummary =
    isPurchaseFlow &&
    qtyToPurchase > 0 &&
    costPrice !== '' &&
    numPurchasePrice > 0 &&
    gstPercent !== '' &&
    numGstPercent >= 0;
  const totalPurchasePriceWD = Number((qtyToPurchase * numPurchasePrice).toFixed(2));
  const autoPurchaseGstAmt = Number(((totalPurchasePriceWD * numGstPercent) / 100).toFixed(2));
  const hasManualGstEntered = manualGstInput.trim() !== '';
  const parsedManualGst = hasManualGstEntered ? Number(manualGstInput) : NaN;
  const isManualGstValid =
    !hasManualGstEntered || (Number.isFinite(parsedManualGst) && parsedManualGst >= 0);
  const effectiveManualGstPaid =
    hasManualGstEntered && Number.isFinite(parsedManualGst) && parsedManualGst >= 0
      ? Number(parsedManualGst.toFixed(2))
      : undefined;
  // Standard auto GST is used everywhere except Balance Sheet; Balance Sheet uses manualGstPaid when entered
  const totalPurchaseGstAmt =
    effectiveManualGstPaid !== undefined ? effectiveManualGstPaid : autoPurchaseGstAmt;
  const totalPurchaseWithGst = Number((totalPurchasePriceWD + totalPurchaseGstAmt).toFixed(2));
  const purchaseCgstAmt = Number((totalPurchaseGstAmt / 2).toFixed(2));
  const purchaseSgstAmt = Number((totalPurchaseGstAmt - purchaseCgstAmt).toFixed(2));
  const purchaseGstVariance = Number((totalPurchaseGstAmt - autoPurchaseGstAmt).toFixed(2));

  const rawCommInput = Math.max(0, Number(commissionInput || 0) || 0);
  const rawCommissionAmount =
    commissionType === 'PERCENT'
      ? Number(((totalPurchasePriceWD * Math.min(100, rawCommInput)) / 100).toFixed(2))
      : commissionType === 'FIXED'
      ? Number(rawCommInput.toFixed(2))
      : 0;
  const commissionAmount =
    commissionMode === 'DEDUCT_BILL'
      ? Number(Math.min(totalPurchaseWithGst, rawCommissionAmount).toFixed(2))
      : rawCommissionAmount;
  const commissionPercent =
    commissionType === 'PERCENT'
      ? Number(Math.min(100, rawCommInput).toFixed(2))
      : totalPurchasePriceWD > 0 && commissionAmount > 0
      ? Number(((commissionAmount / totalPurchasePriceWD) * 100).toFixed(2))
      : 0;
  const netPayableAmount =
    commissionAmount > 0 && commissionMode === 'DEDUCT_BILL'
      ? Number(Math.max(0, totalPurchaseWithGst - commissionAmount).toFixed(2))
      : totalPurchaseWithGst;

  // Dropdown combobox state for Product Name & Category
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState<boolean>(false);

  // Category in-modal editing state
  const [isAddingNewCategory, setIsAddingNewCategory] = useState<boolean>(false);
  const [newCategoryInput, setNewCategoryInput] = useState<string>('');
  const [isRenamingCategory, setIsRenamingCategory] = useState<boolean>(false);
  const [renameCategoryInput, setRenameCategoryInput] = useState<string>('');
  const [categoryFeedback, setCategoryFeedback] = useState<string | null>(null);

  // Products belonging to the selected category
  const categoryProducts = existingProducts.filter(
    (p) => (p.category || '').trim().toLowerCase() === (category || '').trim().toLowerCase()
  );

  // Check if current name matches any existing product in catalog
  const matchedExistingProduct = existingProducts.find(
    (p) => (p.name || '').trim().toLowerCase() === (name || '').trim().toLowerCase()
  );

  // Step-by-step progressive activation during Add / Fill flow (Edit mode keeps editable sections open)
  const isProductAndCategoryReady = Boolean((category || '').trim()) && Boolean((name || '').trim());
  const isBelowOptionsActive = isEditing || isProductAndCategoryReady;

  const isUnitStockReady =
    Boolean(unit && unit !== '0') &&
    stock !== '' &&
    Number.isFinite(Number(stock)) &&
    Number(stock) > 0;
  const isPricingStageActive = isEditing || (isBelowOptionsActive && isUnitStockReady);

  const isPricingReady =
    costPrice !== '' &&
    Number.isFinite(Number(costPrice)) &&
    Number(costPrice) >= 0 &&
    sellingPrice !== '' &&
    Number.isFinite(Number(sellingPrice)) &&
    Number(sellingPrice) > 0 &&
    gstPercent !== '' &&
    Number.isFinite(Number(gstPercent)) &&
    Number(gstPercent) >= 0 &&
    isManualGstValid;
  const isComplianceStageActive = isEditing || (isPricingStageActive && isPricingReady);

  const isComplianceReady =
    Boolean(hsnCode.trim()) &&
    Boolean(batchNo.trim()) &&
    (expiryNA || Boolean(expiryDate.trim()));
  const isSupplierStageActive = isEditing || (isComplianceStageActive && isComplianceReady);

  // When an existing product is selected (or when name is empty):
  // Show ALL products in this category so the user can easily switch to another item!
  // Only filter if the user is actively typing a query that doesn't match an already selected product.
  const isSelectedProductMatch =
    !!matchedExistingProduct &&
    (matchedExistingProduct.name || '').trim().toLowerCase() === (name || '').trim().toLowerCase();

  const filteredDropdownProducts =
    isSelectedProductMatch || !(name || '').trim()
      ? categoryProducts
      : categoryProducts.filter((p) =>
          (p.name || '').toLowerCase().includes((name || '').trim().toLowerCase())
        );

  // Barcode uniqueness check:
  // If product name is the same as existing product, sharing the same barcode is intentionally valid.
  // Conflict only happens if the barcode belongs to a completely different product!
  const duplicateCheck = checkDuplicateBarcode(
    barcode,
    existingProducts,
    productToEdit ? productToEdit.id : undefined
  );
  const isConflictingDuplicate =
    duplicateCheck.isDuplicate &&
    (duplicateCheck.duplicateProduct?.name || '').trim().toLowerCase() !== (name || '').trim().toLowerCase();

  // Mandatory validation: every visible field must be filled (user may enter/select "NA" where applicable)
  const missingRequiredFields: string[] = [];
  if (!category.trim()) missingRequiredFields.push('Product Category');
  if (!name.trim()) missingRequiredFields.push('Product Name');
  if (!barcode.trim()) missingRequiredFields.push('Barcode');
  if (!unit || unit === '0') missingRequiredFields.push('Unit Type');
  if (!isEditing) {
    if (stock === '' || !Number.isFinite(Number(stock)) || Number(stock) <= 0) {
      missingRequiredFields.push(matchedExistingProduct ? 'Quantity to Add' : 'Initial Stock');
    }
  }
  if (costPrice === '' || !Number.isFinite(Number(costPrice)) || Number(costPrice) < 0) {
    missingRequiredFields.push('Purchase Price');
  }
  if (sellingPrice === '' || !Number.isFinite(Number(sellingPrice)) || Number(sellingPrice) <= 0) {
    missingRequiredFields.push('Selling Price');
  }
  if (gstPercent === '' || !Number.isFinite(Number(gstPercent)) || Number(gstPercent) < 0) {
    missingRequiredFields.push('GST %');
  }
  if (!hsnCode.trim()) missingRequiredFields.push('HSN / SAC Code');
  if (!batchNo.trim()) missingRequiredFields.push('Batch Number');
  if (!expiryNA && !expiryDate.trim()) missingRequiredFields.push('Expiry Date');

  if (isPurchaseFlow) {
    if (!purchaseDate.trim()) {
      missingRequiredFields.push('Purchase Date');
    }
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
    if (!isManualGstValid) {
      missingRequiredFields.push('Total GST Paid (must be ≥ 0)');
    }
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
  }

  const isFormComplete = !isConflictingDuplicate && missingRequiredFields.length === 0;

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(e.target as Node)) {
        setIsCategoryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Initialize or reset form on open / change
  useEffect(() => {
    if (productToEdit) {
      setName(productToEdit.name || '');
      setBarcode(productToEdit.barcode || '');
      setCategory(productToEdit.category || 'Fertilizer');
      setUnit(productToEdit.unit || 'KG');
      setStock(productToEdit.stock ?? '');
      setSellingPrice(productToEdit.sellingPriceWD !== undefined ? productToEdit.sellingPriceWD : productToEdit.sellingPrice ?? '');
      setCostPrice(productToEdit.costPrice ?? '');
      setGstPercent(productToEdit.gstPercent ?? 5);
      setBatchNo(productToEdit.batchNo || '');
      setExpiryDate(productToEdit.expiryDate || '');
      setExpiryNA(false);
      setHsnCode(
        productToEdit.hsnCode ||
          ((productToEdit.category || '').toLowerCase().includes('pesti') ? '3808' : '3105')
      );
      setDescription(productToEdit.description || '');
    } else {
      // Defaults for brand new product: GST starts at 5% (2.5% CGST + 2.5% SGST)
      const initialCat = categories[0] || 'Fertilizer';
      setName('');
      setBarcode('');
      setCategory(initialCat);
      setUnit('KG');
      setStock('');
      setSellingPrice('');
      setCostPrice('');
      setGstPercent(5);
      setBatchNo('');
      setExpiryDate('');
      setExpiryNA(false);
      setHsnCode(initialCat.toLowerCase().includes('pesti') ? '3808' : '3105');
      setDescription('');
    }
    setPurchaseDate(getIstDateStr());
    setManualGstInput('');
    setGstAdjustmentReason('');
    setSupplierId('');
    setSupplierInvoiceNo('');
    setPaymentStatus('BANK_UPI');
    setSupplierNote('');
    setCommissionType('NONE');
    setCommissionInput('');
    setCommissionMode('DEDUCT_BILL');
    setCommissionNote('');
    setShowCreditConfirm(false);
    setIsDropdownOpen(false);
    setIsCategoryDropdownOpen(false);
    setIsAddingNewCategory(false);
    setIsRenamingCategory(false);
    setCategoryFeedback(null);
  }, [productToEdit, isOpen]);

  if (!isOpen) return null;

  // Handle typing in product name
  const handleNameInputChange = (typedName: string) => {
    setName(typedName);
    setIsDropdownOpen(true);

    const trimmed = typedName.trim();
    if (!trimmed) {
      // If product name is empty, barcode also becomes empty
      setBarcode('');
      return;
    }

    const matched = existingProducts.find(
      (p) => (p.name || '').trim().toLowerCase() === trimmed.toLowerCase()
    );

    if (matched) {
      // If product name is same then bar code will be same for this product
      setBarcode(matched.barcode);
    } else {
      // Product is not found, then auto generated bar code will be added
      // If current barcode was linked to an existing product or empty, generate a fresh unique barcode
      const isLinkedToExisting = existingProducts.some((p) => p.barcode === barcode);
      if (isLinkedToExisting || !barcode) {
        setBarcode(generateUniqueBarcode(existingProducts));
      }
    }
  };

  // Handle selecting an existing product from the dropdown list
  const handleSelectProduct = (prod: Product) => {
    setName(prod.name);
    // If product name is same then bar code will be same for this product
    setBarcode(prod.barcode);
    setCategory(prod.category);
    setUnit(prod.unit || 'KG');
    setSellingPrice(prod.sellingPriceWD !== undefined ? prod.sellingPriceWD : prod.sellingPrice ?? '');
    setCostPrice(prod.costPrice ?? '');
    setGstPercent(prod.gstPercent ?? 0);
    setStock(isEditing ? (prod.stock ?? '') : '');
    setBatchNo(prod.batchNo || '');
    setExpiryDate(isEditing ? (prod.expiryDate || '') : '');
    setExpiryNA(false);
    setHsnCode(
      prod.hsnCode || ((prod.category || '').toLowerCase().includes('pesti') ? '3808' : '3105')
    );
    if (prod.description) {
      setDescription(prod.description);
    } else {
      setDescription('');
    }
    setIsDropdownOpen(false);
  };

  // Handle user explicitly confirming a new product from the combobox
  const handleConfirmNewProduct = () => {
    setIsDropdownOpen(false);
    if (existingProducts.some((p) => p.barcode === barcode) || !barcode) {
      setBarcode(generateUniqueBarcode(existingProducts));
    }
  };

  // Handle category change or re-select:
  // "if product category is change or re-select then product name, bar code will gain be empty and refresh"
  const handleCategorySelect = (newCat: string) => {
    setCategory(newCat);
    setIsCategoryDropdownOpen(false);

    // Empty and refresh product name
    setName('');
    setIsDropdownOpen(false);

    // Empty and refresh barcode
    setBarcode('');

    // Empty and refresh entire portion: unit, stock, prices, batch, expiry, description
    setStock('');
    setSellingPrice('');
    setCostPrice('');
    setGstPercent(0);
    setBatchNo('');
    setExpiryDate('');
    setExpiryNA(false);
    setDescription('');
    setUnit('KG');

    setCategoryFeedback(`Category "${newCat}" active · All fields refreshed & emptied`);
    setTimeout(() => setCategoryFeedback(null), 3000);
  };

  // Auto-Generate Unique Barcode helper (for new product)
  const handleGenerateBarcode = () => {
    const unique = generateUniqueBarcode(existingProducts);
    setBarcode(unique);
  };

  // Add new Category from modal
  const handleApplyNewCategory = () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    if (onAddNewCategory) {
      onAddNewCategory(trimmed);
    }
    setCategory(trimmed);
    setIsAddingNewCategory(false);
    setNewCategoryInput('');

    // Empty and refresh product name, barcode, and entire inventory/price portion
    setName('');
    setIsDropdownOpen(false);
    setBarcode('');
    setStock('');
    setSellingPrice('');
    setCostPrice('');
    setBatchNo('');
    setExpiryDate('');
    setExpiryNA(false);
    setDescription('');
    setUnit('KG');

    setCategoryFeedback(`Created & selected "${trimmed}" · Fields refreshed`);
    setTimeout(() => setCategoryFeedback(null), 3000);
  };

  // Rename selected Category from modal
  const handleApplyRenameCategory = () => {
    const trimmed = renameCategoryInput.trim();
    if (!trimmed || trimmed === category) {
      setIsRenamingCategory(false);
      return;
    }
    if (onRenameCategory) {
      onRenameCategory(category, trimmed);
    }
    setCategory(trimmed);
    setIsRenamingCategory(false);
    setRenameCategoryInput('');
    setCategoryFeedback(`Renamed to "${trimmed}"`);
    setTimeout(() => setCategoryFeedback(null), 3000);
  };

  // Execute the final save (either directly for Bank/Cash/Advance or after Sundry Creditor reconfirmation)
  const executeFinalSave = () => {
    if (!isFormComplete) return;

    const resolvedSupplierId = supplierId && supplierId !== '__NA__' ? supplierId : undefined;
    const matchedSupplier = resolvedSupplierId ? suppliers.find((s) => s.id === resolvedSupplierId) : undefined;
    const resolvedExpiryDate = expiryNA ? '' : expiryDate.trim();
    const effectiveIsManualGst = effectiveManualGstPaid !== undefined;
    const resolvedManualGstReason = effectiveIsManualGst
      ? gstAdjustmentReason.trim() || 'Supplier invoice GST match'
      : undefined;

    const purchaseMeta: NewProductPurchaseMeta = {
      purchaseDate: purchaseDate.trim() || todayIst,
      supplierId: resolvedSupplierId,
      supplierName: matchedSupplier?.name || undefined,
      supplierInvoiceNo: supplierInvoiceNo.trim() || undefined,
      paymentStatus,
      supplierNote: supplierNote.trim() || undefined,
      commissionType: commissionAmount > 0 ? commissionType : 'NONE',
      commissionPercent: commissionAmount > 0 ? commissionPercent : 0,
      commissionAmount: commissionAmount > 0 ? commissionAmount : 0,
      commissionMode: commissionAmount > 0 ? commissionMode : 'DEDUCT_BILL',
      commissionNote: commissionAmount > 0 ? commissionNote.trim() || undefined : undefined,
      netPayableAmount,
      isManualGst: effectiveIsManualGst,
      manualGstAmount: effectiveManualGstPaid,
      gstAdjustmentReason: resolvedManualGstReason,
    };

    if (!isEditing && matchedExistingProduct && onFillExistingProduct) {
      const qtyToAdd = stock === '' ? 0 : Number(stock);
      if (qtyToAdd <= 0) return;
      onFillExistingProduct(matchedExistingProduct, qtyToAdd, {
        purchaseDate: purchaseMeta.purchaseDate,
        purchasePrice: numPurchasePrice,
        gstPercent: numGstPercent,
        baseAmountOverride: purchaseMeta.baseAmountOverride,
        isManualGst: purchaseMeta.isManualGst,
        manualGstAmount: purchaseMeta.manualGstAmount,
        gstAdjustmentReason: purchaseMeta.gstAdjustmentReason,
        batchNo: batchNo.trim() || matchedExistingProduct.batchNo,
        expiryDate: resolvedExpiryDate,
        unit: unit || matchedExistingProduct.unit,
        minStockLevel: matchedExistingProduct.minStockLevel ?? 0,
        sellingPriceWD: numSellingPrice > 0 ? numSellingPrice : matchedExistingProduct.sellingPriceWD,
        sellingPriceWithGst: calculatedSellingPriceWT > 0 ? calculatedSellingPriceWT : matchedExistingProduct.sellingPriceWithGst,
        sellingPrice:
          calculatedSellingPriceWT > 0
            ? calculatedSellingPriceWT
            : numSellingPrice > 0
            ? numSellingPrice
            : matchedExistingProduct.sellingPrice,
        hsnCode: hsnCode.trim() || matchedExistingProduct.hsnCode || '3105',
        supplierId: purchaseMeta.supplierId,
        supplierName: purchaseMeta.supplierName,
        supplierInvoiceNo: purchaseMeta.supplierInvoiceNo,
        paymentStatus: purchaseMeta.paymentStatus,
        supplierNote: purchaseMeta.supplierNote,
        commissionType: purchaseMeta.commissionType,
        commissionPercent: purchaseMeta.commissionPercent,
        commissionAmount: purchaseMeta.commissionAmount,
        commissionMode: purchaseMeta.commissionMode,
        commissionNote: purchaseMeta.commissionNote,
        netPayableAmount: purchaseMeta.netPayableAmount,
      });
      setShowCreditConfirm(false);
      onClose();
      return;
    }

    // Resolve barcode: use current barcode or auto-generate if empty
    const finalBarcode = barcode.trim() || generateUniqueBarcode(existingProducts);

    const productPayload: Omit<Product, 'id'> = {
      name: name.trim(),
      category: category.trim(),
      barcode: finalBarcode,
      unit: unit || 'KG',
      sellingPrice: calculatedSellingPriceWT > 0 ? calculatedSellingPriceWT : numSellingPrice,
      sellingPriceWD: numSellingPrice,
      costPrice: numPurchasePrice,
      gstPercent: numGstPercent,
      sellingPriceWithGst: calculatedSellingPriceWT,
      stock: isEditing && productToEdit ? productToEdit.stock : stock === '' ? 0 : Number(stock),
      minStockLevel: isEditing && productToEdit ? (productToEdit.minStockLevel ?? 0) : 0,
      batchNo: batchNo.trim() || `B-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      expiryDate: resolvedExpiryDate,
      hsnCode: hsnCode.trim() || (category.toLowerCase().includes('pesti') ? '3808' : '3105'),
      image: '',
      description: description.trim(),
    };

    onSaveProduct(
      productPayload,
      productToEdit ? productToEdit.id : undefined,
      isPurchaseFlow ? purchaseMeta : undefined
    );
    setShowCreditConfirm(false);
    onClose();
  };

  // Form submission — asks for explicit reconfirmation if Sundry Creditor (On Credit) is selected,
  // or Cash Drawer Top-Up confirmation if Cash payment exceeds Cash Available in Drawer
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormComplete) return;

    if (isPurchaseFlow && paymentStatus === 'CREDIT') {
      setShowCreditConfirm(true);
      return;
    }

    if (isPurchaseFlow && paymentStatus === 'CASH' && netPayableAmount > 0) {
      const resolvedSup = supplierId && supplierId !== '__NA__'
        ? suppliers.find((s) => s.id === supplierId)
        : undefined;
      const ok = await confirmCashPayment({
        amount: netPayableAmount,
        date: purchaseDate.trim() || todayIst,
        purpose: `Cash purchase of ${name.trim() || 'product'}`,
        payee: resolvedSup?.name || 'Supplier Cash Purchase',
      });
      if (!ok) return;
    }

    executeFinalSave();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3 overflow-y-auto">
      <div
        className={`bg-white rounded-xl w-[96vw] shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[95vh] flex flex-col ${
          isEditing ? 'max-w-5xl' : 'max-w-6xl'
        }`}
      >
        {/* Compact Header */}
        <div className="px-4 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 flex-shrink-0">
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2">
            <h3 className="font-bold text-sm flex items-center gap-1.5 leading-tight">
              {isEditing ? (
                <>
                  <Edit3 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Edit Product &amp; Stock Details</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Add New Product to Society Catalog</span>
                </>
              )}
            </h3>
            <p className="text-[10.5px] text-slate-400 truncate">
              Select category to view existing products, auto-assign barcodes, and configure inventory
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="group flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-[11px] font-bold border border-slate-700 hover:border-rose-500 transition-all shadow-sm active:scale-95 cursor-pointer shrink-0"
            title="Close Window (or press Esc key)"
          >
            <X className="w-3.5 h-3.5 text-rose-400 group-hover:text-white transition-colors" />
            <span>Close</span>
          </button>
        </div>

        {/* Compact Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-3 space-y-2.5 overflow-y-auto flex-1">
          {/* TOP BAR: Category (5 cols) + Product Name (7 cols) side-by-side */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
              {/* STEP 1: Product Category */}
              <div className="md:col-span-5 space-y-1">
                <div className="flex items-center justify-between gap-1 flex-wrap">
                  <label className="text-[10.5px] font-bold text-slate-700 flex items-center gap-1">
                    <span>Product Category *</span>
                    <span className="text-[9.5px] text-slate-400 font-normal">
                      ({categoryProducts.length} stored)
                    </span>
                  </label>
                  {!isAddingNewCategory && !isRenamingCategory && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCategorySelect(category)}
                        className="text-[9.5px] font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 px-1.5 py-[1px] rounded border border-slate-300 flex items-center gap-0.5 transition-colors cursor-pointer"
                        title="Re-select category and refresh product name and barcode to empty"
                      >
                        <RotateCcw className="w-2.5 h-2.5 text-slate-500" />
                        <span>Refresh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenameCategoryInput(category);
                          setIsRenamingCategory(true);
                          setIsAddingNewCategory(false);
                        }}
                        className="text-[9.5px] font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 px-1.5 py-[1px] rounded border border-slate-300 flex items-center gap-0.5 transition-colors cursor-pointer"
                        title="Rename this category"
                      >
                        <Edit3 className="w-2.5 h-2.5 text-slate-500" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewCategoryInput('');
                          setIsAddingNewCategory(true);
                          setIsRenamingCategory(false);
                        }}
                        className="text-[9.5px] font-semibold text-emerald-700 hover:text-emerald-800 bg-white hover:bg-emerald-50 px-1.5 py-[1px] rounded border border-emerald-300 flex items-center gap-0.5 transition-colors cursor-pointer"
                        title="Create a new custom category"
                      >
                        <Plus className="w-2.5 h-2.5 text-emerald-600" />
                        <span>New</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Category Dropdown */}
                {!isAddingNewCategory && !isRenamingCategory && (
                  <div ref={categoryDropdownRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                      className="w-full px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-300 rounded-md text-slate-800 text-left flex items-center justify-between hover:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer"
                      title="Click to change or re-select category"
                      aria-label="Toggle category selection dropdown"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0"></span>
                        <span className="truncate font-bold">{category}</span>
                      </span>
                      <span className="flex items-center gap-1 text-slate-500 pl-1.5 flex-shrink-0">
                        <span className="text-[9.5px] text-slate-400 hidden sm:inline">Change</span>
                        {isCategoryDropdownOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-600" />
                        )}
                      </span>
                    </button>

                    {isCategoryDropdownOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg shadow-2xl border border-slate-200 z-50 max-h-56 overflow-y-auto divide-y divide-slate-100 animate-fadeIn">
                        <div className="px-2.5 py-1.5 bg-slate-50 flex items-center justify-between text-[10.5px] font-bold text-slate-700 sticky top-0 z-10 border-b border-slate-200">
                          <span>Select Category</span>
                          <button
                            type="button"
                            onClick={() => setIsCategoryDropdownOpen(false)}
                            className="text-slate-400 hover:text-slate-700 text-xs px-1 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                        <div className="p-1 space-y-0.5">
                          {categories.map((c) => {
                            const isSelected = (c || '').toLowerCase() === (category || '').toLowerCase();
                            const count = existingProducts.filter(
                              (p) => (p.category || '').trim().toLowerCase() === (c || '').trim().toLowerCase()
                            ).length;
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() => handleCategorySelect(c)}
                                className={`w-full text-left px-2.5 py-1.5 rounded-md flex items-center justify-between text-[11px] transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-emerald-50 font-bold text-emerald-900 border border-emerald-200'
                                    : 'text-slate-800 hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="truncate">{c}</span>
                                  {isSelected && (
                                    <span className="text-[9px] font-bold text-emerald-700 bg-white px-1 py-[1px] rounded border border-emerald-200">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] font-mono-code text-slate-500 shrink-0">
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Add Category */}
                {isAddingNewCategory && (
                  <div className="p-1.5 bg-emerald-50/80 border border-emerald-200 rounded-md flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="New category name..."
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-emerald-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleApplyNewCategory}
                      disabled={!newCategoryInput.trim()}
                      className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-[10.5px] font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddingNewCategory(false)}
                      className="px-1.5 py-1 text-[10.5px] text-slate-600 hover:text-slate-800 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Inline Rename Category */}
                {isRenamingCategory && (
                  <div className="p-1.5 bg-amber-50/80 border border-amber-200 rounded-md flex items-center gap-1.5">
                    <input
                      type="text"
                      value={renameCategoryInput}
                      onChange={(e) => setRenameCategoryInput(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-amber-300 rounded focus:outline-none focus:ring-2 focus:ring-amber-500 font-semibold"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleApplyRenameCategory}
                      disabled={!renameCategoryInput.trim()}
                      className="px-2 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded text-[10.5px] font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRenamingCategory(false)}
                      className="px-1.5 py-1 text-[10.5px] text-slate-600 hover:text-slate-800 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              {/* STEP 2: Product Name with Searchable Dropdown */}
              <div ref={dropdownRef} className="md:col-span-7 relative space-y-1">
                <div className="flex items-center justify-between gap-1 flex-wrap">
                  <label className="text-[10.5px] font-bold text-slate-700 flex items-center gap-1.5">
                    <span>Product Name *</span>
                    {matchedExistingProduct ? (
                      <span className="text-[9.5px] font-bold text-blue-700 bg-blue-50 px-1.5 py-[1px] rounded border border-blue-200 flex items-center gap-0.5">
                        <Check className="w-2.5 h-2.5 text-blue-600" />
                        <span>Existing · Same Barcode Linked</span>
                      </span>
                    ) : name.trim() ? (
                      <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-[1px] rounded border border-emerald-200 flex items-center gap-0.5">
                        <Zap className="w-2.5 h-2.5 text-emerald-600" />
                        <span>New · Auto Barcode Assigned</span>
                      </span>
                    ) : null}
                  </label>
                  <span className="text-[9.5px] text-slate-500">
                    In <strong className="text-slate-700">"{category}"</strong>
                  </span>
                </div>

                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="Click dropdown arrow or type product name..."
                    value={name}
                    onChange={(e) => handleNameInputChange(e.target.value)}
                    onFocus={() => setIsDropdownOpen(true)}
                    className={`w-full pl-2.5 pr-9 py-1.5 text-[11px] border rounded-md focus:outline-none transition-all font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 ${
                      matchedExistingProduct
                        ? 'border-blue-400 bg-blue-50/20 focus:ring-2 focus:ring-blue-500'
                        : 'border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500'
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors flex items-center justify-center cursor-pointer"
                    title="Browse existing products in this category"
                    aria-label="Toggle existing product dropdown"
                  >
                    {isDropdownOpen ? (
                      <ChevronUp className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-600" />
                    )}
                  </button>
                </div>

                {/* Searchable Dropdown List of Existing Products in this Category */}
                {isDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg shadow-2xl border border-slate-200 z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 animate-fadeIn">
                    <div className="px-2.5 py-1.5 bg-slate-50 flex items-center justify-between text-[10.5px] font-bold text-slate-700 sticky top-0 z-10 border-b border-slate-200">
                      <div className="flex items-center gap-1.5">
                        <span>Stored in "{category}"</span>
                        <span className="text-[9.5px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-[1px] rounded-full border border-emerald-200">
                          {filteredDropdownProducts.length} items
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {filteredDropdownProducts.length < categoryProducts.length && (
                          <button
                            type="button"
                            onClick={() => {
                              setName('');
                              setBarcode('');
                            }}
                            className="text-[10px] font-semibold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                          >
                            Show All ({categoryProducts.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsDropdownOpen(false)}
                          className="text-slate-400 hover:text-slate-700 text-[11px] px-1 cursor-pointer"
                        >
                          Close ✕
                        </button>
                      </div>
                    </div>

                    {categoryProducts.length === 0 ? (
                      <div className="p-3 text-center text-[11px] text-slate-500">
                        <p className="font-semibold text-slate-700">No stored products yet under "{category}".</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Type any product name above to auto-generate a unique barcode.
                        </p>
                      </div>
                    ) : filteredDropdownProducts.length === 0 ? (
                      <div className="p-2.5 text-center text-[11px] text-slate-600 space-y-1.5">
                        <div>No existing product named "{name}" found in this category.</div>
                        <button
                          type="button"
                          onClick={handleConfirmNewProduct}
                          className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-md border border-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Create New Product: "{name}"</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-1 space-y-0.5">
                        {filteredDropdownProducts.map((p) => {
                          const isSelected = (p.name || '').trim().toLowerCase() === (name || '').trim().toLowerCase();
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleSelectProduct(p)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 border border-blue-200 text-blue-950 font-bold'
                                  : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-6 h-6 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                                  <Package className="w-3 h-3" />
                                </div>
                                <div className="truncate">
                                  <div className="text-[11px] font-bold truncate flex items-center gap-1">
                                    <span>{p.name}</span>
                                    {isSelected && (
                                      <span className="text-[8.5px] font-bold text-blue-700 bg-blue-100 px-1 py-[1px] rounded border border-blue-200">
                                        Selected
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[9.5px] text-slate-500 font-mono-code">
                                    #{p.barcode} · Stock: {p.stock} {p.unit}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right flex-shrink-0 text-[11px] font-bold text-emerald-700 font-mono-code">
                                ₹{p.sellingPrice}
                                <span className="text-[9.5px] text-slate-400 font-normal">/{p.unit}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {categoryFeedback && (
              <p className="text-[10px] text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle className="w-3 h-3 text-emerald-600" />
                <span>{categoryFeedback}</span>
              </p>
            )}
          </div>

          {/* Progressive Lock Hint — Stage 1 */}
          {!isBelowOptionsActive && (
            <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-semibold flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-amber-600 shrink-0" />
              <span>
                Select a <strong>Product Category</strong> and enter or select a <strong>Product Name</strong> above to activate Barcode, Unit, Stock, Pricing &amp; GST options.
              </span>
            </div>
          )}

          {/* MAIN CONTENT GRID: 2-column in Add/Purchase Mode, Single Compact Wide Flow in Edit Mode */}
          <div
            className={
              isPurchaseFlow
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start'
                : 'space-y-2.5'
            }
          >
            {/* PRIMARY COLUMN (Left 7 cols in Add Mode, Full Width in Edit Mode) */}
            <div className={isPurchaseFlow ? 'lg:col-span-7 space-y-2' : 'space-y-2.5'}>
              {/* STAGE 2: Barcode + Unit / Stock */}
              <fieldset
                disabled={!isBelowOptionsActive}
                className={`border-0 p-0 m-0 min-w-0 space-y-2 transition-opacity duration-200 ${
                  !isBelowOptionsActive ? 'opacity-45 pointer-events-none select-none' : ''
                }`}
              >
                <div className={isEditing ? 'grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch' : 'space-y-2'}>
                  {/* Barcode Box */}
                  <div
                    className={`p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1 ${
                      isEditing ? 'md:col-span-5' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <label className="text-[10px] font-bold text-slate-700 flex items-center gap-1">
                        <Lock className="w-3 h-3 text-slate-500" />
                        <span>Barcode (Auto-Assigned) *</span>
                      </label>
                      {matchedExistingProduct ? (
                        <span className="text-[9px] font-bold text-blue-700 bg-blue-100/70 px-1.5 py-[1px] rounded border border-blue-200">
                          Linked Existing
                        </span>
                      ) : barcode ? (
                        <button
                          type="button"
                          onClick={handleGenerateBarcode}
                          className="text-[9.5px] font-bold text-emerald-700 hover:text-emerald-800 bg-white hover:bg-emerald-50 px-1.5 py-[1px] rounded border border-emerald-300 flex items-center gap-0.5 cursor-pointer"
                          title="Regenerate a different unique 12-digit barcode"
                        >
                          <Zap className="w-2.5 h-2.5 text-emerald-600" />
                          <span>Regenerate</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleGenerateBarcode}
                          className="text-[9.5px] font-bold text-emerald-700 hover:text-emerald-800 bg-white hover:bg-emerald-50 px-1.5 py-[1px] rounded border border-emerald-300 flex items-center gap-0.5 cursor-pointer"
                          title="Generate a unique 12-digit barcode now"
                        >
                          <Zap className="w-2.5 h-2.5 text-emerald-600" />
                          <span>Auto-Generate</span>
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        value={barcode}
                        placeholder="Auto-assigned on product name..."
                        readOnly
                        tabIndex={-1}
                        className="w-full px-2.5 py-1 pr-20 text-[11px] font-mono-code font-bold rounded-md bg-slate-100 text-slate-800 border border-slate-300 cursor-not-allowed select-all focus:outline-none placeholder:text-slate-400 placeholder:font-normal"
                        title="Barcode number is automatically generated/linked and cannot be typed manually"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 text-[9.5px] font-semibold text-slate-500 pointer-events-none">
                        <Lock className="w-2.5 h-2.5 text-slate-400" />
                        <span>Locked</span>
                      </span>
                    </div>

                    {isConflictingDuplicate && (
                      <div className="p-2 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[10.5px] flex items-center justify-between gap-2">
                        <span className="font-bold">
                          Duplicate barcode ({duplicateCheck.duplicateProduct?.name})
                        </span>
                        <button
                          type="button"
                          onClick={handleGenerateBarcode}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[10px] shrink-0 cursor-pointer"
                        >
                          Fix Now
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Unit & Stock */}
                  <div
                    className={`p-2 rounded-lg bg-slate-50/70 border border-slate-200 grid grid-cols-2 gap-2 ${
                      isEditing ? 'md:col-span-7' : ''
                    }`}
                  >
                    <div>
                      <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                        Unit Type *
                      </label>
                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value as UnitType)}
                        className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold bg-white text-slate-800"
                        required
                      >
                        <option value="0">0 (Select unit)</option>
                        <option value="KG">KG (Kilogram)</option>
                        <option value="GM">GM (Gram)</option>
                        <option value="LTR">LTR (Litre)</option>
                        <option value="ML">ML (Millilitre)</option>
                        <option value="PKT">PKT (Packet)</option>
                        <option value="PCS">PCS (Pieces)</option>
                        <option value="JAR">JAR (Jar)</option>
                        <option value="BASTA">BASTA (Basta)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-700 block mb-0.5 truncate">
                        {isEditing
                          ? 'Available Stock (Locked)'
                          : matchedExistingProduct
                          ? 'Qty to Add / Fill *'
                          : 'Initial Stock *'}
                      </label>
                      {isEditing ? (
                        <div>
                          <div className="w-full px-2 py-1 text-[11px] border border-slate-200 bg-slate-100 rounded-md font-mono-code font-bold text-slate-600 flex items-center justify-between gap-1 select-none cursor-not-allowed">
                            <span className="truncate">
                              {productToEdit ? productToEdit.stock : stock}{' '}
                              <span className="font-sans font-semibold text-slate-500">{unit}</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-sans font-bold text-slate-500 bg-white px-1 py-[1px] rounded border border-slate-200 shrink-0">
                              <Lock className="w-2.5 h-2.5" />
                              Locked
                            </span>
                          </div>
                          <span className="text-[9px] text-slate-400 block mt-0.5 truncate">
                            Use Fill Stock (+) to add stock
                          </span>
                        </div>
                      ) : (
                        <>
                          <input
                            type="number"
                            step="0.5"
                            min="0.001"
                            placeholder={matchedExistingProduct ? 'e.g. 25' : 'e.g. 50'}
                            value={stock}
                            onChange={(e) => setStock(e.target.value === '' ? '' : parseFloat(e.target.value))}
                            className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 font-mono-code font-bold placeholder:text-slate-400 placeholder:font-normal ${
                              matchedExistingProduct
                                ? 'border-teal-400 bg-teal-50/40 focus:ring-teal-500'
                                : 'border-slate-300 bg-white focus:ring-emerald-500'
                            }`}
                            required
                          />
                          {matchedExistingProduct && (
                            <span className="text-[9.5px] font-mono-code font-bold text-teal-700 block mt-0.5 truncate">
                              {matchedExistingProduct.stock} →{' '}
                              {(matchedExistingProduct.stock + Number(stock || 0)).toFixed(2).replace(/\.00$/, '')}{' '}
                              {matchedExistingProduct.unit}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </fieldset>

              {/* Progressive Lock Hint — Stage 2 */}
              {isBelowOptionsActive && !isPricingStageActive && (
                <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-semibold flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>
                    Fill <strong>Unit Type</strong> and{' '}
                    <strong>{matchedExistingProduct ? 'Qty to Add / Fill' : 'Initial Stock'}</strong> above to unlock{' '}
                    <strong>Pricing &amp; GST</strong>.
                  </span>
                </div>
              )}

              {/* STAGE 3: Pricing & GST Configuration + Manual Total GST Paid */}
              <fieldset
                disabled={!isPricingStageActive}
                className={`border-0 p-0 m-0 min-w-0 space-y-2 transition-opacity duration-200 ${
                  isBelowOptionsActive && !isPricingStageActive
                    ? 'opacity-45 pointer-events-none select-none'
                    : !isBelowOptionsActive
                    ? 'opacity-45 pointer-events-none select-none'
                    : ''
                }`}
              >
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

                  {/* 4 Compact Pricing & GST Fields In One Line */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label
                        className="text-[10px] font-bold text-slate-700 block mb-0.5 truncate"
                        title="Purchase Price-WD GST (Without GST) (₹)"
                      >
                        Purchase-WD GST (₹) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={costPrice}
                        onChange={(e) => setCostPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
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
                          : numPurchasePrice > 0
                          ? `WT: ₹${calculatedPurchasePriceWT.toFixed(2)}`
                          : 'Without GST'}
                      </span>
                    </div>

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
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                        className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none font-mono-code font-bold transition-colors ${
                          isPurchasePriceHigher
                            ? 'bg-red-50 text-red-900 border-red-400 focus:ring-1 focus:ring-red-400'
                            : 'bg-white border-slate-300 text-emerald-800 focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400'
                        }`}
                        required
                      />
                      <span className="text-[9px] text-slate-400 block mt-0.5 truncate">Without GST</span>
                    </div>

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
                          onChange={(e) => setGstPercent(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full px-2 py-1 pr-5 text-[11px] border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono-code font-bold bg-white text-slate-800 placeholder:text-slate-400"
                          required
                        />
                        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-slate-400 pointer-events-none">
                          %
                        </span>
                      </div>
                      <span className="text-[9px] text-slate-400 block mt-0.5 truncate">Tax rate</span>
                    </div>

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
                        title={`Base ₹${numSellingPrice.toFixed(2)} + GST ₹${gstAmountOnSelling.toFixed(2)}`}
                      >
                        With GST
                      </span>
                    </div>
                  </div>

                  {/* Slim Purchase & Selling CGST/SGST Strips */}
                  <div className="space-y-1">
                    {costPrice !== '' && numPurchasePrice > 0 && (
                      <div className="text-center py-1 px-2 rounded-md bg-slate-100/90 border border-slate-300/80">
                        <p className="text-[10.5px] font-semibold text-slate-800 font-mono-code inline-flex flex-wrap items-center justify-center gap-x-2">
                          <span>
                            <strong className="text-slate-600">Buy Base:</strong> ₹{numPurchasePrice.toFixed(2)}
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-amber-700">CGST:</strong> {halfGstDisplay}%
                            {numGstPercent > 0 ? ` (₹${purchaseUnitCgst.toFixed(2)})` : ''}
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-amber-700">SGST:</strong> {halfGstDisplay}%
                            {numGstPercent > 0 ? ` (₹${purchaseUnitSgst.toFixed(2)})` : ''}
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-slate-700">WT:</strong>{' '}
                            <span className="font-extrabold">₹{calculatedPurchasePriceWT.toFixed(2)}</span>
                          </span>
                        </p>
                      </div>
                    )}

                    <div className="text-center py-1 px-2 rounded-md bg-emerald-50/90 border border-emerald-200/90">
                      <p className="text-[10.5px] font-semibold text-slate-800 font-mono-code inline-flex flex-wrap items-center justify-center gap-x-2">
                        <span>
                          <strong className="text-slate-600">Selling Base:</strong> ₹{numSellingPrice.toFixed(2)}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-emerald-700">CGST:</strong> {halfGstDisplay}%
                          {numGstPercent > 0 ? ` (₹${cgstAmount.toFixed(2)})` : ''}
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-emerald-700">SGST:</strong> {halfGstDisplay}%
                          {numGstPercent > 0 ? ` (₹${sgstAmount.toFixed(2)})` : ''}
                        </span>
                      </p>
                    </div>
                  </div>

                  {isPurchasePriceHigher && (
                    <div className="bg-red-50 border border-red-200 text-red-800 px-2.5 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1.5">
                      <span>⚠️</span>
                      <span>
                        Purchase Price-WD GST (₹{numPurchasePrice.toFixed(2)}) exceeds Selling Price-WD GST (₹
                        {numSellingPrice.toFixed(2)}).
                      </span>
                    </div>
                  )}
                </div>

                {/* Manual Total GST Paid Input (Purchase Only) */}
                {isPurchaseFlow && (
                  <div className="p-2.5 rounded-lg bg-amber-50/90 border border-amber-300 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10.5px] font-extrabold text-amber-950">
                        Total GST Paid (Manual Entry — As Per Supplier Invoice)
                      </span>
                      {qtyToPurchase > 0 && numPurchasePrice > 0 && (
                        <button
                          type="button"
                          onClick={() => setManualGstInput(autoPurchaseGstAmt.toFixed(2))}
                          className="text-[10px] font-mono-code font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                        >
                          Ref @ {numGstPercent}%: ₹{autoPurchaseGstAmt.toFixed(2)}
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
                          onChange={(e) => setManualGstInput(e.target.value)}
                          placeholder={
                            qtyToPurchase > 0 && numPurchasePrice > 0
                              ? `e.g. ${autoPurchaseGstAmt.toFixed(2)} (optional)`
                              : 'Leave blank for auto GST'
                          }
                          className={`w-full px-2.5 py-1 text-[11px] rounded-md bg-white border font-mono-code font-extrabold text-amber-950 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                            !isManualGstValid ? 'border-rose-500 bg-rose-50/40' : 'border-amber-400'
                          }`}
                        />
                        <span className="text-[9.5px] font-mono-code text-amber-900 block mt-0.5 truncate">
                          {effectiveManualGstPaid !== undefined
                            ? `ITC → C: ₹${purchaseCgstAmt.toFixed(2)} · S: ₹${purchaseSgstAmt.toFixed(2)}${
                                qtyToPurchase > 0 && numPurchasePrice > 0 && Math.abs(purchaseGstVariance) >= 0.005
                                  ? ` (${purchaseGstVariance > 0 ? '+' : ''}₹${purchaseGstVariance.toFixed(2)})`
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
                )}
              </fieldset>

              {/* Progressive Lock Hint — Stage 3 */}
              {isPricingStageActive && !isComplianceStageActive && (
                <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-semibold flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>
                    Fill <strong>Purchase Price</strong>, <strong>Selling Price</strong>, and <strong>GST %</strong> above to unlock{' '}
                    <strong>HSN / SAC, Batch &amp; Expiry</strong>.
                  </span>
                </div>
              )}

              {/* STAGE 4: HSN/SAC Code, Batch & Expiry */}
              <fieldset
                disabled={!isComplianceStageActive}
                className={`border-0 p-0 m-0 min-w-0 transition-opacity duration-200 ${
                  !isComplianceStageActive ? 'opacity-45 pointer-events-none select-none' : ''
                }`}
              >
                <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label className="text-[10px] font-bold text-slate-700">HSN / SAC Code *</label>
                      <button
                        type="button"
                        onClick={() => setHsnCode('NA')}
                        className="text-[9px] font-bold px-1.5 py-[1px] rounded border border-slate-300 bg-white hover:bg-slate-200 text-slate-700 cursor-pointer"
                        title="Fill NA if not applicable"
                      >
                        NA
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="3105 / 3808 or NA"
                      value={hsnCode}
                      onChange={(e) => setHsnCode(e.target.value)}
                      className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono-code font-bold text-slate-800 placeholder:text-slate-400 ${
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
                        title="Fill NA if no batch number"
                      >
                        NA
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="B-2026 / NA"
                      value={batchNo}
                      onChange={(e) => setBatchNo(e.target.value)}
                      className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono-code text-slate-700 placeholder:text-slate-400 ${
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
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-slate-300 bg-white hover:bg-slate-200 text-slate-700'
                        }`}
                        title={expiryNA ? 'Switch back to date picker' : 'Mark Expiry Date as NA'}
                      >
                        {expiryNA ? 'NA ✓' : 'NA'}
                      </button>
                    </div>
                    {expiryNA ? (
                      <div className="w-full px-2 py-1 text-[11px] border border-emerald-300 bg-emerald-50/70 rounded-md font-mono-code font-bold text-emerald-800 flex items-center justify-between">
                        <span>NA</span>
                        <button
                          type="button"
                          onClick={() => setExpiryNA(false)}
                          className="text-[9.5px] font-sans font-bold text-emerald-700 hover:text-emerald-950 underline cursor-pointer"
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
                        className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 ${
                          !expiryDate.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300 bg-white'
                        }`}
                        required
                      />
                    )}
                  </div>
                </div>
              </fieldset>
            </div>

            {/* RIGHT COLUMN (5 cols, Purchase Flow Only): Purchase Date, Supplier, Settlement, Commission & Summary */}
            {isPurchaseFlow && (
              <div className="lg:col-span-5 space-y-2">
                {isComplianceStageActive && !isSupplierStageActive && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-semibold flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                    <span>
                      Fill <strong>HSN, Batch &amp; Expiry (or NA)</strong> to unlock Supplier &amp; Payment.
                    </span>
                  </div>
                )}

                <fieldset
                  disabled={!isSupplierStageActive}
                  className={`border-0 p-0 m-0 min-w-0 space-y-2 transition-opacity duration-200 ${
                    !isSupplierStageActive ? 'opacity-45 pointer-events-none select-none' : ''
                  }`}
                >
                  <div
                    className={`p-2.5 rounded-lg border space-y-2 transition-colors ${
                      paymentStatus === 'CREDIT'
                        ? 'bg-amber-50/90 border-amber-300'
                        : paymentStatus === 'ADVANCE'
                        ? 'bg-teal-50/80 border-teal-300'
                        : paymentStatus === 'CASH'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-sky-50/70 border-sky-200'
                    }`}
                  >
                    {/* Compact Header + Purchase Date */}
                    <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200/70">
                      <label className="text-[10.5px] font-extrabold text-slate-900 flex items-center gap-1">
                        <Calendar
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isBackdated ? 'text-amber-700' : 'text-emerald-600'
                          }`}
                        />
                        <span>Purchase Date *</span>
                        {isBackdated ? (
                          <span className="px-1 py-[1px] rounded bg-amber-300/80 text-amber-950 text-[8.5px] font-extrabold uppercase">
                            Backdated
                          </span>
                        ) : (
                          <span className="px-1 py-[1px] rounded bg-emerald-100 text-emerald-800 text-[8.5px] font-bold">
                            Today
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="date"
                          value={purchaseDate}
                          max={todayIst}
                          onChange={(e) => setPurchaseDate(e.target.value)}
                          className={`px-2 py-0.5 text-[11px] border rounded-md font-mono-code font-bold focus:outline-none focus:ring-2 ${
                            !purchaseDate.trim()
                              ? 'border-rose-400 bg-rose-50/40 focus:ring-rose-500 text-slate-900'
                              : isBackdated
                              ? 'border-amber-400 bg-white focus:ring-amber-500 text-amber-950'
                              : 'border-slate-300 bg-white focus:ring-emerald-500 text-slate-900'
                          }`}
                          required
                        />
                        {isBackdated && (
                          <button
                            type="button"
                            onClick={() => setPurchaseDate(todayIst)}
                            className="px-1.5 py-0.5 text-[9.5px] font-bold rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 cursor-pointer"
                            title="Reset to today's date"
                          >
                            Today
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Supplier Selector */}
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <label className="text-[10px] font-bold text-slate-700">
                          Supplier / Company * {paymentStatus === 'ADVANCE' ? '(Required)' : '(or NA)'}
                        </label>
                        {onSaveSupplier && (
                          <button
                            type="button"
                            onClick={() => setIsQuickAddSupplierOpen(true)}
                            className="text-[9.5px] font-extrabold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-1.5 py-[1px] rounded border border-blue-200 inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                            title="Register a new supplier directly from Purchase Entry"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            <span>New Supplier</span>
                          </button>
                        )}
                      </div>
                      <select
                        value={supplierId}
                        onChange={(e) => setSupplierId(e.target.value)}
                        className={`w-full px-2 py-1 text-[11px] bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-800 ${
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
                        {activeSuppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.supplierCode ? `[${s.supplierCode}] ` : ''}
                            {s.name}
                            {s.supplierCategory ? ` · ${s.supplierCategory}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Compact Advance & Sundry Creditors Strip */}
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
                          }}
                          className={`w-full px-2 py-1 text-[11px] border rounded-md focus:outline-none focus:ring-2 font-bold ${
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
                            title="Fill NA if no bill / chalan number"
                          >
                            NA
                          </button>
                        </div>
                        <input
                          type="text"
                          placeholder="INV-2026 / NA"
                          value={supplierInvoiceNo}
                          onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                          className={`w-full px-2 py-1 text-[11px] bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono-code text-slate-800 ${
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
                      <div className="px-2 py-1 rounded-md bg-white/90 border border-teal-200 text-[10px] flex items-center gap-1.5">
                        {!selectedSupplierObj ? (
                          <span className="text-rose-700 font-bold flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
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

                    {/* Remarks */}
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <label className="text-[10px] font-bold text-slate-700">
                          Supplier Note / Remarks *
                        </label>
                        <button
                          type="button"
                          onClick={() => setSupplierNote('NA')}
                          className="text-[9px] font-bold px-1.5 py-[1px] rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                          title="Fill NA if no remarks"
                        >
                          NA
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="e.g. NEFT Ref / 30-day credit or NA"
                        value={supplierNote}
                        onChange={(e) => setSupplierNote(e.target.value)}
                        className={`w-full px-2 py-1 text-[11px] bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 ${
                          !supplierNote.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300'
                        }`}
                        required
                      />
                    </div>
                  </div>

                  {/* Compact Company Commission / Dealer Rebate */}
                  <div className="p-2 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label className="text-[10.5px] font-extrabold text-emerald-900 flex items-center gap-1">
                        <Percent className="w-3 h-3 text-emerald-600" />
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
                </fieldset>

                {/* Compact Live Purchase Transaction Summary */}
                <div
                  className={`p-2.5 rounded-lg bg-slate-900 text-white space-y-1.5 border border-slate-800 transition-opacity ${
                    showPurchaseSummary ? 'opacity-100' : 'opacity-65'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] border-b border-slate-800 pb-1.5">
                    <span className="font-bold text-emerald-300 flex items-center gap-1">
                      <Package className="w-3.5 h-3.5" />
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
                      {qtyToPurchase} {unit === '0' ? 'Units' : unit} × ₹{numPurchasePrice.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-code">
                    <div>
                      <span className="text-[9px] text-slate-400 font-sans block">Base (WD GST)</span>
                      <span className="text-xs font-bold text-white">
                        ₹{totalPurchasePriceWD.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 font-sans block">
                        GST Paid ({effectiveManualGstPaid !== undefined ? 'Manual' : `${numGstPercent}%`})
                      </span>
                      <span className="text-xs font-bold text-amber-300">
                        ₹{totalPurchaseGstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[8.5px] text-slate-400 block">
                        C:{purchaseCgstAmt.toFixed(0)} · S:{purchaseSgstAmt.toFixed(0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-emerald-300 font-sans block">Total With GST</span>
                      <span className="text-sm font-black text-emerald-300">
                        ₹{totalPurchaseWithGst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {commissionAmount > 0 && (
                    <div className="pt-1 border-t border-slate-800 flex flex-wrap items-center justify-between gap-1 text-[10.5px] font-mono-code">
                      <span className="text-emerald-300 font-bold">
                        Comm: ₹{commissionAmount.toFixed(2)}
                      </span>
                      <span>
                        <span className="font-sans text-[9.5px] text-slate-400 mr-1">Net Payable:</span>
                        <span className="text-xs font-black text-white">
                          ₹{netPayableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Compact Modal Footer */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
          <div className="min-w-0 max-w-full sm:max-w-[60%]">
            {isConflictingDuplicate ? (
              <span className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Fix conflicting barcode before saving</span>
              </span>
            ) : missingRequiredFields.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold border bg-amber-50 border-amber-300 text-amber-900">
                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                <span className="truncate">
                  Fill required (or NA): {missingRequiredFields.slice(0, 4).join(', ')}
                  {missingRequiredFields.length > 4 ? ` +${missingRequiredFields.length - 4} more` : ''}
                </span>
              </span>
            ) : isPurchaseFlow ? (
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
                <Banknote className="w-3 h-3 shrink-0" />
                <span>
                  {paymentStatus === 'CREDIT'
                    ? 'Mode: ON CREDIT (Sundry Creditors)'
                    : paymentStatus === 'ADVANCE'
                    ? 'Mode: Payment from Advance'
                    : paymentStatus === 'BANK_UPI'
                    ? 'Mode: Bank / NEFT / UPI'
                    : 'Mode: Cash Drawer'}
                </span>
              </span>
            ) : null}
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
                !isFormComplete && missingRequiredFields.length > 0
                  ? `Complete required fields (or enter NA): ${missingRequiredFields.join(', ')}`
                  : undefined
              }
              className={`px-4 py-1.5 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow transition-all cursor-pointer ${
                isPurchaseFlow && paymentStatus === 'CREDIT'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : isPurchaseFlow && paymentStatus === 'ADVANCE'
                  ? 'bg-teal-600 hover:bg-teal-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isEditing ? (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Update Product Details</span>
                </>
              ) : matchedExistingProduct ? (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {paymentStatus === 'CREDIT'
                      ? 'Review Credit Purchase →'
                      : 'Fill Stock & Record Purchase'}
                  </span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {paymentStatus === 'CREDIT'
                      ? 'Review Credit Purchase →'
                      : 'Save Product & Record Purchase'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Sundry Creditor (On Credit) Final Reconfirmation Dialog */}
        {showCreditConfirm && isPurchaseFlow && (
          <div className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border-2 border-amber-400 overflow-hidden">
              <div className="px-5 py-3.5 bg-amber-600 text-white flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0" />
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
                    <span className="font-bold text-slate-900 text-right">{name}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Quantity:</span>
                    <span className="font-mono-code font-bold text-slate-900">
                      +{qtyToPurchase} {unit}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Total Bill (Incl. GST):</span>
                    <span className="font-mono-code font-bold text-slate-900">
                      ₹{totalPurchaseWithGst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                    onClick={executeFinalSave}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold shadow cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Confirm &amp; Save Credit Purchase</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quick Register New Supplier Modal from New Product Purchase Entry */}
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
