import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, Download, PlusCircle, CheckCircle2, X, Zap, HelpCircle } from 'lucide-react';
import { CompleteInvoice, SocietyProfile } from '../types';
import { formatQuantityWithSubunit } from '../utils/looseBarcode';
import {
  printElement,
  printReceiptDirectThermal,
  isDirectThermalSupported,
} from '../utils/print';

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: CompleteInvoice | null;
  society: SocietyProfile;
  onNewSale: () => void;
}

const AUTO_PRINT_KEY = 'nabkul_auto_print_receipt_v1';

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  isOpen,
  onClose,
  invoice,
  society,
  onNewSale,
}) => {
  const [digitalQrUrl, setDigitalQrUrl] = useState<string>('');
  const [paperFormat, setPaperFormat] = useState<'80mm' | '58mm' | 'A4'>('80mm');
  const [autoPrintEnabled, setAutoPrintEnabled] = useState<boolean>(false);
  const [showPrinterGuide, setShowPrinterGuide] = useState<boolean>(false);
  const [directPrintNotice, setDirectPrintNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isDirectPrinting, setIsDirectPrinting] = useState<boolean>(false);
  const lastAutoPrintedInvoiceRef = useRef<string | null>(null);

  useEffect(() => {
    if (invoice) {
      const payload = JSON.stringify({
        org: society.name,
        gstin: society.gstin || '',
        inv: invoice.invoiceNo,
        date: invoice.saleDate,
        total: invoice.grandTotal,
        mode: invoice.paymentMode,
      });

      QRCode.toDataURL(payload, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      })
        .then((url) => setDigitalQrUrl(url))
        .catch(() => {});
    }
  }, [invoice, society.name, society.gstin]);

  // Automatically trigger print once per opened invoice when Auto-Print is ON
  useEffect(() => {
    if (!isOpen || !invoice || !autoPrintEnabled) return;
    if (lastAutoPrintedInvoiceRef.current === invoice.invoiceNo) return;
    lastAutoPrintedInvoiceRef.current = invoice.invoiceNo;

    const timer = window.setTimeout(() => {
      printElement('printable-receipt', paperFormat);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [isOpen, invoice, autoPrintEnabled, paperFormat]);

  useEffect(() => {
    if (!isOpen) {
      setDirectPrintNotice(null);
      setShowPrinterGuide(false);
    }
  }, [isOpen]);

  if (!isOpen || !invoice) return null;

  const effectiveTaxableBase = Number((invoice.baseAmount ?? invoice.subtotal ?? 0).toFixed(2));
  const computedRawBeforeRound =
    invoice.baseAmount !== undefined
      ? Number((invoice.baseAmount + (invoice.totalGst || 0)).toFixed(2))
      : Number((invoice.subtotal - (invoice.discount || 0)).toFixed(2));
  const displayRoundOff =
    invoice.roundOff !== undefined
      ? Number(invoice.roundOff.toFixed(2))
      : Number((invoice.grandTotal - computedRawBeforeRound).toFixed(2));
  const grossExGstBeforeDiscount =
    invoice.discount > 0 ? Number((effectiveTaxableBase + invoice.discount).toFixed(2)) : effectiveTaxableBase;

  const handlePrint = () => {
    printElement('printable-receipt', paperFormat);
  };

  const handleDirectThermalPrint = async () => {
    setDirectPrintNotice(null);
    setIsDirectPrinting(true);
    const result = await printReceiptDirectThermal(invoice, society, paperFormat);
    setIsDirectPrinting(false);
    setDirectPrintNotice({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
    if (!result.ok && result.fallbackRecommended) {
      window.setTimeout(() => {
        printElement('printable-receipt', paperFormat);
      }, 150);
    }
  };

  const handleToggleAutoPrint = (checked: boolean) => {
    setAutoPrintEnabled(checked);
  };

  const handleDownloadTxt = () => {
    const lines = [
      '========================================',
      `       ${society.name.toUpperCase()}       `,
      `    ${society.address}    `,
      society.regNo ? `Reg: ${society.regNo}` : '',
      society.email ? `Email: ${society.email}` : '',
      society.gstin ? `Society GSTIN: ${society.gstin}` : '',
      '========================================',
      `TAX INVOICE / RETAIL MEMO`,
      `Invoice No: ${invoice.invoiceNo}`,
      `Date: ${invoice.saleDate}`,
      `Cashier: ${invoice.cashier}`,
      `Customer: ${invoice.customerName}`,
      invoice.buyerGstin ? `Buyer GSTIN: ${invoice.buyerGstin}` : '',
      `Payment: ${invoice.paymentMode}`,
      invoice.upiTxnRef ? `UPI Ref: ${invoice.upiTxnRef}` : '',
      '----------------------------------------',
      'ITEM                 HSN    QTY    TOTAL',
      '----------------------------------------',
      ...invoice.items.map((it) => {
        const hsn = (it.hsnCode || '-').padEnd(6).slice(0, 6);
        return `${it.productName.padEnd(20).slice(0, 20)} ${hsn} ${it.quantity} ${it.unitType.padEnd(3)} ₹${it.lineTotal.toFixed(2)}`;
      }),
      '----------------------------------------',
      invoice.discount > 0
        ? `Gross Value (Excl. GST):     ₹${grossExGstBeforeDiscount.toFixed(2)}`
        : '',
      invoice.discount > 0
        ? `Bill Discount Allowed:      -₹${invoice.discount.toFixed(2)}`
        : '',
      `Taxable Base (Excl. GST):    ₹${effectiveTaxableBase.toFixed(2)}`,
      (invoice.totalGst || 0) > 0
        ? `CGST:                        ₹${(invoice.cgstAmount ?? (invoice.totalGst || 0) / 2).toFixed(2)}`
        : '',
      (invoice.totalGst || 0) > 0
        ? `SGST:                        ₹${(invoice.sgstAmount ?? (invoice.totalGst || 0) / 2).toFixed(2)}`
        : '',
      (invoice.totalGst || 0) > 0
        ? `Total GST Charge:            ₹${(invoice.totalGst || 0).toFixed(2)}`
        : '',
      displayRoundOff !== 0
        ? `Round Off Adjustment:        ${displayRoundOff > 0 ? '+' : '-'}₹${Math.abs(displayRoundOff).toFixed(2)}`
        : '',
      `NET PAYABLE (ROUNDED):       ₹${invoice.grandTotal.toFixed(2)}`,
      invoice.paymentMode === 'SPLIT'
        ? `Paid Cash: ₹${(invoice.cashPaid || 0).toFixed(2)} | Paid UPI: ₹${(invoice.upiPaid || 0).toFixed(2)}`
        : '',
      invoice.paymentMode === 'CREDIT'
        ? `Cash Down: ₹${(invoice.cashPaid || 0).toFixed(2)} | Credit Due: ₹${(invoice.creditDue || invoice.grandTotal).toFixed(2)}`
        : '',
      invoice.paymentMode === 'CASH' && invoice.tenderedCash
        ? `Cash Tendered:               ₹${invoice.tenderedCash.toFixed(2)}\nChange Returned:             ₹${(invoice.changeDue || 0).toFixed(2)}`
        : '',
      '========================================',
      '   THANK YOU FOR SUPPORTING COOPERATIVE  ',
      '   BERACHAMPA · DIST. NORTH 24 PARGANAS  ',
      '========================================',
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Invoice_${invoice.invoiceNo.replace(/\//g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const widthClass =
    paperFormat === '58mm'
      ? 'max-w-[260px]'
      : paperFormat === 'A4'
      ? 'max-w-2xl'
      : 'max-w-sm';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className={`bg-white rounded-2xl ${
          paperFormat === 'A4' ? 'max-w-3xl' : 'max-w-md'
        } w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]`}
      >
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm">Sale Completed · Tax Invoice Ready</h3>
          </div>
          <div className="flex items-center gap-2">
            <div className="bg-slate-800 p-0.5 rounded-lg border border-slate-700 flex items-center text-[10px] font-bold">
              {(['58mm', '80mm', 'A4'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setPaperFormat(fmt)}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    paperFormat === fmt ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="group flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-xs font-bold border border-slate-700 hover:border-rose-500 transition-all cursor-pointer"
            >
              <X className="w-4 h-4 text-rose-400 group-hover:text-white" />
              <span>Close ✕</span>
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto bg-slate-100 flex-1">
          <div
            id="printable-receipt"
            className={`thermal-receipt-print bg-white p-5 rounded-xl border border-slate-300 shadow-sm text-xs text-black mx-auto tabular-nums ${widthClass}`}
          >
            {/* Header */}
            <div className="receipt-divider text-center pb-3 border-b-2 border-dashed border-black">
              <h2 className="font-black text-[15px] leading-snug text-black uppercase tracking-wide">
                {society.name}
              </h2>
              <p className="text-[11px] font-semibold text-black leading-snug mt-1">
                {society.address}
              </p>
              {society.regNo && (
                <p className="text-[11px] font-semibold text-black leading-snug">
                  Reg: {society.regNo}
                </p>
              )}
              {society.email && (
                <p className="text-[11px] font-semibold text-black leading-snug">
                  Email: {society.email}
                </p>
              )}
              {society.gstin && (
                <p className="text-[11px] font-bold text-black mt-1">
                  GSTIN: {society.gstin} {society.stateCode ? `(State: ${society.stateCode})` : ''}
                </p>
              )}
              <div className="receipt-banner mt-2 text-[11px] font-extrabold text-black bg-emerald-50 border-y border-black py-1 tracking-wide">
                GST TAX INVOICE / RETAIL MEMO
              </div>
            </div>

            {/* Bill Info */}
            <div className="receipt-divider py-2.5 border-b-2 border-dashed border-black text-[11px] leading-snug space-y-1 text-black">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Invoice No:</span>
                <span className="font-bold text-right">{invoice.invoiceNo}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Date/Time:</span>
                <span className="font-bold text-right">{invoice.saleDate}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Customer:</span>
                <span className="font-bold truncate max-w-[190px] text-right">{invoice.customerName}</span>
              </div>
              {invoice.buyerGstin && (
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">Buyer GSTIN:</span>
                  <span className="font-bold text-right">{invoice.buyerGstin}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Payment Mode:</span>
                <span className="font-extrabold text-right">{invoice.paymentMode}</span>
              </div>
              {invoice.upiTxnRef && (
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">UPI Ref / UTR:</span>
                  <span className="font-bold text-[10.5px] text-right break-all">{invoice.upiTxnRef}</span>
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="receipt-divider py-2.5 border-b-2 border-dashed border-black">
              <table className="w-full text-[11px] text-black border-collapse">
                <thead>
                  <tr className="border-b-2 border-black text-black text-left">
                    <th className="pb-1 font-extrabold">Item / HSN</th>
                    <th className="pb-1 text-center font-extrabold">Qty</th>
                    <th className="pb-1 text-right font-extrabold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/30">
                  {invoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 pr-2 font-bold leading-tight text-black">
                        <div>{item.productName}</div>
                        <div className="receipt-subtext text-[10.5px] font-semibold text-black mt-0.5">
                          {item.hsnCode ? `HSN: ${item.hsnCode} · ` : ''}
                          {item.gstPercent ? `GST ${item.gstPercent}%` : '0% GST'}
                        </div>
                      </td>
                      <td className="py-1.5 px-1.5 text-center whitespace-nowrap font-bold text-black">
                        {formatQuantityWithSubunit(item.quantity, item.unitType)}
                      </td>
                      <td className="py-1.5 text-right font-bold whitespace-nowrap text-black">
                        ₹{item.lineTotal.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="receipt-divider py-2.5 border-b-2 border-dashed border-black space-y-1 text-[11px] text-black">
              {invoice.discount > 0 && (
                <>
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>Gross Value (Excl. GST):</span>
                    <span>₹{grossExGstBeforeDiscount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span>- Bill Discount Allowed:</span>
                    <span>-₹{invoice.discount.toFixed(2)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between gap-2 font-semibold">
                <span>Taxable Base (Excl. GST):</span>
                <span className="font-bold">₹{effectiveTaxableBase.toFixed(2)}</span>
              </div>
              {(invoice.totalGst || 0) > 0 && (
                <>
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>CGST:</span>
                    <span className="font-bold">
                      ₹{(invoice.cgstAmount ?? (invoice.totalGst || 0) / 2).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>SGST:</span>
                    <span className="font-bold">
                      ₹{(invoice.sgstAmount ?? (invoice.totalGst || 0) / 2).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span>+ Total Output GST:</span>
                    <span>₹{(invoice.totalGst || 0).toFixed(2)}</span>
                  </div>
                </>
              )}
              {displayRoundOff !== 0 && (
                <div className="flex justify-between gap-2 font-bold">
                  <span>+ Round Off Adjustment:</span>
                  <span>
                    {displayRoundOff > 0
                      ? `+₹${displayRoundOff.toFixed(2)}`
                      : `-₹${Math.abs(displayRoundOff).toFixed(2)}`}
                  </span>
                </div>
              )}
              <div className="receipt-total flex justify-between gap-2 font-black text-[14px] pt-1.5 mt-1 border-t-2 border-black text-black">
                <span>NET PAYABLE (ROUNDED):</span>
                <span className="whitespace-nowrap">₹{invoice.grandTotal.toFixed(2)}</span>
              </div>

              {invoice.paymentMode === 'SPLIT' && (
                <div className="pt-1.5 mt-1 border-t border-black text-[11px] font-semibold text-black space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span>Paid by Cash:</span>
                    <span className="font-bold">₹{(invoice.cashPaid || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Paid by UPI QR:</span>
                    <span className="font-bold">₹{(invoice.upiPaid || 0).toFixed(2)}</span>
                  </div>
                </div>
              )}

              {invoice.paymentMode === 'CREDIT' && (
                <div className="pt-1.5 mt-1 border-t border-black text-[11px] font-semibold text-black space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span>Cash Down-Payment:</span>
                    <span className="font-bold">₹{(invoice.cashPaid || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span>Member Credit Due (Sundry Debtors):</span>
                    <span>₹{(invoice.creditDue ?? invoice.grandTotal).toFixed(2)}</span>
                  </div>
                </div>
              )}

              {invoice.paymentMode === 'CASH' && invoice.tenderedCash && (
                <div className="pt-1.5 mt-1 border-t border-black text-[11px] font-semibold text-black space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span>Cash Tendered:</span>
                    <span className="font-bold">₹{invoice.tenderedCash.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold text-black">
                    <span>Change Returned:</span>
                    <span>₹{(invoice.changeDue || 0).toFixed(2)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 text-center flex flex-col items-center text-black">
              {digitalQrUrl && (
                <img
                  src={digitalQrUrl}
                  alt="Invoice QR"
                  className="receipt-qr w-28 h-28 bg-white border border-black p-1"
                  style={{ imageRendering: 'pixelated' }}
                />
              )}
              <p className="text-[10.5px] font-semibold text-black mt-1.5">
                Scan for digital e-invoice verification
              </p>
              <p className="text-[11px] font-bold text-black mt-1.5 leading-snug">
                Thank you for patronizing {society.name}!
              </p>
            </div>
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 border-t border-slate-200 space-y-2.5">
          {directPrintNotice && (
            <div
              className={`px-3 py-2 rounded-lg text-[11px] font-semibold border flex flex-wrap items-center justify-between gap-2 ${
                directPrintNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <span>{directPrintNotice.text}</span>
              {directPrintNotice.type === 'error' && (
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[10.5px] font-bold shrink-0 cursor-pointer"
                >
                  {paperFormat === 'A4' ? 'Print (A4)' : `Print Thermal (${paperFormat})`}
                </button>
              )}
            </div>
          )}

          {showPrinterGuide && (
            <div className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] space-y-1.5 border border-slate-700">
              <div className="font-bold text-emerald-300 flex items-center justify-between">
                <span>How to Print Directly to Your Thermal Printer</span>
                <button
                  type="button"
                  onClick={() => setShowPrinterGuide(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="text-slate-300 leading-relaxed">
                <strong>1. Standard USB Thermal Printer (Recommended):</strong> Click{' '}
                <strong>{paperFormat === 'A4' ? 'Print (A4)' : `Print Thermal (${paperFormat})`}</strong> → select your{' '}
                <strong>Thermal / POS Printer</strong> (Epson, TVS, Xprinter, Rugtek, etc.) once. Chrome remembers it automatically. Set <strong>Scale: 100% / Default</strong> and uncheck <strong>Background graphics</strong>.
              </p>
              <p className="text-slate-300 leading-relaxed">
                <strong>2. Instant Zero-Dialog Auto Print (POS Counter):</strong> Launch Chrome with{' '}
                <code className="px-1 py-0.5 rounded bg-slate-800 text-amber-300 font-mono-code">
                  --kiosk-printing
                </code>{' '}
                (in Chrome desktop shortcut Target) and turn ON <strong>Auto-Print</strong> below. Receipts will print immediately without any popup!
              </p>
              {isDirectThermalSupported() && (
                <p className="text-slate-300 leading-relaxed">
                  <strong>3. Raw COM / Serial / Bluetooth SPP Only:</strong> Click <strong>Direct Serial</strong> only if your printer appears as a COM/Serial port in Windows Device Manager (normal USB printer drivers will show &ldquo;No compatible devices found&rdquo; in Chrome&rsquo;s serial picker).
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-300" />
                <span>{paperFormat === 'A4' ? 'Print (A4)' : `Print Thermal (${paperFormat})`}</span>
              </button>

              {isDirectThermalSupported() && (
                <button
                  type="button"
                  onClick={handleDirectThermalPrint}
                  disabled={isDirectPrinting}
                  className="px-2.5 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors shadow-xs cursor-pointer"
                  title="Only for COM / USB-Serial / Bluetooth-SPP ESC/POS printers. Standard Windows USB printers should use Print Thermal."
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{isDirectPrinting ? 'Connecting...' : 'Direct Serial'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadTxt}
                className="px-2.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-slate-600" />
                <span>Close</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNewSale();
                }}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>New Sale</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-[11px]">
            <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoPrintEnabled}
                onChange={(e) => handleToggleAutoPrint(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Auto-Print receipt immediately after checkout</span>
            </label>

            <button
              type="button"
              onClick={() => setShowPrinterGuide((prev) => !prev)}
              className="text-sky-700 hover:text-sky-900 font-bold flex items-center gap-1 hover:underline cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Direct Printer Setup</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
