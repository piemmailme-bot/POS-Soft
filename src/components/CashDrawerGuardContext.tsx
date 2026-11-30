import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, Banknote, CheckCircle2, PlusCircle, Wallet, X } from 'lucide-react';
import {
  AccountLedgerVoucher,
  FixedAsset,
  GstTaxPaymentRecord,
  PurchaseTransaction,
  ReturnNote,
  SaleTransactionItem,
} from '../types';
import { computeDayCashDrawerFigures, DayCashDrawerFigures } from '../utils/cashDrawer';
import { getIstDateStr } from '../utils/dateUtils';

export interface CashPaymentCheckOptions {
  amount: number;
  date?: string;
  purpose: string;
  payee?: string;
}

interface PendingCashConfirmation {
  amount: number;
  date: string;
  availableInDrawer: number;
  extraCashNeeded: number;
  purpose: string;
  payee?: string;
  resolve: (confirmed: boolean) => void;
}

interface CashDrawerGuardContextValue {
  getDayFigures: (targetDate?: string) => DayCashDrawerFigures;
  getAvailableDrawerCash: (targetDate?: string) => number;
  confirmCashPayment: (options: CashPaymentCheckOptions) => Promise<boolean>;
}

const defaultFigures: DayCashDrawerFigures = {
  cashSales: 0,
  upiSales: 0,
  creditSales: 0,
  invoiceCount: 0,
  extraCashAdded: 0,
  extraCashAddedCount: 0,
  extraCashVouchers: [],
  inflows: 0,
  outflows: 0,
  availableCash: 0,
};

const CashDrawerGuardContext = createContext<CashDrawerGuardContextValue>({
  getDayFigures: () => defaultFigures,
  getAvailableDrawerCash: () => 0,
  confirmCashPayment: async () => true,
});

export const useCashDrawerGuard = () => useContext(CashDrawerGuardContext);

interface CashDrawerGuardProviderProps {
  ledger: SaleTransactionItem[];
  accountVouchers: AccountLedgerVoucher[];
  purchaseTransactions: PurchaseTransaction[];
  gstPayments: GstTaxPaymentRecord[];
  returnNotes: ReturnNote[];
  fixedAssets: FixedAsset[];
  onAddAccountVoucher: (
    voucher: Omit<AccountLedgerVoucher, 'id' | 'performedBy'>
  ) => Promise<boolean>;
  children: React.ReactNode;
}

const r2 = (n: number) => Number((Number(n) || 0).toFixed(2));

const fmtRs = (n: number) =>
  `₹${Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const CashDrawerGuardProvider: React.FC<CashDrawerGuardProviderProps> = ({
  ledger,
  accountVouchers,
  purchaseTransactions,
  gstPayments,
  returnNotes,
  fixedAssets,
  onAddAccountVoucher,
  children,
}) => {
  const [pendingConfirm, setPendingConfirm] = useState<PendingCashConfirmation | null>(null);
  const [isAddingTopUp, setIsAddingTopUp] = useState(false);
  const [topUpError, setTopUpError] = useState<string | null>(null);

  const getDayFigures = useCallback(
    (targetDate?: string): DayCashDrawerFigures => {
      const dateStr = (targetDate || getIstDateStr()).slice(0, 10);
      return computeDayCashDrawerFigures({
        targetDate: dateStr,
        ledger,
        accountVouchers,
        purchaseTransactions,
        gstPayments,
        returnNotes,
        fixedAssets,
      });
    },
    [ledger, accountVouchers, purchaseTransactions, gstPayments, returnNotes, fixedAssets]
  );

  const getAvailableDrawerCash = useCallback(
    (targetDate?: string): number => {
      return getDayFigures(targetDate).availableCash;
    },
    [getDayFigures]
  );

  const confirmCashPayment = useCallback(
    (options: CashPaymentCheckOptions): Promise<boolean> => {
      const amount = r2(Math.max(0, Number(options.amount || 0)));
      if (amount <= 0) return Promise.resolve(true);

      const dateStr = (options.date || getIstDateStr()).slice(0, 10);
      const availableInDrawer = getAvailableDrawerCash(dateStr);

      // Sufficient cash already in drawer — proceed directly without popup
      if (amount <= availableInDrawer + 0.009) {
        return Promise.resolve(true);
      }

      const effectiveAvailable = Math.max(0, availableInDrawer);
      const extraCashNeeded = r2(Math.max(0, amount - effectiveAvailable));

      return new Promise<boolean>((resolve) => {
        setTopUpError(null);
        setPendingConfirm({
          amount,
          date: dateStr,
          availableInDrawer,
          extraCashNeeded,
          purpose: options.purpose,
          payee: options.payee,
          resolve,
        });
      });
    },
    [getAvailableDrawerCash]
  );

  const handleCancel = () => {
    if (isAddingTopUp) return;
    const current = pendingConfirm;
    setPendingConfirm(null);
    setTopUpError(null);
    current?.resolve(false);
  };

  const handleConfirmAddCash = async () => {
    if (!pendingConfirm || isAddingTopUp) return;
    setIsAddingTopUp(true);
    setTopUpError(null);

    try {
      const dateStamp = pendingConfirm.date.replace(/-/g, '');
      const suffix = String(Date.now()).slice(-4);
      const saved = await onAddAccountVoucher({
        voucherNo: `DRW-${dateStamp}-${suffix}`,
        voucherDate: pendingConfirm.date,
        voucherType: 'DRAWER_TOPUP',
        ledgerHead: 'Extra Cash Added to Drawer',
        amount: pendingConfirm.extraCashNeeded,
        paymentMode: 'CASH',
        payeeOrPayer: pendingConfirm.payee || 'Counter Cash Drawer Top-Up',
        narration: `Auto extra cash added to drawer for ${pendingConfirm.purpose} (Drawer had ${
          pendingConfirm.availableInDrawer < 0 ? '-' : ''
        }${fmtRs(pendingConfirm.availableInDrawer)}, Payment ${fmtRs(pendingConfirm.amount)})`,
      });

      if (!saved) {
        setTopUpError('Could not save Extra Cash Top-Up to database. Transaction cancelled.');
        setIsAddingTopUp(false);
        return;
      }

      const current = pendingConfirm;
      setPendingConfirm(null);
      setIsAddingTopUp(false);
      setTopUpError(null);
      current.resolve(true);
    } catch (err: any) {
      setTopUpError(err?.message || 'Failed to add extra cash to drawer. Please retry.');
      setIsAddingTopUp(false);
    }
  };

  return (
    <CashDrawerGuardContext.Provider
      value={{ getDayFigures, getAvailableDrawerCash, confirmCashPayment }}
    >
      {children}

      {/* Global Cash Drawer Shortfall Confirmation Pop-up */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border-2 border-amber-400 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 bg-amber-950 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm leading-tight">
                    Insufficient Cash in Drawer
                  </h4>
                  <p className="text-[10.5px] text-amber-200">
                    Confirm adding extra cash to drawer before paying
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                disabled={isAddingTopUp}
                className="p-1 rounded-lg text-amber-200 hover:bg-amber-900 hover:text-white cursor-pointer"
                title="Cancel transaction"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-3 text-xs">
              <div className="text-slate-700 leading-relaxed">
                Transaction payment amount exceeds the cash currently available in the counter drawer for{' '}
                <strong className="font-mono-code text-slate-900">{pendingConfirm.date}</strong>.
              </div>

              {/* 3-Row Breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200 font-mono-code">
                <div className="px-3 py-2 flex items-center justify-between">
                  <span className="font-sans text-[11px] font-semibold text-slate-600">
                    Cash Available in Drawer
                  </span>
                  <span
                    className={`font-extrabold text-xs ${
                      pendingConfirm.availableInDrawer <= 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {pendingConfirm.availableInDrawer < 0 ? '-' : ''}
                    {fmtRs(pendingConfirm.availableInDrawer)}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between">
                  <span className="font-sans text-[11px] font-semibold text-slate-600">
                    Cash Payment Amount
                  </span>
                  <span className="font-extrabold text-xs text-slate-900">
                    {fmtRs(pendingConfirm.amount)}
                  </span>
                </div>
                <div className="px-3 py-2.5 bg-amber-50 flex items-center justify-between">
                  <span className="font-sans text-[11px] font-extrabold text-amber-950 flex items-center gap-1">
                    <PlusCircle className="w-3.5 h-3.5 text-amber-600" />
                    <span>Extra Cash to Add to Drawer</span>
                  </span>
                  <span className="font-black text-sm text-amber-900">
                    +{fmtRs(pendingConfirm.extraCashNeeded)}
                  </span>
                </div>
              </div>

              <div className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900 leading-snug">
                <strong>For:</strong> {pendingConfirm.purpose}
                <br />
                If you agree, <strong>{fmtRs(pendingConfirm.extraCashNeeded)}</strong> will be added to
                the Cash Drawer and shown automatically in a separate space (
                <strong>Extra Cash Added to Drawer</strong>) in the Daily Z-Report.
              </div>

              {topUpError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-[11px] font-bold text-rose-800">
                  {topUpError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isAddingTopUp}
                  className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-300 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAddCash}
                  disabled={isAddingTopUp}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Banknote className="w-4 h-4" />
                  <span>
                    {isAddingTopUp
                      ? 'Adding Cash...'
                      : `Confirm & Add ${fmtRs(pendingConfirm.extraCashNeeded)}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </CashDrawerGuardContext.Provider>
  );
};

interface CashDrawerBalanceBannerProps {
  amount?: number;
  date?: string;
  compact?: boolean;
  className?: string;
}

export const CashDrawerBalanceBanner: React.FC<CashDrawerBalanceBannerProps> = ({
  amount = 0,
  date,
  compact = false,
  className = '',
}) => {
  const { getAvailableDrawerCash } = useCashDrawerGuard();
  const effectiveDate = (date || getIstDateStr()).slice(0, 10);
  const available = getAvailableDrawerCash(effectiveDate);
  const payAmt = r2(Math.max(0, Number(amount || 0)));
  const isShort = payAmt > 0 && payAmt > available + 0.009;
  const shortfall = isShort ? r2(Math.max(0, payAmt - Math.max(0, available))) : 0;

  return (
    <div
      className={`rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
        compact ? 'px-2.5 py-1.5 text-[10.5px]' : 'px-3 py-2 text-[11px]'
      } ${
        isShort
          ? 'bg-amber-50 border-amber-300 text-amber-950'
          : 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
      } ${className}`}
    >
      <div className="flex items-center gap-1.5 font-semibold">
        <Wallet
          className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 ${
            isShort ? 'text-amber-600' : 'text-emerald-600'
          }`}
        />
        <span>Cash Available in Drawer ({effectiveDate}):</span>
        <strong
          className={`font-mono-code font-black ${
            available <= 0 ? 'text-rose-700' : 'text-emerald-800'
          }`}
        >
          {available < 0 ? '-' : ''}
          {fmtRs(available)}
        </strong>
      </div>

      {payAmt > 0 &&
        (isShort ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-200/80 text-amber-950 font-bold font-mono-code text-[10px]">
            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
            <span>Short by {fmtRs(shortfall)} — popup will confirm adding extra cash</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
            <span>Sufficient cash in drawer</span>
          </span>
        ))}
    </div>
  );
};
