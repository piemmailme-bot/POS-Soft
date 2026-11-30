import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Building2,
  Save,
  AlertCircle,
  CheckCircle2,
  Landmark,
  ShieldCheck,
  User,
  Phone,
  MapPin,
  Wallet,
  FileText,
  Lock,
} from 'lucide-react';
import {
  AccountLedgerVoucher,
  OpeningBalanceType,
  PartyAccount,
  SupplierCategory,
} from '../types';
import {
  checkDuplicateSupplier,
  generateNextSupplierCode,
  INDIAN_STATES,
  SUPPLIER_CATEGORIES,
  SupplierLedgerSummary,
} from '../utils/supplierLedger';
import { getIstDateStr } from '../utils/dateUtils';
import { CashDrawerBalanceBanner, useCashDrawerGuard } from './CashDrawerGuardContext';

export interface SupplierSaveResult {
  success: boolean;
  error?: string;
  party?: PartyAccount;
}

export interface SupplierEditEntrySummary {
  cashAmount: number;
  bankAmount: number;
  commissionAmount: number;
}

interface SupplierFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingSuppliers: PartyAccount[];
  supplierToEdit?: PartyAccount | null;
  supplierLedgerSummary?: SupplierLedgerSummary | null;
  onSaveSupplier: (supplier: PartyAccount) => Promise<SupplierSaveResult>;
  onAddAccountVoucher?: (
    voucher: Omit<AccountLedgerVoucher, 'id' | 'performedBy'>
  ) => Promise<boolean>;
  onSavedCallback?: (saved: PartyAccount, entries?: SupplierEditEntrySummary) => void;
}

export const SupplierFormModal: React.FC<SupplierFormModalProps> = ({
  isOpen,
  onClose,
  existingSuppliers,
  supplierToEdit,
  supplierLedgerSummary,
  onSaveSupplier,
  onAddAccountVoucher,
  onSavedCallback,
}) => {
  const isEditing = Boolean(supplierToEdit);
  const { confirmCashPayment } = useCashDrawerGuard();

  const [supplierCode, setSupplierCode] = useState('');
  const [name, setName] = useState('');
  const [supplierCategory, setSupplierCategory] = useState<SupplierCategory>('Distributor');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [address, setAddress] = useState('');
  const [stateName, setStateName] = useState('West Bengal');
  const [pinCode, setPinCode] = useState('');
  const [openingBalance, setOpeningBalance] = useState<string>('0');
  const [openingBalanceType, setOpeningBalanceType] = useState<OpeningBalanceType>('PAYABLE');
  const [editEntryType, setEditEntryType] = useState<
    'CASH_ADVANCE' | 'BANK_ADVANCE' | 'COMMISSION'
  >('CASH_ADVANCE');
  const [editEntryAmount, setEditEntryAmount] = useState<string>('');
  const [editEntryNote, setEditEntryNote] = useState<string>('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [bankAccountDetails, setBankAccountDetails] = useState('');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [remarks, setRemarks] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Track which modal open session we already initialized so parent re-renders never wipe user input
  const initializedSessionKeyRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      initializedSessionKeyRef.current = null;
      return;
    }

    const sessionKey = supplierToEdit ? `edit:${supplierToEdit.id}` : 'new';
    if (initializedSessionKeyRef.current === sessionKey) {
      return;
    }
    initializedSessionKeyRef.current = sessionKey;

    setErrorMsg(null);
    setIsSaving(false);

    if (supplierToEdit) {
      setSupplierCode(
        (supplierToEdit.supplierCode || generateNextSupplierCode(existingSuppliers)).toUpperCase()
      );
      setName((supplierToEdit.name || '').toUpperCase());
      setSupplierCategory(supplierToEdit.supplierCategory || 'Distributor');
      setContactPerson((supplierToEdit.contactPerson || '').toUpperCase());
      setPhone(supplierToEdit.phone || '');
      setAlternatePhone(supplierToEdit.alternatePhone || '');
      setEmail((supplierToEdit.email || '').toLowerCase());
      setGstin((supplierToEdit.gstin || '').toUpperCase());
      setPan((supplierToEdit.pan || '').toUpperCase());
      setAddress((supplierToEdit.address || supplierToEdit.villageOrAddress || '').toUpperCase());
      setStateName((supplierToEdit.state || 'WEST BENGAL').toUpperCase());
      setPinCode(supplierToEdit.pinCode || '');
      setOpeningBalance(String(supplierToEdit.openingBalance ?? 0));
      setOpeningBalanceType(
        supplierToEdit.openingBalanceType === 'ADVANCE' ? 'ADVANCE' : 'PAYABLE'
      );
      setEditEntryType('CASH_ADVANCE');
      setEditEntryAmount('');
      setEditEntryNote('');
      setBankName((supplierToEdit.bankName || '').toUpperCase());
      setBankAccountNo((supplierToEdit.bankAccountNo || '').toUpperCase());
      setBankIfsc((supplierToEdit.bankIfsc || '').toUpperCase());
      setBankBranch((supplierToEdit.bankBranch || '').toUpperCase());
      setBankAccountDetails((supplierToEdit.bankAccountDetails || '').toUpperCase());
      setIsActive(supplierToEdit.isActive !== false);
      setRemarks((supplierToEdit.remarks || supplierToEdit.notes || '').toUpperCase());
    } else {
      setSupplierCode(generateNextSupplierCode(existingSuppliers).toUpperCase());
      setName('');
      setSupplierCategory('Distributor');
      setContactPerson('');
      setPhone('');
      setAlternatePhone('');
      setEmail('');
      setGstin('');
      setPan('');
      setAddress('');
      setStateName('WEST BENGAL');
      setPinCode('');
      setOpeningBalance('0');
      setOpeningBalanceType('PAYABLE');
      setEditEntryType('CASH_ADVANCE');
      setEditEntryAmount('');
      setEditEntryNote('');
      setBankName('');
      setBankAccountNo('');
      setBankIfsc('');
      setBankBranch('');
      setBankAccountDetails('');
      setIsActive(true);
      setRemarks('');
    }
  }, [isOpen, supplierToEdit, existingSuppliers]);

  const duplicateCheck = useMemo(() => {
    if (!isOpen) return { isDuplicate: false };
    return checkDuplicateSupplier(
      {
        id: supplierToEdit?.id || '__new__',
        partyType: 'SUPPLIER',
        supplierCode,
        name,
        phone,
        gstin,
        pan,
      },
      existingSuppliers
    );
  }, [isOpen, supplierToEdit?.id, supplierCode, name, phone, gstin, pan, existingSuppliers]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim().toUpperCase();
    if (!trimmedName) {
      setErrorMsg('Company / Supplier Name is required.');
      return;
    }

    const trimmedPhone = phone.trim().toUpperCase();
    if (!trimmedPhone) {
      setErrorMsg('Mobile Number is required.');
      return;
    }
    const phoneDigits = trimmedPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }

    const trimmedGstin = gstin.trim().toUpperCase();
    if (trimmedGstin && trimmedGstin.length !== 15) {
      setErrorMsg('GSTIN must be 15 characters (or leave blank if unregistered).');
      return;
    }

    const trimmedPan = pan.trim().toUpperCase();
    if (trimmedPan && trimmedPan.length !== 10) {
      setErrorMsg('PAN number must be 10 characters (or leave blank).');
      return;
    }

    const trimmedPin = pinCode.trim();
    if (trimmedPin && !/^\d{6}$/.test(trimmedPin)) {
      setErrorMsg('PIN Code must be a 6-digit number (or leave blank).');
      return;
    }

    const openBalNum = isEditing
      ? Number(supplierToEdit?.openingBalance ?? 0)
      : Number(openingBalance || 0);
    if (!Number.isFinite(openBalNum) || openBalNum < 0) {
      setErrorMsg('Opening Balance must be 0 or a positive number.');
      return;
    }

    const entryAmtNum = isEditing ? Number(editEntryAmount || 0) : 0;
    if (!Number.isFinite(entryAmtNum) || entryAmtNum < 0) {
      setErrorMsg('Amount must be 0 or a positive number.');
      return;
    }

    const cashAddNum = isEditing && editEntryType === 'CASH_ADVANCE' ? entryAmtNum : 0;
    const bankAddNum = isEditing && editEntryType === 'BANK_ADVANCE' ? entryAmtNum : 0;
    const commissionAddNum = isEditing && editEntryType === 'COMMISSION' ? entryAmtNum : 0;

    if (duplicateCheck.isDuplicate) {
      setErrorMsg(duplicateCheck.message || 'Duplicate supplier record detected.');
      return;
    }

    const upperBankName = bankName.trim().toUpperCase();
    const upperBankAcc = bankAccountNo.trim().toUpperCase();
    const upperBankIfsc = bankIfsc.trim().toUpperCase();
    const upperBankBranch = bankBranch.trim().toUpperCase();
    const upperRemarks = remarks.trim().toUpperCase();

    const combinedBankSummary =
      bankAccountDetails.trim().toUpperCase() ||
      [
        upperBankName,
        upperBankAcc ? `A/C: ${upperBankAcc}` : '',
        upperBankIfsc ? `IFSC: ${upperBankIfsc}` : '',
        upperBankBranch ? `BRANCH: ${upperBankBranch}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

    const lockedOpeningType: OpeningBalanceType = isEditing
      ? supplierToEdit?.openingBalanceType === 'ADVANCE'
        ? 'ADVANCE'
        : 'PAYABLE'
      : openingBalanceType;

    const payload: PartyAccount = {
      id: supplierToEdit?.id || `sup-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      partyType: 'SUPPLIER',
      supplierCode: supplierCode.trim().toUpperCase() || generateNextSupplierCode(existingSuppliers),
      supplierCategory,
      name: trimmedName,
      contactPerson: contactPerson.trim().toUpperCase(),
      phone: trimmedPhone,
      alternatePhone: alternatePhone.trim().toUpperCase(),
      email: email.trim().toLowerCase(),
      gstin: trimmedGstin,
      pan: trimmedPan,
      address: address.trim().toUpperCase(),
      state: stateName.trim().toUpperCase(),
      pinCode: trimmedPin,
      openingBalance: Number(openBalNum.toFixed(2)),
      openingBalanceType: lockedOpeningType,
      bankName: upperBankName,
      bankAccountNo: upperBankAcc,
      bankIfsc: upperBankIfsc,
      bankBranch: upperBankBranch,
      bankAccountDetails: combinedBankSummary,
      isActive,
      remarks: upperRemarks,
      notes: upperRemarks,
      createdAt: supplierToEdit?.createdAt || getIstDateStr(),
    };

    if (isEditing && cashAddNum > 0 && onAddAccountVoucher) {
      const okDrawer = await confirmCashPayment({
        amount: cashAddNum,
        date: getIstDateStr().slice(0, 10),
        purpose: `Cash advance filling to supplier ${trimmedName}`,
        payee: trimmedName,
      });
      if (!okDrawer) {
        return;
      }
    }

    setIsSaving(true);
    try {
      const result = await onSaveSupplier(payload);
      if (!result.success) {
        setErrorMsg(result.error || 'Could not save supplier to Database. Please retry.');
        setIsSaving(false);
        return;
      }

      const savedParty = result.party || payload;
      const entryDate = getIstDateStr().slice(0, 10);
      const dateStamp = entryDate.replace(/-/g, '');
      const noteText = editEntryNote.trim();
      const recordedSummary: SupplierEditEntrySummary = {
        cashAmount: 0,
        bankAmount: 0,
        commissionAmount: 0,
      };

      if (isEditing && onAddAccountVoucher) {
        const suffix = String(Date.now()).slice(-4);
        if (cashAddNum > 0) {
          const okCash = await onAddAccountVoucher({
            voucherNo: `SUP-${dateStamp}-${suffix}C`,
            voucherDate: entryDate,
            voucherType: 'SUPPLIER_PAYMENT',
            ledgerHead: 'Sundry Creditors (Supplier Advance Filling)',
            amount: Number(cashAddNum.toFixed(2)),
            paymentMode: 'CASH',
            partyId: savedParty.id,
            payeeOrPayer: savedParty.name,
            narration:
              noteText ||
              `Advance filling (Cash) to ${savedParty.name} (${savedParty.supplierCode || savedParty.id})`,
          });
          if (!okCash) {
            setErrorMsg('Supplier details updated, but failed to record Cash Advance Filling. Please check Database connection.');
            setIsSaving(false);
            return;
          }
          recordedSummary.cashAmount = Number(cashAddNum.toFixed(2));
        }

        if (bankAddNum > 0) {
          const okBank = await onAddAccountVoucher({
            voucherNo: `SUP-${dateStamp}-${suffix}B`,
            voucherDate: entryDate,
            voucherType: 'SUPPLIER_PAYMENT',
            ledgerHead: 'Sundry Creditors (Supplier Advance Filling)',
            amount: Number(bankAddNum.toFixed(2)),
            paymentMode: 'BANK_UPI',
            partyId: savedParty.id,
            payeeOrPayer: savedParty.name,
            narration:
              noteText ||
              `Advance filling (Bank/UPI) to ${savedParty.name} (${savedParty.supplierCode || savedParty.id})`,
          });
          if (!okBank) {
            setErrorMsg('Supplier details updated, but failed to record Bank Advance Filling. Please check Database connection.');
            setIsSaving(false);
            return;
          }
          recordedSummary.bankAmount = Number(bankAddNum.toFixed(2));
        }

        if (commissionAddNum > 0) {
          const okComm = await onAddAccountVoucher({
            voucherNo: `COM-${dateStamp}-${suffix}M`,
            voucherDate: entryDate,
            voucherType: 'SUPPLIER_COMMISSION',
            ledgerHead: 'Company Commission Received (Added to Advance)',
            amount: Number(commissionAddNum.toFixed(2)),
            paymentMode: 'BANK_UPI',
            partyId: savedParty.id,
            payeeOrPayer: savedParty.name,
            narration:
              noteText ||
              `Commission added to advance for ${savedParty.name} (${savedParty.supplierCode || savedParty.id})`,
          });
          if (!okComm) {
            setErrorMsg('Supplier details updated, but failed to record Commission amount. Please check Database connection.');
            setIsSaving(false);
            return;
          }
          recordedSummary.commissionAmount = Number(commissionAddNum.toFixed(2));
        }
      }

      if (onSavedCallback && savedParty) {
        onSavedCallback(savedParty, recordedSummary);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while saving supplier.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3 overflow-y-auto animate-fadeIn">
      <div className="bg-white rounded-xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[96vh] flex flex-col">
        {/* Compact Header */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm leading-tight truncate">
                {isEditing ? 'Edit Supplier / Company Record' : 'Register New Supplier / Company'}
              </h3>
              <p className="text-[10.5px] text-slate-400 truncate">
                Verified vendor profiles for Purchase Entry, GST ITC &amp; Supplier Ledger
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

        {/* Compact Form Body */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-3.5 space-y-2.5 overflow-y-auto flex-1">
          {(errorMsg || duplicateCheck.isDuplicate) && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-[11px] font-bold flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg || duplicateCheck.message}</span>
            </div>
          )}

          {/* Section 1: Supplier Identity & Classification */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-1.5">
              <span className="text-[10.5px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1">
                <Building2 className="w-3 h-3 text-blue-600" />
                <span>1. Supplier Identity &amp; Status</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-mono-code font-extrabold">
                <ShieldCheck className="w-3 h-3 text-blue-600" />
                <span>ID: {supplierCode}</span>
                <span className="text-[9px] font-sans font-bold text-blue-600 bg-white px-1 rounded border border-blue-200">
                  Auto
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-6">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Company / Supplier Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  placeholder="e.g. IFFCO COOPERATIVE AGRO DEPOT"
                  className="w-full px-2.5 py-1 text-[11px] font-semibold uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900"
                  required
                  autoFocus
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Supplier Category *
                </label>
                <select
                  value={supplierCategory}
                  onChange={(e) => setSupplierCategory(e.target.value as SupplierCategory)}
                  className="w-full px-2 py-1 text-[11px] font-semibold uppercase bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                >
                  {SUPPLIER_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Supplier Status *
                </label>
                <select
                  value={isActive ? 'ACTIVE' : 'INACTIVE'}
                  onChange={(e) => setIsActive(e.target.value === 'ACTIVE')}
                  className={`w-full px-2 py-1 text-[11px] font-bold uppercase border rounded-md focus:outline-none focus:ring-2 ${
                    isActive
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 focus:ring-emerald-500'
                      : 'bg-rose-50 border-rose-300 text-rose-900 focus:ring-rose-500'
                  }`}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Contact & Tax Registration */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <span className="text-[10.5px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1">
              <Phone className="w-3 h-3 text-emerald-600" />
              <span>2. Contact &amp; Statutory Tax Details</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Contact Person
                </label>
                <div className="relative">
                  <User className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value.toUpperCase())}
                    placeholder="e.g. SUBHASHIS MONDAL"
                    className="w-full pl-6 pr-2 py-1 text-[11px] uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  placeholder="10-digit mobile"
                  className="w-full px-2.5 py-1 text-[11px] font-mono-code font-bold uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Alternate Phone
                </label>
                <input
                  type="tel"
                  value={alternatePhone}
                  onChange={(e) => setAlternatePhone(e.target.value.toUpperCase())}
                  placeholder="Optional landline"
                  className="w-full px-2.5 py-1 text-[11px] font-mono-code uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.toLowerCase())}
                  placeholder="vendor@company.com"
                  className="w-full px-2.5 py-1 text-[11px] lowercase bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  GSTIN (Optional)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => {
                    setGstin(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  placeholder="e.g. 19AABCI1234F1Z5"
                  className="w-full px-2.5 py-1 text-[11px] font-mono-code font-bold uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  PAN (Optional)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={pan}
                  onChange={(e) => {
                    setPan(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  placeholder="e.g. AABCI1234F"
                  className="w-full px-2.5 py-1 text-[11px] font-mono-code font-bold uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Full Address, State & PIN Code */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <span className="text-[10.5px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1">
              <MapPin className="w-3 h-3 text-amber-600" />
              <span>3. Address, State &amp; PIN Code</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-6">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  Full Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value.toUpperCase())}
                  placeholder="Building, Street, Market / Town, District"
                  className="w-full px-2.5 py-1 text-[11px] uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  State
                </label>
                <select
                  value={
                    INDIAN_STATES.some((st) => st.toUpperCase() === stateName.toUpperCase())
                      ? stateName.toUpperCase()
                      : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') setStateName(e.target.value.toUpperCase());
                  }}
                  className="w-full px-2 py-1 text-[11px] font-semibold uppercase bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st.toUpperCase()}>
                      {st.toUpperCase()}
                    </option>
                  ))}
                  {!INDIAN_STATES.some((st) => st.toUpperCase() === stateName.toUpperCase()) &&
                    stateName && <option value="__custom__">{stateName.toUpperCase()}</option>}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                  PIN Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="743423"
                  className="w-full px-2.5 py-1 text-[11px] font-mono-code font-bold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Opening Ledger Balance (Locked in Edit Mode + 3-Option Dropdown Entry) */}
          <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10.5px] font-extrabold text-amber-950 uppercase tracking-wide flex items-center gap-1">
                {isEditing ? (
                  <Lock className="w-3 h-3 text-amber-700" />
                ) : (
                  <Wallet className="w-3 h-3 text-amber-700" />
                )}
                <span>4. Opening Ledger Balance &amp; Advance / Commission</span>
              </span>
              {isEditing && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[9.5px] font-extrabold border border-amber-300">
                  <Lock className="w-2.5 h-2.5" />
                  <span>OPENING LOCKED · NO DIRECT EDIT</span>
                </span>
              )}
            </div>

            {isEditing ? (
              (() => {
                const entryAmt = Math.max(0, Number(editEntryAmount || 0) || 0);
                const totalAdded = Number(entryAmt.toFixed(2));
                const currentNetPos =
                  supplierLedgerSummary !== undefined && supplierLedgerSummary !== null
                    ? supplierLedgerSummary.netPosition
                    : supplierToEdit?.openingBalanceType === 'ADVANCE'
                    ? -Number(supplierToEdit?.openingBalance ?? 0)
                    : Number(supplierToEdit?.openingBalance ?? 0);
                const projectedNetPos = Number((currentNetPos - totalAdded).toFixed(2));
                const fmtRs = (n: number) =>
                  `₹${Math.abs(n).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`;
                const effectLabel =
                  editEntryType === 'CASH_ADVANCE'
                    ? `Cash in Hand -${fmtRs(totalAdded)} · Advances to Suppliers / Creditors updated`
                    : editEntryType === 'BANK_ADVANCE'
                    ? `Bank / UPI -${fmtRs(totalAdded)} · Advances to Suppliers / Creditors updated`
                    : `Commission Added to Advance +${fmtRs(totalAdded)} · P&L Commission Income +${fmtRs(totalAdded)}`;

                return (
                  <div className="space-y-2">
                    {/* Locked Opening + Live Balance compact strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2 rounded-md bg-slate-100/90 border border-slate-200">
                      <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-slate-200/70 border border-slate-300 cursor-not-allowed">
                        <span className="text-[9.5px] font-bold text-slate-500">Opening (Locked)</span>
                        <span className="text-[11px] font-mono-code font-extrabold text-slate-700 flex items-center gap-1">
                          {fmtRs(Number(supplierToEdit?.openingBalance ?? 0))}
                          <Lock className="w-2.5 h-2.5 opacity-60" />
                        </span>
                      </div>
                      <div
                        className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded border cursor-not-allowed ${
                          supplierToEdit?.openingBalanceType === 'ADVANCE'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-amber-100/70 border-amber-300 text-amber-900'
                        }`}
                      >
                        <span className="text-[9.5px] font-bold opacity-75">Type (Locked)</span>
                        <span className="text-[10px] font-extrabold">
                          {supplierToEdit?.openingBalanceType === 'ADVANCE'
                            ? 'ADVANCE (PREPAID)'
                            : 'PAYABLE (CREDIT)'}
                        </span>
                      </div>
                      <div
                        className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded border ${
                          currentNetPos < 0
                            ? 'bg-teal-50 border-teal-300 text-teal-900'
                            : currentNetPos > 0
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-white border-slate-300 text-slate-600'
                        }`}
                      >
                        <span className="text-[9.5px] font-bold opacity-75">Current Balance</span>
                        <span className="text-[11px] font-mono-code font-extrabold">
                          {currentNetPos < 0
                            ? `${fmtRs(currentNetPos)} ADV`
                            : currentNetPos > 0
                            ? `${fmtRs(currentNetPos)} PAY`
                            : '₹0.00'}
                        </span>
                      </div>
                    </div>

                    {/* 3-Option Dropdown + Single Amount Entry */}
                    <div className="p-2.5 rounded-lg bg-white border border-amber-300 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-5">
                          <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                            Add Amount As (Select Option)
                          </label>
                          <select
                            value={editEntryType}
                            onChange={(e) =>
                              setEditEntryType(
                                e.target.value as 'CASH_ADVANCE' | 'BANK_ADVANCE' | 'COMMISSION'
                              )
                            }
                            className="w-full px-2 py-1 text-[11px] font-bold bg-amber-50/50 border border-amber-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 cursor-pointer"
                          >
                            <option value="CASH_ADVANCE">Advance Filling — Cash</option>
                            <option value="BANK_ADVANCE">Advance Filling — Bank / UPI</option>
                            <option value="COMMISSION">Commission Added to Advance</option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                            Amount (₹)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editEntryAmount}
                            onChange={(e) => setEditEntryAmount(e.target.value)}
                            placeholder="0.00"
                            className={`w-full px-2.5 py-1 text-[11px] font-mono-code font-extrabold border rounded-md focus:bg-white focus:outline-none focus:ring-2 text-slate-900 ${
                              editEntryType === 'CASH_ADVANCE'
                                ? 'bg-emerald-50/40 border-emerald-300 focus:ring-emerald-500'
                                : editEntryType === 'BANK_ADVANCE'
                                ? 'bg-blue-50/40 border-blue-300 focus:ring-blue-500'
                                : 'bg-amber-50/40 border-amber-300 focus:ring-amber-500'
                            }`}
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                            Note / Ref (Optional)
                          </label>
                          <input
                            type="text"
                            value={editEntryNote}
                            onChange={(e) => setEditEntryNote(e.target.value)}
                            placeholder="UTR / Commission note"
                            className="w-full px-2 py-1 text-[11px] bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      {editEntryType === 'CASH_ADVANCE' && (
                        <CashDrawerBalanceBanner
                          amount={Math.max(0, Number(editEntryAmount || 0))}
                          compact
                        />
                      )}

                      {totalAdded > 0 && (
                        <div className="px-2.5 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-emerald-800">
                            Balance Sheet: {effectLabel}
                          </span>
                          <span className="font-bold">
                            New Balance:{' '}
                            <strong className="font-mono-code text-teal-800">
                              {projectedNetPos < 0
                                ? `${fmtRs(projectedNetPos)} Advance`
                                : projectedNetPos > 0
                                ? `${fmtRs(projectedNetPos)} Payable`
                                : '₹0.00 Settled'}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                      Opening Balance (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={openingBalance}
                      onChange={(e) => setOpeningBalance(e.target.value)}
                      className="w-full px-2.5 py-1 text-[11px] font-mono-code font-extrabold bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
                      Opening Balance Type
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOpeningBalanceType('PAYABLE')}
                        className={`px-2 py-1 rounded-md text-[10.5px] font-bold border transition-all cursor-pointer ${
                          openingBalanceType === 'PAYABLE'
                            ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                        }`}
                      >
                        PAYABLE (CREDIT DUE)
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpeningBalanceType('ADVANCE')}
                        className={`px-2 py-1 rounded-md text-[10.5px] font-bold border transition-all cursor-pointer ${
                          openingBalanceType === 'ADVANCE'
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                        }`}
                      >
                        ADVANCE (PREPAID)
                      </button>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-amber-900/80">
                  <strong>Payable</strong> = Society owes supplier (Sundry Creditor).{' '}
                  <strong>Advance</strong> = Prepaid advance held with supplier.
                </p>
              </>
            )}
          </div>

          {/* Section 5: Bank Account Details (Optional) & Remarks */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <span className="text-[10.5px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1">
              <Landmark className="w-3 h-3 text-sky-600" />
              <span>5. Bank Details (Optional) &amp; Remarks</span>
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value.toUpperCase())}
                  placeholder="e.g. SBI / INDIAN BANK"
                  className="w-full px-2 py-1 text-[11px] uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                  Account Number
                </label>
                <input
                  type="text"
                  value={bankAccountNo}
                  onChange={(e) => setBankAccountNo(e.target.value.toUpperCase())}
                  placeholder="e.g. 21785723893"
                  className="w-full px-2 py-1 text-[11px] font-mono-code uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                  IFSC Code
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  placeholder="e.g. IDIB000D654"
                  className="w-full px-2 py-1 text-[11px] font-mono-code uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                  Branch / UPI ID
                </label>
                <input
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value.toUpperCase())}
                  placeholder="BARASAT / VENDOR@SBI"
                  className="w-full px-2 py-1 text-[11px] uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-semibold text-slate-600 mb-0.5 flex items-center gap-1">
                <FileText className="w-3 h-3 text-slate-400" />
                <span>Remarks / Trade Terms</span>
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value.toUpperCase())}
                placeholder="e.g. 15-DAY CREDIT TERMS, 2% CASH DISCOUNT ON PROMPT PAYMENT..."
                className="w-full px-2.5 py-1 text-[11px] uppercase placeholder:normal-case bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </form>

        {/* Compact Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
            Duplicate Company Name, Mobile, GSTIN, and PAN are automatically prevented.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSaving || duplicateCheck.isDuplicate}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 shadow transition-colors cursor-pointer"
            >
              {isEditing ? <Save className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>
                {isSaving
                  ? 'Saving to Database...'
                  : isEditing
                  ? 'Update Supplier Record'
                  : 'Save Supplier Record'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
