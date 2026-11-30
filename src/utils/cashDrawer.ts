import {
  AccountLedgerVoucher,
  FixedAsset,
  GstTaxPaymentRecord,
  PurchaseTransaction,
  ReturnNote,
  SaleTransactionItem,
} from '../types';
import { isSupplierCommissionVoucher } from './supplierLedger';

export function isDrawerTopUpVoucher(v: AccountLedgerVoucher | Partial<AccountLedgerVoucher>): boolean {
  if (!v) return false;
  if (v.voucherType === 'DRAWER_TOPUP') return true;
  const vno = String(v.voucherNo || '').trim().toUpperCase();
  if (vno.startsWith('DRW-')) return true;
  const head = String(v.ledgerHead || '').trim();
  return /extra cash added to drawer/i.test(head);
}

export interface DayCashDrawerFigures {
  cashSales: number;
  upiSales: number;
  creditSales: number;
  invoiceCount: number;
  extraCashAdded: number;
  extraCashAddedCount: number;
  extraCashVouchers: AccountLedgerVoucher[];
  inflows: number;
  outflows: number;
  availableCash: number;
}

const r2 = (n: number) => Number((Number(n) || 0).toFixed(2));

export function computeDayCashDrawerFigures(params: {
  targetDate: string;
  ledger: SaleTransactionItem[];
  accountVouchers?: AccountLedgerVoucher[];
  purchaseTransactions?: PurchaseTransaction[];
  gstPayments?: GstTaxPaymentRecord[];
  returnNotes?: ReturnNote[];
  fixedAssets?: FixedAsset[];
}): DayCashDrawerFigures {
  const {
    targetDate,
    ledger = [],
    accountVouchers = [],
    purchaseTransactions = [],
    gstPayments = [],
    returnNotes = [],
    fixedAssets = [],
  } = params;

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
      existing.grossTotal = r2(existing.grossTotal + Number(row.lineTotal || 0));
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

  const dayVouchers = accountVouchers.filter((v) => (v.voucherDate || '').slice(0, 10) === targetDate);

  const extraCashVouchers = dayVouchers.filter((v) => isDrawerTopUpVoucher(v));
  const extraCashAdded = r2(extraCashVouchers.reduce((s, v) => s + Number(v.amount || 0), 0));

  const dayCashVouchers = dayVouchers.filter(
    (v) => v.paymentMode === 'CASH' && !isDrawerTopUpVoucher(v)
  );

  const voucherInflows = dayCashVouchers
    .filter(
      (v) =>
        v.voucherType === 'OTHER_INCOME' ||
        v.voucherType === 'MEMBER_RECEIPT' ||
        v.voucherType === 'CONTRA_BANK_TO_CASH'
    )
    .reduce((s, v) => s + Number(v.amount || 0), 0);

  const contraBankToCashInflows = dayVouchers
    .filter((v) => v.voucherType === 'CONTRA_BANK_TO_CASH' && v.paymentMode !== 'CASH')
    .reduce((s, v) => s + Number(v.amount || 0), 0);

  const cashPurchaseReturnRefunds = returnNotes
    .filter(
      (n) =>
        (n.noteDate || n.returnDate || '').slice(0, 10) === targetDate &&
        n.noteType === 'DEBIT_NOTE' &&
        (n.settlementMode || n.refundMode) === 'CASH'
    )
    .reduce((s, n) => s + Number(n.totalAmount || 0), 0);

  const voucherOutflows = dayCashVouchers
    .filter(
      (v) =>
        (v.voucherType === 'EXPENSE' && !isSupplierCommissionVoucher(v)) ||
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
    .reduce((s, tx) => {
      const txTot = Number(tx.totalAmount || 0);
      const rawComm = Math.max(0, Number(tx.commissionAmount || 0));
      const commMode = tx.commissionMode || 'DEDUCT_BILL';
      const deducted = rawComm > 0 && commMode === 'DEDUCT_BILL' ? Math.min(txTot, rawComm) : 0;
      return s + Math.max(0, txTot - deducted);
    }, 0);

  const cashGstChallans = gstPayments
    .filter(
      (p) =>
        (p.paymentDate || '').slice(0, 10) === targetDate &&
        (p.paymentSource || p.paymentMode) === 'CASH'
    )
    .reduce((s, p) => s + Number(p.totalPaid || 0), 0);

  const cashSaleRefunds = returnNotes
    .filter(
      (n) =>
        (n.noteDate || n.returnDate || '').slice(0, 10) === targetDate &&
        n.noteType === 'CREDIT_NOTE' &&
        (n.settlementMode || n.refundMode) === 'CASH'
    )
    .reduce((s, n) => s + Number(n.totalAmount || 0), 0);

  const cashFixedAssets = fixedAssets
    .filter(
      (fa) =>
        (fa.purchaseDate || fa.acquisitionDate || '').slice(0, 10) === targetDate &&
        (fa.fundingSource || fa.paymentMode) === 'CASH'
    )
    .reduce((s, fa) => s + Number(fa.purchaseCost ?? fa.costValue ?? 0), 0);

  const inflows = r2(voucherInflows + contraBankToCashInflows + cashPurchaseReturnRefunds);
  const outflows = r2(
    voucherOutflows + cashPurchases + cashGstChallans + cashSaleRefunds + cashFixedAssets
  );
  const availableCash = r2(cashSales + extraCashAdded + inflows - outflows);

  return {
    cashSales: r2(cashSales),
    upiSales: r2(upiSales),
    creditSales: r2(creditSales),
    invoiceCount: invoiceMap.size,
    extraCashAdded,
    extraCashAddedCount: extraCashVouchers.length,
    extraCashVouchers,
    inflows,
    outflows,
    availableCash,
  };
}
