import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  Calendar,
  Filter,
  Eye,
  Download,
  CreditCard,
  Banknote,
  QrCode,
  ArrowRight,
  ChevronRight,
  TrendingUp,
  Clock,
  User,
  Hash,
  RefreshCw
} from 'lucide-react';
import { SaleTransactionItem, CompleteInvoice, CashierUser } from '../types';
import { exportLedgerToCsv } from '../utils/csvExporter';
import { authFetch } from '../utils/api';
import { getIstDateStr, getIstDateOffsetStr } from '../utils/dateUtils';

interface InvoiceManagerProps {
  ledger: SaleTransactionItem[];
  onViewInvoice: (invoice: CompleteInvoice) => void;
  societyName: string;
  onRefreshData?: () => Promise<void> | void;
}

export const InvoiceManager: React.FC<InvoiceManagerProps> = ({
  ledger,
  onViewInvoice,
  societyName,
  onRefreshData,
}) => {
  const todayStr = getIstDateStr();
  const last7StartStr = getIstDateOffsetStr(-6);

  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<string>('ALL');
  const [dateRangeMode, setDateRangeMode] = useState<'TODAY' | 'LAST_7_DAYS' | 'ALL' | 'CUSTOM'>('TODAY');
  const [dateFilter, setDateFilter] = useState<string>(() => getIstDateStr());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (onRefreshData) {
        await onRefreshData();
      } else {
        await authFetch('/api/supabase/refresh', { cache: 'no-store' });
      }
    } catch (e) {
      console.error('Refresh failed', e);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Group ledger items by invoiceNo
  const groupedInvoices = useMemo(() => {
    const map = new Map<string, SaleTransactionItem[]>();
    ledger.forEach((item) => {
      if (!item.invoiceNo) return;
      const items = map.get(item.invoiceNo) || [];
      items.push(item);
      map.set(item.invoiceNo, items);
    });

    return Array.from(map.values()).map((items) => {
      const first = items[0];
      const rawItemsTotal = Number(items.reduce((sum, i) => sum + (i.lineTotal || 0), 0).toFixed(2));
      const totalGst = Number(items.reduce((sum, i) => sum + (i.totalGstAmount || 0), 0).toFixed(2));
      const totalCgst = Number(items.reduce((sum, i) => sum + (i.cgstAmount || (i.totalGstAmount ? i.totalGstAmount / 2 : 0)), 0).toFixed(2));
      const totalSgst = Number(items.reduce((sum, i) => sum + (i.sgstAmount || (i.totalGstAmount ? i.totalGstAmount / 2 : 0)), 0).toFixed(2));
      const rawBaseSum = items.reduce(
        (sum, i) =>
          sum +
          (i.baseAmount !== undefined
            ? i.baseAmount
            : i.sellingPriceWD !== undefined
            ? i.sellingPriceWD * i.quantity
            : i.lineTotal),
        0
      );
      const baseTotal = Number((rawBaseSum > 0 ? rawBaseSum : Math.max(0, rawItemsTotal - totalGst)).toFixed(2));
      const expectedRawFromParts = Number((baseTotal + totalGst).toFixed(2));

      // Handle both line-item totals (raw unrounded sum) and single-row fallback totals (already rounded)
      const isAlreadyRoundedSingleRow =
        items.length === 1 &&
        expectedRawFromParts > 0 &&
        rawItemsTotal > expectedRawFromParts &&
        rawItemsTotal === Math.ceil(expectedRawFromParts);

      const rawTotal = isAlreadyRoundedSingleRow ? expectedRawFromParts : rawItemsTotal;
      const grandTotal = Math.ceil(rawTotal);
      const roundOff = Number((grandTotal - rawTotal).toFixed(2));
      const discountAmt = Number(items.reduce((sum, i) => sum + (Number(i.memberDiscount) || 0), 0).toFixed(2));

      return {
        invoiceNo: first.invoiceNo || 'N/A',
        saleId: first.saleId,
        saleDate: first.saleDate || '',
        customerName: first.customerName || 'Walk-in Customer',
        paymentMode: (first.paymentMode || 'CASH').toUpperCase(),
        cashierName: first.cashierName || 'Subrata Roy',
        rawTotal,
        roundOff,
        discountAmt,
        totalAmount: grandTotal,
        baseTotal,
        totalGst,
        totalCgst,
        totalSgst,
        tenderedCash: first.tenderedCash,
        changeDue: first.changeDue,
        upiTxnRef: first.upiTxnRef,
        itemCount: items.length,
        items: items
      };
    }).sort((a, b) => b.invoiceNo.localeCompare(a.invoiceNo));
  }, [ledger]);

  // Filter invoices
  const filteredInvoices = useMemo(() => {
    return groupedInvoices.filter((inv) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.cashierName.toLowerCase().includes(q);

      const matchesMode = modeFilter === 'ALL' || inv.paymentMode === modeFilter.toUpperCase();
      const invDatePart = String(inv.saleDate || '').slice(0, 10);
      let matchesDate = true;
      if (dateRangeMode === 'TODAY') {
        matchesDate = invDatePart === todayStr;
      } else if (dateRangeMode === 'LAST_7_DAYS') {
        matchesDate = invDatePart >= last7StartStr && invDatePart <= todayStr;
      } else if (dateRangeMode === 'CUSTOM' && dateFilter) {
        matchesDate = invDatePart === dateFilter;
      }

      return matchesSearch && matchesMode && matchesDate;
    });
  }, [groupedInvoices, searchQuery, modeFilter, dateRangeMode, dateFilter, todayStr, last7StartStr]);

  // Metrics
  const metrics = useMemo(() => {
    const total = filteredInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
    const count = filteredInvoices.length;
    const upi = filteredInvoices.filter(i => i.paymentMode === 'UPI').reduce((sum, i) => sum + i.totalAmount, 0);
    const cash = filteredInvoices.filter(i => i.paymentMode === 'CASH').reduce((sum, i) => sum + i.totalAmount, 0);
    const baseTotal = filteredInvoices.reduce((sum, inv) => sum + inv.baseTotal, 0);
    const gstTotal = filteredInvoices.reduce((sum, inv) => sum + inv.totalGst, 0);
    const cgstTotal = filteredInvoices.reduce((sum, inv) => sum + inv.totalCgst, 0);
    const sgstTotal = filteredInvoices.reduce((sum, inv) => sum + inv.totalSgst, 0);
    const roundOffTotal = Number(filteredInvoices.reduce((sum, inv) => sum + inv.roundOff, 0).toFixed(2));
    const discountTotal = Number(filteredInvoices.reduce((sum, inv) => sum + inv.discountAmt, 0).toFixed(2));
    return { total, count, upi, cash, baseTotal, gstTotal, cgstTotal, sgstTotal, roundOffTotal, discountTotal };
  }, [filteredInvoices]);

  const handleInspect = (invData: any) => {
    const tendered =
      invData.paymentMode === 'CASH'
        ? (invData.tenderedCash && invData.tenderedCash >= invData.totalAmount
            ? invData.tenderedCash
            : invData.totalAmount)
        : undefined;
    const change =
      invData.paymentMode === 'CASH'
        ? (invData.changeDue !== undefined && tendered !== undefined
            ? Math.max(0, Number((tendered - invData.totalAmount).toFixed(2)))
            : 0)
        : 0;

    const inv: CompleteInvoice = {
      saleId: invData.saleId,
      invoiceNo: invData.invoiceNo,
      saleDate: invData.saleDate,
      customerName: invData.customerName,
      paymentMode: invData.paymentMode,
      items: invData.items.map((r: any) => ({
        productId: r.productId,
        productName: r.productName,
        barcode: r.barcode,
        quantity: r.quantity,
        unitType: r.unitType,
        purchasePrice: r.costPrice,
        sellingPriceWD: r.sellingPriceWD,
        gstPercent: r.gstPercent,
        cgstPercent: r.cgstPercent,
        sgstPercent: r.sgstPercent,
        cgstAmount: r.cgstAmount,
        sgstAmount: r.sgstAmount,
        totalGstAmount: r.totalGstAmount,
        baseAmount: r.baseAmount,
        barcodeMode: r.barcodeMode,
        saleType: r.saleType,
        measuredWeightText: r.measuredWeightText,
        packetBarcode: r.packetBarcode,
        sellingPrice: r.sellingPrice,
        lineTotal: r.lineTotal,
      })),
      baseAmount: invData.baseTotal,
      totalGst: invData.totalGst,
      cgstAmount: invData.totalCgst,
      sgstAmount: invData.totalSgst,
      roundOff: invData.roundOff,
      subtotal: invData.rawTotal,
      discount: invData.discountAmt || 0,
      memberDiscount: invData.discountAmt || 0,
      grandTotal: invData.totalAmount,
      cashier: invData.cashierName,
      tenderedCash: tendered,
      changeDue: change,
      upiTxnRef: invData.upiTxnRef,
    };
    onViewInvoice(inv);
  };

  return (
    <div className="w-full max-w-full px-3 sm:px-4 py-3.5 space-y-3.5">
      {/* Platform Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-lg border border-slate-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-56 h-56 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-900/40 shrink-0">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight">Invoice Analytics Hub</h2>
              <p className="text-[11px] text-slate-400 leading-snug truncate">
                Individual transaction summary &amp; cloud persistent invoice archive
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh Cloud Data'}</span>
            </button>
            <button
              onClick={() => exportLedgerToCsv(ledger, societyName)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 border border-slate-700 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All Data</span>
            </button>
          </div>
        </div>

        {/* Compact Metrics Grid — 4x2 on standard screens, 8x1 on ultra-wide (zero overlap) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 2xl:grid-cols-8 gap-2 mt-3.5 pt-3.5 border-t border-slate-800/80 relative z-10">
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block truncate">Turnover (Rounded)</span>
            <div className="text-sm font-black text-white font-mono-code tabular-nums mt-0.5 truncate">
              ₹{metrics.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block truncate">Base (Excl. GST)</span>
            <div className="text-sm font-black text-slate-200 font-mono-code tabular-nums mt-0.5 truncate">
              ₹{metrics.baseTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-cyan-400 uppercase tracking-wider block truncate">CGST Collected</span>
            <div className="text-sm font-black text-cyan-300 font-mono-code tabular-nums mt-0.5 truncate">
              ₹{metrics.cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-teal-400 uppercase tracking-wider block truncate">SGST Collected</span>
            <div className="text-sm font-black text-teal-300 font-mono-code tabular-nums mt-0.5 truncate">
              ₹{metrics.sgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wider block truncate">Total GST Charge</span>
            <div className="text-sm font-black text-emerald-400 font-mono-code tabular-nums mt-0.5 truncate">
              ₹{metrics.gstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-rose-300 uppercase tracking-wider block truncate">Discounts Allowed</span>
            <div className="text-sm font-black text-rose-300 font-mono-code tabular-nums mt-0.5 truncate">
              -₹{metrics.discountTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-amber-400 uppercase tracking-wider block truncate">Round Off Adj.</span>
            <div className="text-sm font-black text-amber-300 font-mono-code tabular-nums mt-0.5 truncate">
              +₹{metrics.roundOffTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-slate-800/45 border border-slate-800 rounded-xl px-2.5 py-2 min-w-0">
            <span className="text-[9px] font-bold text-blue-400 uppercase tracking-wider block truncate">Invoices</span>
            <div className="text-sm font-black text-blue-400 font-mono-code tabular-nums mt-0.5 truncate">
              {metrics.count}{' '}
              <span className="text-[9px] text-slate-400 font-sans font-semibold uppercase">Memos</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filters Area */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-2.5 flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Invoice No, Customer Name or Cashier..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* Quick Date Range: Default Today, then Last 7 Days, then All */}
          <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDateRangeMode('TODAY');
                setDateFilter(todayStr);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                dateRangeMode === 'TODAY'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setDateRangeMode('LAST_7_DAYS');
                setDateFilter('');
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                dateRangeMode === 'LAST_7_DAYS'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => {
                setDateRangeMode('ALL');
                setDateFilter('');
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                dateRangeMode === 'ALL'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              All
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 shrink-0">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                const val = e.target.value;
                setDateFilter(val);
                if (!val) {
                  setDateRangeMode('ALL');
                } else if (val === todayStr) {
                  setDateRangeMode('TODAY');
                } else {
                  setDateRangeMode('CUSTOM');
                }
              }}
              className="bg-transparent text-[11px] font-bold text-slate-700 outline-none"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('');
                  setDateRangeMode('ALL');
                }}
                title="Show all dates"
                className="text-slate-400 hover:text-rose-500 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5 shrink-0">
            {['ALL', 'UPI', 'CASH'].map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setModeFilter(m)}
                className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  modeFilter === m
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Invoice List Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-[10px] font-black text-slate-500 uppercase tracking-wider">Invoice Details</th>
                <th className="py-2.5 px-2.5 text-[10px] font-black text-slate-500 uppercase tracking-wider">Customer</th>
                <th className="py-2.5 px-2 text-[10px] font-black text-slate-500 uppercase tracking-wider text-center">Mode</th>
                <th className="py-2.5 px-2.5 text-[10px] font-black text-slate-500 uppercase tracking-wider">Cashier</th>
                <th className="py-2.5 px-3 text-[10px] font-black text-slate-500 uppercase tracking-wider text-right">Invoice Total</th>
                <th className="py-2.5 px-3 text-[10px] font-black text-slate-500 uppercase tracking-wider text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.map((inv) => (
                <tr key={inv.invoiceNo} className="group hover:bg-blue-50/30 transition-all duration-150">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                          inv.paymentMode === 'UPI'
                            ? 'bg-emerald-50 border-emerald-100 text-emerald-600'
                            : 'bg-amber-50 border-amber-100 text-amber-600'
                        }`}
                      >
                        <Hash className="w-3.5 h-3.5 opacity-70" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-black text-slate-900 text-xs group-hover:text-blue-600 transition-colors leading-tight">
                          #{inv.invoiceNo}
                        </div>
                        <div
                          className="text-[10.5px] text-slate-500 font-medium truncate max-w-[175px] xl:max-w-[230px]"
                          title={inv.items.map((i) => `${i.productName} (${i.quantity} ${i.unitType})`).join(', ')}
                        >
                          {inv.items.map((i) => i.productName).join(', ')}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 text-[9.5px] text-slate-500">
                          <Clock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                          <span className="font-bold font-mono-code whitespace-nowrap">{inv.saleDate}</span>
                          <span className="text-slate-300">|</span>
                          <span className="font-bold text-slate-400 uppercase whitespace-nowrap">{inv.itemCount} Items</span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-2.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                        <User className="w-3 h-3 text-slate-500" />
                      </div>
                      <span className="text-xs font-bold text-slate-700 leading-tight max-w-[115px] truncate" title={inv.customerName}>
                        {inv.customerName}
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-2 text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-black border tracking-wide whitespace-nowrap ${
                        inv.paymentMode === 'UPI'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border-amber-200'
                      }`}
                    >
                      {inv.paymentMode === 'UPI' ? <QrCode className="w-2.5 h-2.5" /> : <Banknote className="w-2.5 h-2.5" />}
                      {inv.paymentMode}
                    </span>
                  </td>

                  <td className="py-2.5 px-2.5">
                    <div className="text-[11px] font-bold text-slate-600 leading-tight max-w-[110px] truncate" title={inv.cashierName}>
                      {inv.cashierName}
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-right">
                    <div className="text-sm font-black text-slate-900 font-mono-code tabular-nums leading-tight">
                      ₹{inv.totalAmount.toFixed(2)}
                    </div>
                    <div className="text-[9.5px] font-mono-code text-slate-500 mt-0.5 leading-snug">
                      <span>Base ₹{inv.baseTotal.toFixed(2)}</span>
                      {inv.totalGst > 0 && (
                        <span className="text-emerald-700 ml-1">
                          + GST ₹{inv.totalGst.toFixed(2)}
                          <span className="text-slate-400"> (C:{inv.totalCgst.toFixed(2)} S:{inv.totalSgst.toFixed(2)})</span>
                        </span>
                      )}
                    </div>
                    {(inv.discountAmt > 0 || inv.roundOff !== 0) && (
                      <div className="flex items-center justify-end gap-2 mt-0.5 flex-wrap text-[9.5px] font-mono-code font-bold leading-snug">
                        {inv.discountAmt > 0 && (
                          <span className="text-rose-600">Disc -₹{inv.discountAmt.toFixed(2)}</span>
                        )}
                        {inv.roundOff !== 0 && (
                          <span className="text-amber-700">
                            Rnd {inv.roundOff > 0 ? `+₹${inv.roundOff.toFixed(2)}` : `-₹${Math.abs(inv.roundOff).toFixed(2)}`}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-center">
                    <button
                      onClick={() => handleInspect(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 text-white rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-blue-600 transition-all active:scale-95 whitespace-nowrap cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Inspect</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredInvoices.length === 0 && (
          <div className="py-12 text-center space-y-3">
            <div className="w-14 h-14 bg-slate-50 rounded-full flex items-center justify-center mx-auto border border-slate-100">
              <Search className="w-7 h-7 text-slate-300" />
            </div>
            <div className="space-y-1">
              <h3 className="text-slate-900 text-sm font-black">No Invoices Found</h3>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Try adjusting your search or filters to find specific transaction records.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              {dateRangeMode === 'TODAY' && (
                <button
                  type="button"
                  onClick={() => {
                    setDateRangeMode('LAST_7_DAYS');
                    setDateFilter('');
                  }}
                  className="text-xs font-black text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  View Last 7 Days
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setModeFilter('ALL');
                  setDateRangeMode('ALL');
                  setDateFilter('');
                }}
                className="text-xs font-black text-blue-600 hover:underline underline-offset-4 cursor-pointer"
              >
                Show All Invoices
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
