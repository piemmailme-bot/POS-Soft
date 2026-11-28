import { SaleTransactionItem } from '../types';

export interface GroupedInvoiceSummary {
  invoiceNo: string;
  saleId: number;
  saleDate: string;
  dateOnly: string;
  customerName: string;
  customerId?: string;
  cashierName: string;
  paymentMode: string;
  baseTotal: number;
  totalGst: number;
  rawTotal: number;
  roundOff: number;
  grandTotal: number;
  cashPortion: number;
  upiPortion: number;
  creditPortion: number;
  discountAmt: number;
  itemCount: number;
  items: SaleTransactionItem[];
}

const r2 = (n: number): number => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export function extractSaleDateStr(row: Pick<SaleTransactionItem, 'saleDate' | 'date'>): string {
  const raw = String(row.saleDate || row.date || '').trim();
  const datePart = raw.split(' ')[0] || raw.split('T')[0] || raw;
  return datePart.slice(0, 10);
}

/**
 * Groups raw SaleTransactionItem rows by invoiceNo and computes the exact
 * rounded grandTotal (Math.ceil, matching POS checkout, InvoiceManager, and BalanceSheetManager)
 * plus exact Cash / UPI / Credit split portions.
 */
export function groupLedgerToInvoices(rows: SaleTransactionItem[]): GroupedInvoiceSummary[] {
  const map = new Map<string, SaleTransactionItem[]>();

  for (const row of rows) {
    const invKey = (row.invoiceNo || '').trim() || `ROW-${row.saleItemId || row.id || Math.random()}`;
    const list = map.get(invKey);
    if (list) {
      list.push(row);
    } else {
      map.set(invKey, [row]);
    }
  }

  return Array.from(map.entries()).map(([invKey, items]) => {
    const first = items[0];
    const dateOnly = extractSaleDateStr(first);

    const rawItemsTotal = r2(items.reduce((sum, i) => sum + Number(i.lineTotal || 0), 0));
    const totalGst = r2(items.reduce((sum, i) => sum + Number(i.totalGstAmount || 0), 0));
    const rawBaseSum = items.reduce(
      (sum, i) =>
        sum +
        (i.baseAmount !== undefined
          ? Number(i.baseAmount)
          : i.sellingPriceWD !== undefined
          ? Number(i.sellingPriceWD) * Number(i.quantity || 0)
          : Number(i.lineTotal || 0)),
      0
    );
    const baseTotal = r2(rawBaseSum > 0 ? rawBaseSum : Math.max(0, rawItemsTotal - totalGst));
    const expectedRawFromParts = r2(baseTotal + totalGst);

    // Handle both multi-item / unrounded line-item sums and single-row fallback records already rounded up
    const isAlreadyRoundedSingleRow =
      items.length === 1 &&
      expectedRawFromParts > 0 &&
      rawItemsTotal > expectedRawFromParts &&
      rawItemsTotal === Math.ceil(expectedRawFromParts);

    const rawTotal = isAlreadyRoundedSingleRow ? expectedRawFromParts : rawItemsTotal;
    const grandTotal = Math.ceil(rawTotal);
    const roundOff = r2(grandTotal - rawTotal);

    const paymentMode = String(first.paymentMode || 'CASH').trim().toUpperCase();

    const findNum = (getter: (item: SaleTransactionItem) => number | undefined): number | undefined => {
      for (const it of items) {
        const val = getter(it);
        if (val !== undefined && val !== null && Number.isFinite(Number(val))) {
          return Number(val);
        }
      }
      return undefined;
    };

    const savedCashPaid = findNum((it) => it.cashPaid);
    const savedUpiPaid = findNum((it) => it.upiPaid);
    const savedCreditDue = findNum((it) => it.creditDue);

    let cashPortion = 0;
    let upiPortion = 0;
    let creditPortion = 0;

    if (paymentMode === 'CASH') {
      cashPortion = grandTotal;
    } else if (paymentMode === 'UPI') {
      upiPortion = grandTotal;
    } else if (paymentMode === 'SPLIT') {
      if (
        savedCashPaid !== undefined &&
        savedUpiPaid !== undefined &&
        Math.abs(r2(savedCashPaid + savedUpiPaid) - grandTotal) <= 0.01
      ) {
        cashPortion = r2(Math.max(0, savedCashPaid));
        upiPortion = r2(Math.max(0, savedUpiPaid));
      } else if (savedCashPaid !== undefined) {
        cashPortion = r2(Math.min(grandTotal, Math.max(0, savedCashPaid)));
        upiPortion = r2(Math.max(0, grandTotal - cashPortion));
      } else if (savedUpiPaid !== undefined) {
        upiPortion = r2(Math.min(grandTotal, Math.max(0, savedUpiPaid)));
        cashPortion = r2(Math.max(0, grandTotal - upiPortion));
      } else {
        cashPortion = Math.round(grandTotal / 2);
        upiPortion = r2(Math.max(0, grandTotal - cashPortion));
      }
    } else if (paymentMode === 'CREDIT') {
      if (savedCashPaid !== undefined) {
        cashPortion = r2(Math.min(grandTotal, Math.max(0, savedCashPaid)));
        creditPortion = r2(Math.max(0, grandTotal - cashPortion));
      } else if (savedCreditDue !== undefined) {
        creditPortion = r2(Math.min(grandTotal, Math.max(0, savedCreditDue)));
        cashPortion = r2(Math.max(0, grandTotal - creditPortion));
      } else {
        creditPortion = grandTotal;
      }
    } else {
      upiPortion = grandTotal;
    }

    const discountAmt = r2(items.reduce((sum, i) => sum + Number(i.memberDiscount || 0), 0));

    return {
      invoiceNo: first.invoiceNo || invKey,
      saleId: first.saleId,
      saleDate: first.saleDate || first.date || dateOnly,
      dateOnly,
      customerName: first.customerName || 'Walk-in Customer',
      customerId: first.customerId,
      cashierName: (first.cashierName || 'Subrata Roy').trim(),
      paymentMode,
      baseTotal,
      totalGst,
      rawTotal,
      roundOff,
      grandTotal,
      cashPortion,
      upiPortion,
      creditPortion,
      discountAmt,
      itemCount: items.length,
      items,
    };
  });
}
