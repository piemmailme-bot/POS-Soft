import React, { useState, useMemo, useEffect } from 'react';
import {
  Banknote,
  QrCode,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Printer,
  Download,
  X,
  FileText,
  Calendar,
  Save,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Eye,
  RotateCcw,
} from 'lucide-react';
import {
  SaleTransactionItem,
  SocietyProfile,
  AccountLedgerVoucher,
  PurchaseTransaction,
  GstTaxPaymentRecord,
  ReturnNote,
  DailyDrawerClosing,
  AdminStoreSettings,
} from '../types';
import { getIstDateStr } from '../utils/dateUtils';

interface CashDrawerSummaryProps {
  ledger: SaleTransactionItem[];
  society: SocietyProfile;
  accountVouchers?: AccountLedgerVoucher[];
  purchaseTransactions?: PurchaseTransaction[];
  gstPayments?: GstTaxPaymentRecord[];
  returnNotes?: ReturnNote[];
  drawerClosings?: DailyDrawerClosing[];
  adminSettings?: AdminStoreSettings;
  currentCashierName?: string;
  onAddDrawerClosing?: (closing: DailyDrawerClosing) => Promise<boolean> | void;
  onSaveDrawerClosing?: (closing: DailyDrawerClosing) => Promise<boolean> | void;
  onDeleteDrawerClosing?: (id: string) => Promise<boolean> | void;
  isAdmin?: boolean;
}

const DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1];

const ZERO_COUNTS: { [denom: number]: number } = {
  500: 0,
  200: 0,
  100: 0,
  50: 0,
  20: 0,
  10: 0,
  5: 0,
  2: 0,
  1: 0,
};

export const CashDrawerSummary: React.FC<CashDrawerSummaryProps> = ({
  ledger,
  society,
  accountVouchers = [],
  purchaseTransactions = [],
  gstPayments = [],
  returnNotes = [],
  drawerClosings = [],
  onAddDrawerClosing: propOnAddDrawerClosing,
  onSaveDrawerClosing,
  onDeleteDrawerClosing,
  isAdmin = false,
}) => {
  const onAddDrawerClosing = propOnAddDrawerClosing || onSaveDrawerClosing;
  const todayIso = getIstDateStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [openingFloat, setOpeningFloat] = useState(0);
  const [remarks, setRemarks] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [archiveDateFilter, setArchiveDateFilter] = useState<string>('');
  const [viewingClosing, setViewingClosing] = useState<DailyDrawerClosing | null>(null);
  const pendingLoadClosingRef = React.useRef<DailyDrawerClosing | null>(null);

  const [counts, setCounts] = useState<{ [denom: number]: number }>({ ...ZERO_COUNTS });

  // Start every newly selected date cleanly at 0 unless explicitly loading an archived snapshot
  useEffect(() => {
    if (pendingLoadClosingRef.current && pendingLoadClosingRef.current.closingDate === selectedDate) {
      const target = pendingLoadClosingRef.current;
      pendingLoadClosingRef.current = null;
      setOpeningFloat(Number(target.openingFloat || 0));
      const loadedCounts: { [denom: number]: number } = { ...ZERO_COUNTS };
      const rawDenoms = target.denominations || target.denominationBreakdown || {};
      for (const d of DENOMINATIONS) {
        loadedCounts[d] = Number(rawDenoms[String(d)] ?? rawDenoms[d as unknown as string] ?? 0) || 0;
      }
      setCounts(loadedCounts);
      setRemarks(target.remarks || target.notes || '');
      return;
    }
    setOpeningFloat(0);
    setCounts({ ...ZERO_COUNTS });
  }, [selectedDate]);

  const computeDayFigures = React.useCallback(
    (targetDate: string) => {
      const dayRows = ledger.filter((item) => (item.saleDate || item.date || '').slice(0, 10) === targetDate);
      const invoiceMap = new Map<
        string,
        {
          mode: string;
          grossTotal: number;
          cashPaid?: number;
          upiPaid?: number;
          creditDue?: number;
        }
      >();

      for (const row of dayRows) {
        const invKey = row.invoiceNo || `ROW-${row.saleItemId || row.id}`;
        const existing = invoiceMap.get(invKey);
        if (!existing) {
          invoiceMap.set(invKey, {
            mode: row.paymentMode,
            grossTotal: Number(row.lineTotal || 0),
            cashPaid: row.cashPaid,
            upiPaid: row.upiPaid,
            creditDue: row.creditDue,
          });
        } else {
          existing.grossTotal = Number((existing.grossTotal + Number(row.lineTotal || 0)).toFixed(2));
        }
      }

      let cashSales = 0;
      let upiSales = 0;
      let creditSales = 0;

      for (const inv of invoiceMap.values()) {
        const total = Math.round(inv.grossTotal);
        if (inv.mode === 'CASH') {
          cashSales += total;
        } else if (inv.mode === 'UPI') {
          upiSales += total;
        } else if (inv.mode === 'SPLIT') {
          const c = inv.cashPaid !== undefined ? Number(inv.cashPaid) : Math.round(total / 2);
          const u = inv.upiPaid !== undefined ? Number(inv.upiPaid) : Math.max(0, total - c);
          cashSales += c;
          upiSales += u;
        } else if (inv.mode === 'CREDIT') {
          const c = inv.cashPaid !== undefined ? Number(inv.cashPaid) : 0;
          const cr = inv.creditDue !== undefined ? Number(inv.creditDue) : Math.max(0, total - c);
          cashSales += c;
          creditSales += cr;
        }
      }

      const dayVouchers = accountVouchers.filter(
        (v) => v.voucherDate === targetDate && v.paymentMode === 'CASH'
      );
      const voucherInflows = dayVouchers
        .filter(
          (v) =>
            v.voucherType === 'OTHER_INCOME' ||
            v.voucherType === 'MEMBER_RECEIPT' ||
            v.voucherType === 'CONTRA_BANK_TO_CASH'
        )
        .reduce((s, v) => s + Number(v.amount || 0), 0);

      const voucherOutflows = dayVouchers
        .filter(
          (v) =>
            v.voucherType === 'EXPENSE' ||
            v.voucherType === 'SUPPLIER_PAYMENT' ||
            v.voucherType === 'CONTRA_CASH_TO_BANK'
        )
        .reduce((s, v) => s + Number(v.amount || 0), 0);

      const cashPurchases = purchaseTransactions
        .filter(
          (tx) =>
            (tx.purchaseDate || '').slice(0, 10) === targetDate &&
            tx.paymentStatus === 'CASH'
        )
        .reduce((s, tx) => s + Number(tx.totalAmount || 0), 0);

      const cashGstChallans = gstPayments
        .filter((p) => p.paymentDate === targetDate && (p.paymentSource || p.paymentMode) === 'CASH')
        .reduce((s, p) => s + Number(p.totalPaid || 0), 0);

      const cashSaleRefunds = returnNotes
        .filter(
          (n) =>
            (n.noteDate || n.returnDate || '').slice(0, 10) === targetDate &&
            n.noteType === 'CREDIT_NOTE' &&
            (n.settlementMode || n.refundMode) === 'CASH'
        )
        .reduce((s, n) => s + Number(n.totalAmount || 0), 0);

      return {
        cashSales: Number(cashSales.toFixed(2)),
        upiSales: Number(upiSales.toFixed(2)),
        creditSales: Number(creditSales.toFixed(2)),
        invoiceCount: invoiceMap.size,
        inflows: Number(voucherInflows.toFixed(2)),
        outflows: Number(
          (voucherOutflows + cashPurchases + cashGstChallans + cashSaleRefunds).toFixed(2)
        ),
      };
    },
    [ledger, accountVouchers, purchaseTransactions, gstPayments, returnNotes]
  );

  const selectedDayFigures = useMemo(
    () => computeDayFigures(selectedDate),
    [computeDayFigures, selectedDate]
  );

  const daySalesSummary = {
    cashSales: selectedDayFigures.cashSales,
    upiSales: selectedDayFigures.upiSales,
    creditSales: selectedDayFigures.creditSales,
    invoiceCount: selectedDayFigures.invoiceCount,
  };
  const dayCashFlows = {
    inflows: selectedDayFigures.inflows,
    outflows: selectedDayFigures.outflows,
  };

  const resolveArchivedClosing = React.useCallback(
    (c: DailyDrawerClosing) => {
      const storedFloat = Number(c.openingFloat ?? 0);
      const storedCashSales = Number(c.cashSales ?? c.cashSalesTotal ?? 0);
      const storedUpiSales = Number(c.upiSales ?? c.upiSalesTotal ?? 0);
      const storedCreditSales = Number(c.creditSales ?? 0);
      const storedInflows = Number(c.cashInflows ?? c.cashInflowsTotal ?? 0);
      const storedOutflows = Number(c.cashOutflows ?? c.cashOutflowsTotal ?? 0);
      const expectedCash = Number(c.expectedCash ?? 0);
      const countedCash = Number(
        c.actualCountedCash ?? c.physicalCashCounted ?? c.countedCash ?? 0
      );
      const varianceVal = Number(c.variance ?? countedCash - expectedCash);

      // Fallback for legacy archived rows where breakdown columns were not stored
      const needsFallback =
        storedCashSales === 0 &&
        storedInflows === 0 &&
        storedOutflows === 0 &&
        expectedCash !== 0;

      const fallback = needsFallback ? computeDayFigures(c.closingDate) : null;
      const cashSales = fallback ? fallback.cashSales : storedCashSales;
      const upiSales = storedUpiSales || (fallback ? fallback.upiSales : 0);
      const creditSales = storedCreditSales || (fallback ? fallback.creditSales : 0);
      const cashInflows = fallback ? fallback.inflows : storedInflows;
      const cashOutflows = fallback ? fallback.outflows : storedOutflows;
      const openingFloatVal =
        storedFloat ||
        (fallback
          ? Math.max(0, Number((expectedCash - (cashSales + cashInflows - cashOutflows)).toFixed(2)))
          : 0);

      return {
        openingFloat: openingFloatVal,
        cashSales,
        upiSales,
        creditSales,
        cashInflows,
        cashOutflows,
        expectedCash,
        countedCash,
        variance: varianceVal,
        notes: c.remarks || c.notes || '',
        closedBy: c.closedBy || c.cashierName || 'Cashier',
        closedAt: c.closedAt || c.createdAt || '',
        denominations: c.denominations || c.denominationBreakdown || {},
      };
    },
    [computeDayFigures]
  );

  const filteredDrawerClosings = useMemo(() => {
    if (!archiveDateFilter) return drawerClosings;
    return drawerClosings.filter((c) => c.closingDate === archiveDateFilter);
  }, [drawerClosings, archiveDateFilter]);

  const handleLoadArchivedClosing = (c: DailyDrawerClosing) => {
    const resolved = resolveArchivedClosing(c);
    const enriched: DailyDrawerClosing = {
      ...c,
      openingFloat: resolved.openingFloat,
      denominations: resolved.denominations,
      remarks: resolved.notes,
    };
    if (c.closingDate === selectedDate) {
      setOpeningFloat(resolved.openingFloat);
      const loadedCounts: { [denom: number]: number } = { ...ZERO_COUNTS };
      for (const d of DENOMINATIONS) {
        loadedCounts[d] = Number(resolved.denominations[String(d)] ?? 0) || 0;
      }
      setCounts(loadedCounts);
      setRemarks(resolved.notes);
    } else {
      pendingLoadClosingRef.current = enriched;
      setSelectedDate(c.closingDate);
    }
    setViewingClosing(null);
    setSaveMessage(`Loaded archived Z-Report for ${c.closingDate} into register.`);
    setTimeout(() => setSaveMessage(null), 4000);
  };

  const cashSalesTotal = daySalesSummary.cashSales;
  const upiSalesTotal = daySalesSummary.upiSales;
  const creditSalesTotal = daySalesSummary.creditSales;
  const cashInflowsTotal = dayCashFlows.inflows;
  const cashOutflowsTotal = dayCashFlows.outflows;

  const totalCashTransaction = Number((cashSalesTotal + openingFloat).toFixed(2));
  const expectedCashInDrawer = Number(
    (openingFloat + cashSalesTotal + cashInflowsTotal - cashOutflowsTotal).toFixed(2)
  );

  const actualCountedCash = Object.entries(counts).reduce((sum, [denom, count]) => {
    return sum + Number(denom) * (Number(count) || 0);
  }, 0);

  const variance = Number((actualCountedCash - expectedCashInDrawer).toFixed(2));
  const nowStr = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handleNoteChange = (denom: number, value: string) => {
    const val = Math.max(0, parseInt(value) || 0);
    setCounts((prev) => ({ ...prev, [denom]: val }));
  };

  const handleAutoMatchDenominations = () => {
    let remaining = Math.max(0, Math.round(expectedCashInDrawer));
    const nextCounts: { [denom: number]: number } = {};
    for (const d of DENOMINATIONS) {
      nextCounts[d] = Math.floor(remaining / d);
      remaining = remaining % d;
    }
    setCounts(nextCounts);
  };

  const handleSaveClosing = async () => {
    if (!onAddDrawerClosing) return;
    const record: DailyDrawerClosing = {
      id: `ZREP-${selectedDate}-${Date.now()}`,
      closingDate: selectedDate,
      openingFloat,
      cashSales: cashSalesTotal,
      upiSales: upiSalesTotal,
      creditSales: creditSalesTotal,
      cashInflows: cashInflowsTotal,
      cashOutflows: cashOutflowsTotal,
      expectedCash: expectedCashInDrawer,
      actualCountedCash,
      variance,
      denominations: { ...counts },
      closedBy: society.cashierName || 'Cashier',
      remarks: remarks.trim() || `Day-end Z-Report for ${selectedDate}`,
      createdAt: new Date().toISOString(),
    };
    await onAddDrawerClosing(record);
    setSaveMessage(`Saved Day-End Z-Report for ${selectedDate} successfully.`);
    setTimeout(() => setSaveMessage(null), 4000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadTxt = () => {
    const lines = [
      '===========================================================',
      `             ${society.name.toUpperCase()}            `,
      `          ${society.address}         `,
      `Tel: ${society.phone}${society.regNo ? ` | Reg: ${society.regNo}` : ''}`,
      society.gstin ? `GSTIN: ${society.gstin}` : '',
      society.email ? `Email: ${society.email}` : '',
      '===========================================================',
      '     CASHIER DAILY SETTLEMENT REPORT (Z-REPORT)    ',
      '===========================================================',
      `Settlement Date:  ${selectedDate}`,
      `Generated At:     ${nowStr}`,
      `Counter:          ${society.counterId}`,
      `Cashier:          ${society.cashierName}`,
      `UPI ID:           ${society.upiId} (${society.merchantName || 'DEGANGA CADP FSCS LTD'})`,
      '-----------------------------------------------------------',
      'REVENUE & COLLECTIONS SUMMARY:',
      `Opening Cash Float:            ₹${openingFloat.toFixed(2)}`,
      `(+) Cash Sales (Incl. Split):  ₹${cashSalesTotal.toFixed(2)}`,
      `(+) Other Cash Receipts:       ₹${cashInflowsTotal.toFixed(2)}`,
      `(-) Cash Expenses / Payments:  ₹${cashOutflowsTotal.toFixed(2)}`,
      `Expected Cash in Drawer:       ₹${expectedCashInDrawer.toFixed(2)}`,
      `Actual Cash Counted:           ₹${actualCountedCash.toFixed(2)}`,
      `Cash Variance:                 ${variance >= 0 ? '+' : ''}₹${variance.toFixed(2)} (${
        variance === 0 ? 'Balanced' : variance > 0 ? 'Excess' : 'Shortage'
      })`,
      '-----------------------------------------------------------',
      `Online QR / UPI Collections:   ₹${upiSalesTotal.toFixed(2)}`,
      `Member Credit (Udhaar) Sales:  ₹${creditSalesTotal.toFixed(2)}`,
      `GROSS DAY TURNOVER:            ₹${(cashSalesTotal + upiSalesTotal + creditSalesTotal).toFixed(2)}`,
      '-----------------------------------------------------------',
      'PHYSICAL CASH DENOMINATIONS IN DRAWER:',
      ...DENOMINATIONS.map(
        (denom) =>
          `  ₹${denom.toString().padEnd(4)} x ${(counts[denom] || 0)
            .toString()
            .padStart(3)} = ₹${(denom * (counts[denom] || 0)).toFixed(2)}`
      ),
      '-----------------------------------------------------------',
      'Cashier Signature: ___________________________',
      '',
      'Manager / Secretary Signature: ________________',
      '===========================================================',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Z_Report_${selectedDate}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Title & Date Picker */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h3 className="font-extrabold text-xl text-slate-900">
            Cash Register &amp; Daily Day-End Settlement (Z-Report)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {society.name} · Counter: {society.counterId} · Cashier: {society.cashierName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-300">
            <Calendar className="w-4 h-4 text-emerald-700" />
            <span className="text-xs font-bold text-slate-700">Z-Report Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayIso)}
              className="text-xs font-mono-code font-bold text-slate-900 bg-white px-2 py-1 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={() => setSelectedDate(todayIso)}
              className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
            >
              Today
            </button>
          </div>

          <button
            onClick={() => setIsPreviewOpen(true)}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-slate-300 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-emerald-600" />
            <span>Preview Voucher</span>
          </button>

          {onAddDrawerClosing && (
            <button
              onClick={handleSaveClosing}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Daily Z-Report</span>
            </button>
          )}

          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-emerald-400" />
            <span>Print Z-Report</span>
          </button>
        </div>
      </div>

      {saveMessage && (
        <div className="p-3 bg-emerald-900 text-emerald-100 rounded-xl text-xs font-bold flex items-center gap-2 shadow">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase leading-tight">
              Expected vs Counted Cash ({selectedDate})
            </span>
            {Math.abs(variance) < 1 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
            )}
          </div>
          <div
            className={`text-xl font-extrabold mt-2 font-mono-code ${
              Math.abs(variance) < 1
                ? 'text-emerald-700'
                : variance > 0
                ? 'text-blue-700'
                : 'text-rose-600'
            }`}
          >
            {variance === 0
              ? '₹0.00'
              : variance > 0
              ? `+₹${variance.toFixed(2)}`
              : `-₹${Math.abs(variance).toFixed(2)}`}
          </div>
          <div className="text-[10.5px] text-slate-500 mt-1 font-mono-code">
            Counted <strong>₹{actualCountedCash.toFixed(2)}</strong> − Drawer{' '}
            <strong>₹{expectedCashInDrawer.toFixed(2)}</strong>
          </div>
          <div className="text-[10.5px] font-semibold mt-0.5">
            {Math.abs(variance) < 1 ? (
              <span className="text-emerald-700">Perfect Match (Balanced)</span>
            ) : variance > 0 ? (
              <span className="text-blue-700">Cash Excess</span>
            ) : (
              <span className="text-rose-600">Cash Shortage</span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase leading-tight">
              Total Cash Transaction
            </span>
            <Banknote className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-2 font-mono-code">
            ₹{totalCashTransaction.toFixed(2)}
          </div>
          <div className="text-[10.5px] text-slate-500 mt-1 font-mono-code">
            Sale Cash <strong>₹{cashSalesTotal.toFixed(2)}</strong> + Float{' '}
            <strong>₹{openingFloat.toFixed(2)}</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase leading-tight">
              Cash Inflows &amp; Outflows
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            </div>
          </div>
          <div className="flex items-baseline justify-between mt-2 font-mono-code gap-1">
            <div>
              <span className="text-[10px] text-slate-400 block">Inflows</span>
              <span className="text-sm font-extrabold text-emerald-700">+₹{cashInflowsTotal.toFixed(2)}</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block">Outflows</span>
              <span className="text-sm font-extrabold text-rose-600">-₹{cashOutflowsTotal.toFixed(2)}</span>
            </div>
          </div>
          <div className="text-[10.5px] text-slate-500 mt-1 leading-tight">
            Vouchers, Cash Purchases, Refunds &amp; Contra
          </div>
        </div>

        <div className="bg-emerald-50/40 p-4 rounded-2xl border-2 border-emerald-300 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-emerald-900 uppercase leading-tight">
              Cash Should Be Available in Drawer
            </span>
            <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <div className="text-xl font-black text-emerald-800 mt-2 font-mono-code">
            ₹{expectedCashInDrawer.toFixed(2)}
          </div>
          <div className="text-[10.5px] text-emerald-900/80 mt-1 font-mono-code leading-snug">
            ₹{totalCashTransaction.toFixed(2)} + ₹{cashInflowsTotal.toFixed(2)} − ₹
            {cashOutflowsTotal.toFixed(2)}
          </div>
          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
            Net Cash After Inflows / Outflows
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase leading-tight">
              UPI &amp; Member Credit ({daySalesSummary.invoiceCount} Bills)
            </span>
            <QrCode className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-xl font-extrabold text-emerald-700 mt-2 font-mono-code">
            ₹{upiSalesTotal.toFixed(2)}
          </div>
          <div className="text-[10.5px] text-slate-500 mt-1 flex items-center justify-between font-mono-code">
            <span>UPI Settled</span>
            {creditSalesTotal > 0 && (
              <span className="text-amber-700 font-bold flex items-center gap-1">
                <CreditCard className="w-3 h-3" />
                Credit: ₹{creditSalesTotal.toFixed(2)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Denomination Counter Box */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <h4 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-600" />
            <span>Cash Denomination Counter (Notes &amp; Coins in Drawer)</span>
          </h4>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 font-semibold">Morning Float: ₹</span>
              <input
                type="number"
                step="100"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(parseFloat(e.target.value) || 0)}
                className="w-24 px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg font-bold font-mono-code text-slate-800"
              />
            </div>
            <button
              type="button"
              onClick={handleAutoMatchDenominations}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs cursor-pointer"
            >
              Auto-Fill Expected Cash (₹{expectedCashInDrawer.toFixed(0)})
            </button>
            <button
              type="button"
              onClick={() => {
                setOpeningFloat(0);
                setCounts({ ...ZERO_COUNTS });
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer"
            >
              Reset to 0
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
          {DENOMINATIONS.map((denom) => {
            const count = counts[denom] || 0;
            const subtotal = denom * count;
            const isCoin = denom <= 5;

            return (
              <div
                key={denom}
                className={`p-2.5 rounded-xl border space-y-1.5 ${
                  isCoin ? 'bg-amber-50/40 border-amber-200' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>₹{denom} {isCoin ? 'Coin' : 'Note'}</span>
                </div>
                <input
                  type="number"
                  min="0"
                  value={count}
                  onChange={(e) => handleNoteChange(denom, e.target.value)}
                  className="w-full px-2 py-1 text-center font-bold text-sm bg-white border border-slate-300 rounded-lg font-mono-code focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="text-center font-mono-code text-[11px] font-extrabold text-emerald-800">
                  = ₹{subtotal.toLocaleString('en-IN')}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional cashier closing note / shift handover remarks..."
            className="w-full sm:max-w-md px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <div className="text-xs font-mono-code text-slate-600">
            Gross Day Sales ({selectedDate}):{' '}
            <strong className="text-slate-900">
              ₹{(cashSalesTotal + upiSalesTotal + creditSalesTotal).toFixed(2)}
            </strong>
          </div>
        </div>
      </div>

      {/* Saved Daily Z-Report Closings Archive */}
      {drawerClosings.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="font-extrabold text-sm text-slate-900">
                Archived Daily Z-Report Closings ({filteredDrawerClosings.length}
                {archiveDateFilter ? ` of ${drawerClosings.length}` : ''})
              </h4>
              <span className="text-[11px] text-slate-500">
                Permanently saved in cloud database — view, load, or print any past date anytime
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={archiveDateFilter}
                onChange={(e) => setArchiveDateFilter(e.target.value)}
                title="Filter archived Z-Reports by date"
                className="text-xs font-mono-code font-bold text-slate-800 bg-white px-2.5 py-1 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {archiveDateFilter && (
                <button
                  type="button"
                  onClick={() => setArchiveDateFilter('')}
                  className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Show All
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Float</th>
                  <th className="py-2.5 px-3 text-right">Cash Sales</th>
                  <th className="py-2.5 px-3 text-right">In / Out</th>
                  <th className="py-2.5 px-3 text-right">Expected</th>
                  <th className="py-2.5 px-3 text-right">Counted</th>
                  <th className="py-2.5 px-3 text-right">Variance</th>
                  <th className="py-2.5 px-3">Closed By</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono-code">
                {filteredDrawerClosings.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-slate-400 font-sans">
                      No archived Z-Report found for {archiveDateFilter}.
                    </td>
                  </tr>
                ) : (
                  filteredDrawerClosings.map((c) => {
                    const r = resolveArchivedClosing(c);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          <div>{c.closingDate}</div>
                          {r.closedAt && (
                            <div className="text-[10px] font-normal text-slate-400">
                              {r.closedAt.replace('T', ' ').slice(0, 16)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">₹{r.openingFloat.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700 font-bold">
                          ₹{r.cashSales.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] whitespace-nowrap">
                          <span className="text-emerald-700">+₹{r.cashInflows.toFixed(2)}</span>
                          {' / '}
                          <span className="text-rose-600">-₹{r.cashOutflows.toFixed(2)}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">
                          ₹{r.expectedCash.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-slate-900">
                          ₹{r.countedCash.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            r.variance === 0
                              ? 'text-emerald-700'
                              : r.variance > 0
                              ? 'text-blue-700'
                              : 'text-rose-600'
                          }`}
                        >
                          {r.variance >= 0
                            ? `+₹${r.variance.toFixed(2)}`
                            : `-₹${Math.abs(r.variance).toFixed(2)}`}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-slate-700">
                          {r.closedBy}
                          {r.notes ? (
                            <span className="block text-[10px] text-slate-400 truncate max-w-[160px]">
                              {r.notes}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1 font-sans">
                            <button
                              type="button"
                              onClick={() => setViewingClosing(c)}
                              className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="View full saved Z-Report snapshot"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLoadArchivedClosing(c)}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Load this saved Z-Report into the Cash Register above"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Load</span>
                            </button>
                            {isAdmin && onDeleteDrawerClosing && (
                              <button
                                type="button"
                                onClick={() => onDeleteDrawerClosing(c.id)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title="Delete Z-Report snapshot"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        </div>
      )}

      {/* PRINTABLE Z-REPORT */}
      <div
        id="printable-receipt"
        className="hidden print:block printable-area bg-white text-black p-8 font-mono-code max-w-2xl mx-auto"
      >
        <div className="text-center pb-4 border-b-2 border-black">
          <h1 className="text-lg font-black uppercase tracking-wider">{society.name}</h1>
          <p className="text-xs font-bold mt-0.5">{society.address}</p>
          <p className="text-[11px]">
            Tel: {society.phone}
            {society.regNo ? ` · Reg: ${society.regNo}` : ''}
          </p>
          {(society.gstin || society.email) && (
            <p className="text-[11px] font-bold">
              {society.gstin ? `GSTIN: ${society.gstin}` : ''}
              {society.gstin && society.email ? ' · ' : ''}
              {society.email ? `Email: ${society.email}` : ''}
            </p>
          )}
          <div className="mt-2 inline-block px-3 py-1 border border-black font-extrabold text-xs uppercase tracking-wide">
            DAILY CASHIER DAY-END SETTLEMENT (Z-REPORT) · {selectedDate}
          </div>
        </div>

        <div className="py-3 border-b border-black text-xs space-y-1">
          <div className="flex justify-between">
            <span>Settlement Date:</span>
            <span className="font-bold">{selectedDate}</span>
          </div>
          <div className="flex justify-between">
            <span>Report Generated:</span>
            <span className="font-bold">{nowStr}</span>
          </div>
          <div className="flex justify-between">
            <span>Counter ID / Cashier:</span>
            <span className="font-bold">
              {society.counterId} · {society.cashierName}
            </span>
          </div>
        </div>

        <div className="py-3 border-b border-black text-xs space-y-1.5">
          <div className="font-bold uppercase tracking-wider mb-1 text-[11px]">
            1. Cash Drawer Reconciliation:
          </div>
          <div className="flex justify-between">
            <span>(+) Opening Cash Float:</span>
            <span className="font-bold">₹{openingFloat.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>(+) Cash Sales (Incl. Split Cash):</span>
            <span className="font-bold">₹{cashSalesTotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>(+) Other Cash Receipts / Inflows:</span>
            <span className="font-bold">₹{cashInflowsTotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>(-) Cash Expenses / Payments / Refunds:</span>
            <span className="font-bold">-₹{cashOutflowsTotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between border-t border-dashed border-gray-400 pt-1">
            <span>Expected Physical Cash in Drawer:</span>
            <span className="font-bold">₹{expectedCashInDrawer.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Actual Counted Cash in Drawer:</span>
            <span className="font-black text-sm">₹{actualCountedCash.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold border-t border-black pt-1">
            <span>Drawer Variance (Excess / Shortage):</span>
            <span>
              {variance >= 0 ? `+₹${variance.toFixed(2)}` : `-₹${Math.abs(variance).toFixed(2)}`} (
              {variance === 0 ? 'Balanced' : variance > 0 ? 'Excess' : 'Shortage'})
            </span>
          </div>
        </div>

        <div className="py-3 border-b border-black text-xs space-y-1.5">
          <div className="font-bold uppercase tracking-wider mb-1 text-[11px]">
            2. Digital &amp; Credit Summary:
          </div>
          <div className="flex justify-between">
            <span>Online QR / UPI Settled:</span>
            <span className="font-bold">₹{upiSalesTotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Member Credit (Udhaar) Billed:</span>
            <span className="font-bold">₹{creditSalesTotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-black text-sm border-t border-black pt-1">
            <span>TOTAL GROSS DAY TURNOVER:</span>
            <span>₹{(cashSalesTotal + upiSalesTotal + creditSalesTotal).toFixed(2)}</span>
          </div>
        </div>

        <div className="py-3 border-b border-black text-xs">
          <div className="font-bold uppercase tracking-wider mb-2 text-[11px]">
            3. Physical Currency Denominations Counted:
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-400">
                <th className="pb-1">Denomination</th>
                <th className="pb-1 text-center">Count</th>
                <th className="pb-1 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {DENOMINATIONS.map((denom) => (
                <tr key={denom} className="border-b border-gray-200">
                  <td className="py-1">
                    ₹{denom} {denom <= 5 ? 'Coin' : 'Currency Note'}
                  </td>
                  <td className="py-1 text-center">{counts[denom] || 0}</td>
                  <td className="py-1 text-right font-bold">
                    ₹{((counts[denom] || 0) * denom).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td className="pt-2">TOTAL COUNTED CASH</td>
                <td className="pt-2 text-center">
                  {Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0)} Pcs
                </td>
                <td className="pt-2 text-right">₹{actualCountedCash.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="pt-8 pb-4 text-xs grid grid-cols-2 gap-8">
          <div>
            <div className="border-t border-black pt-1 text-center">
              Cashier Signature ({society.cashierName})
            </div>
          </div>
          <div>
            <div className="border-t border-black pt-1 text-center">
              Secretary / Manager Signature
            </div>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-sm">
                  Cashier Day-End Settlement (Z-Report) · {selectedDate}
                </h3>
              </div>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto bg-slate-50 flex-1">
              <div className="bg-white p-6 rounded-xl border border-slate-300 shadow-sm font-mono-code text-xs space-y-4">
                <div className="text-center pb-3 border-b border-slate-300">
                  <h4 className="font-extrabold text-sm uppercase text-slate-900">
                    {society.name}
                  </h4>
                  <p className="text-[11px] text-slate-600">{society.address}</p>
                  <span className="inline-block mt-2 px-2.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-bold text-[10px] text-slate-800 uppercase">
                    Daily Settlement Audit Voucher · {selectedDate}
                  </span>
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Opening Cash Float:</span>
                    <span className="font-bold">₹{openingFloat.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) Cash Sales ({selectedDate}):</span>
                    <span className="font-bold text-emerald-700">₹{cashSalesTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) Other Cash Inflows:</span>
                    <span className="font-bold text-emerald-700">₹{cashInflowsTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(-) Cash Outflows / Expenses:</span>
                    <span className="font-bold text-rose-600">-₹{cashOutflowsTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1">
                    <span className="font-semibold text-slate-800">Expected in Drawer:</span>
                    <span className="font-bold text-slate-900">₹{expectedCashInDrawer.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-800">Actual Cash Counted:</span>
                    <span className="font-extrabold text-slate-900">₹{actualCountedCash.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-slate-200 pt-1 text-emerald-800">
                    <span>Reconciliation Variance:</span>
                    <span>
                      {variance >= 0 ? `+₹${variance.toFixed(2)}` : `-₹${Math.abs(variance).toFixed(2)}`} (
                      {variance === 0 ? 'Balanced' : variance > 0 ? 'Excess' : 'Shortage'})
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200">
                    <span>Online UPI Sales:</span>
                    <span className="font-bold">₹{upiSalesTotal.toFixed(2)}</span>
                  </div>
                  {creditSalesTotal > 0 && (
                    <div className="flex justify-between">
                      <span>Member Credit Sales:</span>
                      <span className="font-bold text-amber-700">₹{creditSalesTotal.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-sm pt-1 border-t-2 border-slate-900">
                    <span>GROSS DAY TURNOVER:</span>
                    <span className="text-emerald-800">
                      ₹{(cashSalesTotal + upiSalesTotal + creditSalesTotal).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadTxt}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Text</span>
                </button>
                <button
                  onClick={handlePrint}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Print Document</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Archived Snapshot View Modal */}
      {viewingClosing && (() => {
        const snap = resolveArchivedClosing(viewingClosing);
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-sm">
                    Archived Z-Report Snapshot · {viewingClosing.closingDate}
                  </h3>
                </div>
                <button
                  onClick={() => setViewingClosing(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto bg-slate-50 flex-1">
                <div className="bg-white p-5 rounded-xl border border-slate-300 shadow-sm font-mono-code text-xs space-y-4">
                  <div className="text-center pb-3 border-b border-slate-300">
                    <h4 className="font-extrabold text-sm uppercase text-slate-900">
                      {society.name}
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Closed By: {snap.closedBy}
                      {snap.closedAt ? ` · Saved: ${snap.closedAt.replace('T', ' ').slice(0, 16)}` : ''}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Opening Cash Float:</span>
                      <span className="font-bold">₹{snap.openingFloat.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">(+) Cash Sales:</span>
                      <span className="font-bold text-emerald-700">₹{snap.cashSales.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">(+) Cash Inflows:</span>
                      <span className="font-bold text-emerald-700">+₹{snap.cashInflows.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">(-) Cash Outflows:</span>
                      <span className="font-bold text-rose-600">-₹{snap.cashOutflows.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1">
                      <span className="font-semibold text-slate-800">Cash Should Be Available in Drawer:</span>
                      <span className="font-bold text-emerald-800">₹{snap.expectedCash.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-800">Actual Cash Counted:</span>
                      <span className="font-extrabold text-slate-900">₹{snap.countedCash.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                      <span>Expected vs Counted Variance:</span>
                      <span
                        className={
                          snap.variance === 0
                            ? 'text-emerald-700'
                            : snap.variance > 0
                            ? 'text-blue-700'
                            : 'text-rose-600'
                        }
                      >
                        {snap.variance >= 0
                          ? `+₹${snap.variance.toFixed(2)}`
                          : `-₹${Math.abs(snap.variance).toFixed(2)}`}{' '}
                        ({snap.variance === 0 ? 'Balanced' : snap.variance > 0 ? 'Excess' : 'Shortage'})
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <div className="font-bold text-[11px] text-slate-700 uppercase mb-1.5">
                      Saved Note &amp; Coin Denominations:
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      {DENOMINATIONS.map((d) => {
                        const qty = Number(snap.denominations[String(d)] ?? 0) || 0;
                        return (
                          <div
                            key={d}
                            className={`flex justify-between px-2 py-1 rounded border ${
                              qty > 0
                                ? 'bg-emerald-50 border-emerald-200 text-slate-900 font-bold'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <span>₹{d} × {qty}</span>
                            <span>₹{(d * qty).toLocaleString('en-IN')}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {snap.notes && (
                    <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-600 font-sans">
                      <strong>Remarks:</strong> {snap.notes}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
                <button
                  onClick={() => setViewingClosing(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={() => handleLoadArchivedClosing(viewingClosing)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Load into Register to Print</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
