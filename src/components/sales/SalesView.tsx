import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  Ban,
  ShieldCheck,
  FileText,
  Wallet,
  Loader2,
  UserPlus,
  Building2,
  Pencil,
  ArrowUpDown,
  RotateCcw,
} from 'lucide-react';
import { InvoiceCreationFlow } from '../invoices/InvoiceCreationFlow';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { TablePagination, paginateItems } from '../common/TablePagination';
import {
  DatePeriodFilter,
  DATE_PERIOD_OPTIONS,
  SortOption,
  SORT_OPTIONS,
  matchesDatePeriod,
  sortRecords,
} from '../../utils/listFilters';
import {
  fetchInvoices,
  fetchInvoiceById,
  finalizeInvoice,
  cancelInvoice,
  deleteInvoice,
  updateInvoice,
} from '../../features/invoices/invoicesSlice';
import { fetchProducts } from '../../features/products/productsSlice';
import {
  fetchInventoryMovements,
  fetchLowStockProducts,
} from '../../features/inventory/inventorySlice';
import { toUiInvoice } from '../../features/invoices/invoiceMappers';
import type { ApiInvoiceStatus, Invoice as ApiInvoice } from '../../api/invoicesTypes';
import {
  createPayment,
  postPayment,
  voidPayment,
} from '../../features/payments/paymentsSlice';
import { PaymentMethod, PaymentStatus } from '../../api/paymentsTypes';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { useAccounting } from '../../context/AccountingContext';
import { formatINR, formatDate, numberToWordsIndian } from '../../utils/formatters';
import { Invoice } from '../../types';
import { InvoiceRenderer } from '../invoices/templates/InvoiceRenderer';
import { InvoiceTemplateId, InvoiceFormData } from '../invoices/types';
import { INVOICE_TEMPLATES, recalculateInvoice } from '../invoices/mockInvoiceData';
import { printInvoiceDocument } from '../../utils/printInvoice';

interface SalesViewProps {
  navigate: (route: string) => void;
}

// Backend lifecycle statuses mapped onto the UI filter tabs. The backend has
// no OVERDUE status, so the Overdue tab is derived from the due date.
const formatInvoiceNo = (num?: string) => (num || '').replace(/^DRAFT-/i, '');

const STATUS_TAB_TO_API: Record<string, ApiInvoiceStatus[]> = {
  All: [],
  Sent: ['FINALIZED'],
  Paid: ['PAID'],
  'Partially Paid': ['PARTIALLY_PAID'],
  Overdue: [],
  Draft: ['DRAFT', 'CANCELLED'],
};

const isOverdue = (inv: Invoice) =>
  Boolean(inv.dueDate) &&
  inv.dueDate < new Date().toISOString().slice(0, 10) &&
  (inv.apiStatus === 'FINALIZED' || inv.apiStatus === 'PARTIALLY_PAID');

export const SalesView: React.FC<SalesViewProps> = ({ navigate }) => {
  const dispatch = useAppDispatch();
  const { customers, currentOrg, currentUser } = useAccounting();
  const invoicesState = useAppSelector((state) => state.invoices);
  const paymentsState = useAppSelector((state) => state.payments);
  const products = useAppSelector((state) => state.products.items);

  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState<string>('');
  const [datePeriod, setDatePeriod] = useState<DatePeriodFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [editingDraftData, setEditingDraftData] = useState<{
    id?: string;
    formData: InvoiceFormData;
  } | null>(null);
  const [drawerTemplateId, setDrawerTemplateId] = useState<InvoiceTemplateId>('classic');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [paySuccess, setPaySuccess] = useState('');

  // Record-payment modal state (POST payments route + optional post)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>(PaymentMethod.BANK_TRANSFER);
  const [payRef, setPayRef] = useState('');

  // Invoices live in the backend via the invoices Redux slice (GET /invoices).
  // Map them onto the legacy UI shape for the table/printer consumers.
  const invoices = useMemo<Invoice[]>(
    () => invoicesState.items.map((inv) => toUiInvoice(inv, currentOrg ?? undefined)),
    [invoicesState.items, currentOrg],
  );

  // Load the invoice list when the view mounts.
  useEffect(() => {
    dispatch(fetchInvoices());
  }, [dispatch]);

  // "View invoice" â†’ GET /invoices/:id (the only endpoint that returns line
  // items; the list endpoint omits them). The fulfilled case upserts into the
  // list, which re-renders the drawer with fresh items/status.
  useEffect(() => {
    if (selectedInvoiceId) {
      dispatch(fetchInvoiceById(selectedInvoiceId));
    }
  }, [selectedInvoiceId, dispatch]);

  const selectedInvoice: Invoice | null = selectedInvoiceId
    ? invoices.find((i) => i.id === selectedInvoiceId) ?? null
    : null;

  const runInvoiceAction = async (label: string, action: () => Promise<unknown>, onDone?: () => void) => {
    setBusyAction(label);
    setActionError('');
    try {
      await action();
      onDone?.();
    } catch (err) {
      setActionError(getApiErrorMessage(err, `Failed to ${label.toLowerCase()} the invoice.`));
    } finally {
      setBusyAction(null);
    }
  };

  const syncInventoryAndProducts = () => {
    void dispatch(fetchInventoryMovements({ force: true }));
    void dispatch(fetchLowStockProducts({ force: true }));
  };

  const handleFinalize = (inv: Invoice) =>
    runInvoiceAction(
      'Finalize',
      () => dispatch(finalizeInvoice(inv.id)).unwrap(),
      syncInventoryAndProducts,
    );

  const handleCancel = (inv: Invoice) => {
    if (!window.confirm(`Cancel invoice ${inv.invoiceNumber}? The posted journal entry will be reversed.`)) return;
    void runInvoiceAction(
      'Cancel',
      () => dispatch(cancelInvoice(inv.id)).unwrap(),
      syncInventoryAndProducts,
    );
  };

  const handleDeleteDraft = (inv: Invoice) => {
    const msg =
      inv.apiStatus === 'FINALIZED'
        ? `Delete finalized invoice ${inv.invoiceNumber}? Its journal entry, GST, and stock will be reversed.`
        : `Delete ${inv.invoiceNumber}? This cannot be undone.`;
    if (!window.confirm(msg)) return;
    void runInvoiceAction('Delete', async () => {
      await dispatch(deleteInvoice(inv.id)).unwrap();
      syncInventoryAndProducts();
      setSelectedInvoiceId(null);
    });
  };

  // PAYMENTS â€” create (POST /payments) and immediately post (POST /payments/{id}/post)
  // so the receivable settles and the invoice status updates server-side.
  const openPaymentModal = (inv: Invoice) => {
    setPayAmount(String(inv.totalAmount));
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod(PaymentMethod.BANK_TRANSFER);
    setPayRef('');
    setPaySuccess('');
    setShowPaymentModal(true);
  };

  const submitPayment = async (inv: Invoice, alsoPost: boolean) => {
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      setActionError('Enter a payment amount greater than zero.');
      return;
    }
    setBusyAction('Pay');
    setActionError('');
    try {
      const created = await dispatch(
        createPayment({
          customerId: inv.customerId,
          paymentDate: payDate,
          paymentMethod: payMethod,
          amount,
          referenceNumber: payRef.trim() ? payRef.trim() : undefined,
          allocations: [{ invoiceId: inv.id, amount }],
        }),
      ).unwrap();

      if (alsoPost) {
        await dispatch(postPayment(created.id)).unwrap();
        // Payment posted â†’ invoice status changed server-side (PAID /
        // PARTIALLY_PAID); refresh it so the list reflects the ledger.
        dispatch(fetchInvoiceById(inv.id));
        setPaySuccess(`Payment ${created.paymentNumber} posted.`);
      } else {
        setPaySuccess(`Payment ${created.paymentNumber} saved as draft.`);
      }
      setShowPaymentModal(false);
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Failed to record the payment.'));
    } finally {
      setBusyAction(null);
    }
  };

  // VOID â€” only POSTED payments can be voided (backend rule). The invoice's
  // status is recalculated server-side (back to FINALIZED/PARTIALLY_PAID), so
  // refresh it from the ledger afterwards.
  const handleVoidPayment = (inv: Invoice, paymentId: string, paymentNumber: string) => {
    if (!window.confirm(`Void payment ${paymentNumber}? Its journal entry will be reversed.`)) return;
    void runInvoiceAction('Void', async () => {
      await dispatch(voidPayment(paymentId)).unwrap();
      dispatch(fetchInvoiceById(inv.id));
      setPaySuccess(`Payment ${paymentNumber} voided. Invoice status refreshed.`);
    });
  };

  // Metrics â€” computed from backend lifecycle statuses.
  const billable = invoices.filter((i) => i.apiStatus !== 'CANCELLED');
  const totalSales = billable.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const paidSales = invoices
    .filter((i) => i.apiStatus === 'PAID')
    .reduce((sum, inv) => sum + inv.totalAmount, 0);
  const outstandingSales = invoices
    .filter((i) => i.apiStatus === 'FINALIZED' || i.apiStatus === 'PARTIALLY_PAID')
    .reduce((sum, inv) => sum + inv.totalAmount, 0);
  const overdueSales = invoices.filter(isOverdue).reduce((sum, inv) => sum + inv.totalAmount, 0);

  const customerFilterOptions = Array.from(
    new Map(
      invoices
        .filter((inv) => inv.customerName)
        .map((inv) => [inv.customerName.trim().toLowerCase(), inv.customerName.trim()]),
    ).values(),
  ).sort((a, b) => a.localeCompare(b));

  const filteredInvoices = sortRecords(
    invoices.filter((inv) => {
      const allowed = STATUS_TAB_TO_API[statusFilter] ?? [];
      if (statusFilter === 'Overdue') {
        if (!isOverdue(inv)) return false;
      } else if (allowed.length > 0 && (!inv.apiStatus || !allowed.includes(inv.apiStatus))) {
        return false;
      }
      if (
        customerFilter &&
        (inv.customerName || '').trim().toLowerCase() !== customerFilter.toLowerCase()
      ) {
        return false;
      }
      if (!matchesDatePeriod(inv.date, datePeriod)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          (inv.invoiceNumber || '').toLowerCase().includes(q) ||
          (inv.customerName || '').toLowerCase().includes(q) ||
          (inv.customerGstin || '').toLowerCase().includes(q)
        );
      }
      return true;
    }),
    sortBy,
    {
      getDate: (inv) => inv.date || '',
      getAmount: (inv) => Number(inv.totalAmount || 0),
      getNumber: (inv) => inv.invoiceNumber || '',
      getParty: (inv) => inv.customerName || '',
    },
  );
  const buildInvoiceFormData = (inv: Invoice, apiInvOverride?: ApiInvoice): InvoiceFormData => {
    const cust = customers.find((c) => c.id === inv.customerId);
    const apiInv = apiInvOverride ?? invoicesState.items.find((item) => item.id === inv.id);
    const apiCust = apiInv?.customer;
    const orgStateCode =
      (currentOrg?.gstin || '').trim().slice(0, 2) ||
      (currentOrg?.stateCode || '').trim();
    const custStateCode = (inv.customerGstin || cust?.gstin || '').trim().slice(0, 2);
    const normalizeState = (s?: string) =>
      (s || '').replace(/\(\d+\)/g, '').trim().toLowerCase();
    const hasApiSplit = (apiInv?.items ?? []).some(
      (it) => Number(it.igstAmount) > 0 || Number(it.cgstAmount) > 0 || Number(it.sgstAmount) > 0,
    );
    const isInterstate = hasApiSplit
      ? (apiInv?.items ?? []).some((it) => Number(it.igstAmount) > 0 && Number(it.cgstAmount) === 0)
      : typeof inv.isInterState === 'boolean'
        ? inv.isInterState
        : /^\d{2}$/.test(orgStateCode) && /^\d{2}$/.test(custStateCode)
          ? orgStateCode !== custStateCode
          : Boolean(
              currentOrg?.state &&
                (cust?.state || inv.placeOfSupply) &&
                normalizeState(currentOrg.state) !==
                  normalizeState(cust?.state || inv.placeOfSupply),
            );

    const addrSnap =
      apiInv?.customerAddressSnapshot && typeof apiInv.customerAddressSnapshot === 'object'
        ? (apiInv.customerAddressSnapshot as Record<string, string | undefined>)
        : undefined;
    const resolvedAddress =
      cust?.address ||
      apiCust?.address ||
      (typeof apiInv?.customerAddressSnapshot === 'string'
        ? apiInv.customerAddressSnapshot
        : [addrSnap?.address, addrSnap?.street, addrSnap?.line1].filter(Boolean).join(', ')) ||
      '';

    const invoiceItems = inv.items.map((item: any, idx: number) => {
      const apiItem = apiInv?.items?.[idx];
      const productId = item.productId || apiItem?.productId;
      const qty = Number(item.quantity) || 1;
      const rate = Number(item.unitPrice || item.rate) || 0;
      const taxable = Number(item.taxableAmount || item.amount) || qty * rate;
      const gstRate = Number(item.taxRate || item.gstRate) || 18;
      const taxAmt = Number(item.taxAmount) || (taxable * gstRate) / 100;
      const prod = productId
        ? products.find((p) => p.id === productId)
        : undefined;
      return {
        id: item.id || `item_${idx}`,
        productId,
        description: item.description || 'Line Item',
        hsn: item.hsnSac || item.hsn || apiItem?.hsn || prod?.hsn || '',
        quantity: qty,
        unit: item.unit || prod?.unit || 'NOS',
        rate,
        discountPct: Number(item.discountPct) || 0,
        gstRate,
        amount: taxable,
        cgst: isInterstate ? 0 : taxAmt / 2,
        sgst: isInterstate ? 0 : taxAmt / 2,
        igst: isInterstate ? taxAmt : 0,
        total: taxable + taxAmt,
      };
    });

    return {
      templateId: drawerTemplateId,
      business: {
        name: currentOrg?.name || '',
        tradeName: currentOrg?.tradeName || '',
        gstin: currentOrg?.gstin || '',
        pan: currentOrg?.pan || '',
        address: currentOrg?.address || '',
        city: currentOrg?.city || '',
        state: currentOrg?.state || '',
        pincode: currentOrg?.pincode || '',
        email: currentOrg?.email || '',
        phone: currentOrg?.phone || '',
        bankName: currentOrg?.bankName || '',
        accountNumber: currentOrg?.accountNumber || '',
        ifscCode: currentOrg?.ifscCode || '',
        branch: currentOrg?.branch || '',
        upiId: currentOrg?.upiId || '',
        logoUrl: currentOrg?.logoUrl,
        showLogoOnDocuments: currentOrg?.showLogoOnDocuments ?? true,
        logoSize: currentOrg?.logoSize ?? 40,
      },
      customer: {
        id: inv.customerId,
        name: inv.customerName || apiCust?.name || cust?.name || '',
        tradeName: cust?.tradeName || '',
        gstin: inv.customerGstin || apiCust?.gstin || cust?.gstin || 'UNREGISTERED',
        pan: cust?.pan || '',
        billingAddress: resolvedAddress,
        shippingAddress: resolvedAddress,
        city: cust?.city || addrSnap?.city || '',
        state: cust?.state || apiCust?.state || inv.placeOfSupply || '',
        pincode: addrSnap?.pincode || '',
        email: cust?.email || apiCust?.email || '',
        phone: cust?.phone || apiCust?.phone || '',
        placeOfSupply: inv.placeOfSupply || cust?.state || apiCust?.state || '',
      },
      metadata: {
        invoiceNumber: formatInvoiceNo(inv.invoiceNumber),
        invoiceDate: inv.date,
        dueDate: inv.dueDate,
        poNumber: '',
        paymentTerms: inv.paymentTerms || 'Net 30 Days',
        reverseCharge: !!inv.reverseCharge,
        isInterstate,
      },
      items: invoiceItems,
      additionalDiscount:
        Number((apiInv as any)?.additionalDiscount) ||
        (inv.discount > 0 && invoiceItems.every((it) => !it.discountPct)
          ? Number(inv.discount)
          : 0),
      additionalDiscountType: 'AMOUNT',
      shippingCharges: 0,
      notes: inv.notes || '',
      termsAndConditions: inv.termsAndConditions || '',
      authorizedSignatory: currentUser?.name || 'Authorised Signatory',
      signatoryTitle: 'Authorised Signatory',
    };
  };

  const handleOpenEditInvoice = async (inv: Invoice) => {
    setSelectedInvoiceId(null);
    const cachedApiInv = invoicesState.items.find((item) => item.id === inv.id);
    if (inv.items.length > 0 && cachedApiInv?.customer) {
      setEditingDraftData({
        id: inv.id,
        formData: buildInvoiceFormData(inv, cachedApiInv),
      });
      return;
    }
    try {
      const fullApiInv = await dispatch(fetchInvoiceById(inv.id)).unwrap();
      const fullInv = toUiInvoice(fullApiInv, currentOrg ?? undefined);
      setEditingDraftData({
        id: fullInv.id,
        formData: buildInvoiceFormData(fullInv, fullApiInv),
      });
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Failed to load invoice items for editing.'));
    }
  };

  const paginatedInvoices = paginateItems(filteredInvoices, page, pageSize);

  if (editingDraftData) {
    return (
      <InvoiceCreationFlow
        initialInvoiceId={editingDraftData.id}
        initialFormData={editingDraftData.formData}
        onBackToSales={() => {
          setEditingDraftData(null);
          void dispatch(fetchInvoices({ force: true }));
        }}
        onInvoiceCreated={() => {
          setEditingDraftData(null);
          void dispatch(fetchInvoices({ force: true }));
        }}
      />
    );
  }

  return (
    <div className="max-w-6xl mx-auto w-full space-y-3 pb-3">
      {/* Top Header */}
      <div className="bg-white border border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5 rounded-xs shadow-2xs">
        <h1 className="text-lg font-bold text-slate-950 tracking-tight">
          Sales &amp; Invoicing Workspace
        </h1>
        <p className="text-[11px] text-slate-500 font-mono mt-0.5">
          Generate GST-compliant tax invoices, track credit terms, and manage receivables
        </p>
      </div>

      {/* Sync error / loading banners */}
      {invoicesState.status === 'failed' && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-mono">
          <span className="flex items-center gap-2">
            <AlertCircle size={14} />
            Invoice sync error: {getApiErrorMessage(invoicesState.error, 'Could not load invoices.')}
          </span>
          <button
            onClick={() => dispatch(fetchInvoices())}
            className="font-semibold underline hover:no-underline whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}
      {invoicesState.status === 'loading' && invoices.length === 0 && (
        <div className="bg-slate-50 border border-slate-200 text-slate-600 rounded-xs px-3.5 py-2 text-xs font-mono flex items-center gap-2">
          <Loader2 size={14} className="animate-spin" />
          Loading invoices from ledger...
        </div>
      )}

      {/* Sales Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 px-3.5 py-2.5 rounded-xs shadow-2xs">
          <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Total Invoiced
          </div>
          <div className="text-lg font-bold font-mono text-slate-950 mt-0.5">
            {formatINR(totalSales, false)}
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-slate-500">
            {billable.length} invoices generated
          </div>
        </div>

        <div className="bg-white border border-slate-200 px-3.5 py-2.5 rounded-xs shadow-2xs">
          <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Outstanding Balance
          </div>
          <div className="text-lg font-bold font-mono text-slate-950 mt-0.5">
            {formatINR(outstandingSales, false)}
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-amber-700 font-medium">
            Finalized &amp; awaiting settlement
          </div>
        </div>

        <div className="bg-white border border-slate-200 px-3.5 py-2.5 rounded-xs shadow-2xs">
          <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Paid &amp; Settled
          </div>
          <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
            {formatINR(paidSales, false)}
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-emerald-700">
            Payments recorded against invoices
          </div>
        </div>

        <div className="bg-white border border-slate-200 px-3.5 py-2.5 rounded-xs shadow-2xs">
          <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Overdue Receivables
          </div>
          <div className="text-lg font-bold font-mono text-red-700 mt-0.5">
            {formatINR(overdueSales, false)}
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-red-700 font-bold">
            Past due date, unpaid
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white border border-slate-200 rounded-xs p-3.5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            {Object.keys(STATUS_TAB_TO_API).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setStatusFilter(tab);
                  setPage(1);
                }}
                className={`px-2.5 py-1 text-xs font-mono rounded-xs transition-colors whitespace-nowrap ${
                  statusFilter === tab
                    ? 'bg-slate-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 font-mono whitespace-nowrap">
            Showing <span className="font-semibold text-slate-800">{filteredInvoices.length}</span> invoices
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search invoice no, customer, GSTIN..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50/70 border border-slate-200 rounded-xs focus:bg-white focus:outline-none focus:border-slate-900 transition-colors"
            />
          </div>

          <select
            aria-label="Filter by customer"
            value={customerFilter}
            onChange={(e) => {
              setCustomerFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 w-full sm:w-44 px-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-900 truncate transition-colors"
          >
            <option value="">All Customers</option>
            {customerFilterOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date period"
            value={datePeriod}
            onChange={(e) => {
              setDatePeriod(e.target.value as DatePeriodFilter);
              setPage(1);
            }}
            className="h-9 w-full sm:w-36 px-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-900 transition-colors"
          >
            {DATE_PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-48">
            <ArrowUpDown size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              aria-label="Sort invoices"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              className="h-9 w-full pl-8 pr-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-900 transition-colors"
            >
              {SORT_OPTIONS('Customer', 'Invoice No').map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {(searchQuery || customerFilter || datePeriod !== 'ALL' || sortBy !== 'date-desc') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCustomerFilter('');
                setDatePeriod('ALL');
                setSortBy('date-desc');
                setPage(1);
              }}
              className="h-9 px-2.5 text-xs font-medium text-slate-600 hover:text-slate-950 hover:bg-slate-100 border border-slate-200 rounded-xs inline-flex items-center gap-1 transition-colors"
              title="Reset filters"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Invoices Table with Visible Vertical Scrollbar */}
      <div className="bg-white border border-slate-200 rounded-xs overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left swiss-table border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 z-10 shadow-2xs border-b border-slate-200">
              <tr>
                <th className="w-32 py-2">Invoice No</th>
                <th className="py-2">Customer &amp; GSTIN</th>
                <th className="w-24 py-2">Date</th>
                <th className="w-24 py-2">Due Date</th>
                <th className="text-right w-28 py-2">Taxable Amt</th>
                <th className="text-right w-24 py-2">GST</th>
                <th className="text-right w-32 py-2">Total Amount</th>
                {/* <th className="text-center w-28 py-2">Status</th> */}
                <th className="text-right w-24 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs font-mono">
                    No invoices found matching criteria.
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setSelectedInvoiceId(inv.id)}
                    className="cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <td className="font-mono font-bold text-slate-900 whitespace-nowrap py-2">
                      {formatInvoiceNo(inv.invoiceNumber)}
                    </td>
                    <td className="text-xs py-2">
                      <div className="font-semibold text-slate-900 leading-tight">{inv.customerName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        GSTIN: {inv.customerGstin || 'UNREGISTERED'}
                      </div>
                    </td>
                    <td className="font-mono text-slate-600 whitespace-nowrap text-xs py-2">
                      {formatDate(inv.date)}
                    </td>
                    <td className="font-mono text-slate-600 whitespace-nowrap text-xs py-2">
                      {formatDate(inv.dueDate)}
                    </td>
                    <td className="text-right font-mono text-slate-700 whitespace-nowrap py-2">
                      {formatINR(inv.taxableAmount)}
                    </td>
                    <td className="text-right font-mono text-slate-600 whitespace-nowrap text-xs py-2">
                      {formatINR(inv.cgst + inv.sgst + inv.igst)}
                    </td>
                    <td className="text-right font-mono font-bold text-slate-950 whitespace-nowrap py-2">
                      {formatINR(inv.totalAmount)}
                    </td>
                    {/* <td className="text-center whitespace-nowrap py-2">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${
                          inv.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-900'
                            : inv.status === 'Partially Paid'
                            ? 'bg-amber-100 text-amber-900'
                            : inv.status === 'Sent'
                            ? 'bg-blue-100 text-blue-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {inv.status === 'Sent' && isOverdue(inv) ? 'Overdue' : inv.status}
                      </span>
                    </td> */}
                    <td className="text-right whitespace-nowrap py-2" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        {(inv.apiStatus !== 'PAID' && inv.apiStatus !== 'PARTIALLY_PAID') && (
                          <button
                            onClick={() => void handleOpenEditInvoice(inv)}
                            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xs"
                            title="Edit Invoice"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedInvoiceId(inv.id)}
                          className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xs"
                          title="View / Print Tax Invoice"
                        >
                          <Eye size={13} />
                        </button>
                        {(inv.apiStatus !== 'PAID' && inv.apiStatus !== 'PARTIALLY_PAID') && (
                          <button
                            onClick={() => handleDeleteDraft(inv)}
                            disabled={busyAction !== null}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-xs"
                            title="Delete Invoice"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          totalItems={filteredInvoices.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Centered Bottom Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate('/customers')}
          id="bottom-add-customer-btn"
          className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-mono font-semibold px-4 py-2 rounded-xs flex items-center gap-2 transition-colors shadow-2xs"
          title="Navigate to Customers"
        >
          <UserPlus size={14} className="text-slate-600" />
          <span>Add Customer</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/vendors')}
          id="bottom-add-vendor-btn"
          className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-mono font-semibold px-4 py-2 rounded-xs flex items-center gap-2 transition-colors shadow-2xs"
          title="Navigate to Vendors"
        >
          <Building2 size={14} className="text-slate-600" />
          <span>Add Vendor</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales/create-invoice')}
          id="bottom-create-invoice-btn"
          className="bg-slate-950 hover:bg-slate-850 text-white text-xs font-mono font-semibold px-5 py-2 rounded-xs flex items-center gap-2 transition-colors shadow-xs"
        >
          <Plus size={14} />
          <span>Generate Tax Invoice</span>
        </button>
      </div>

      {/* RECORD PAYMENT MODAL (create + post via dispatch) */}
      {showPaymentModal && selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight">Record Customer Payment</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {selectedInvoice.invoiceNumber} â€¢ {selectedInvoice.customerName}
                </p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Amount (â‚¹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                  <div className="mt-1 text-[10px] font-mono text-slate-500">
                    Invoice total: {formatINR(selectedInvoice.totalAmount)}
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Method *</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white font-medium focus:outline-none focus:border-slate-900"
                  >
                    {Object.values(PaymentMethod).map((m) => (
                      <option key={m} value={m}>{m.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Reference No.</label>
                  <input
                    type="text"
                    placeholder="UTR / cheque no."
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 font-mono bg-slate-50 border border-slate-200 rounded-xs p-2.5">
                The payment is allocated fully to this invoice. Posting also books the double entry
                (DR Bank/Cash, CR Accounts Receivable) and updates the invoice status automatically.
              </p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => submitPayment(selectedInvoice, false)}
                  className="px-4 py-2 bg-white border border-slate-300 disabled:opacity-50 text-slate-800 hover:bg-slate-50 rounded-xs font-semibold"
                >
                  Save Draft Only
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => submitPayment(selectedInvoice, true)}
                  className="px-5 py-2 bg-emerald-700 disabled:opacity-50 text-white hover:bg-emerald-800 rounded-xs font-semibold flex items-center gap-2"
                >
                  {busyAction === 'Pay' ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Recording...</span>
                    </>
                  ) : (
                    <span>Save & Post Payment</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE TAX INVOICE PREVIEW DRAWER */}
      {selectedInvoice && (() => {
        const inv = selectedInvoice;
        const isDraft = inv.apiStatus === 'DRAFT';
        const isFinalized = inv.apiStatus === 'FINALIZED';
        const isPartiallyPaid = inv.apiStatus === 'PARTIALLY_PAID';
        const isCancelled = inv.apiStatus === 'CANCELLED';
        const canFinalize = isDraft && inv.items.length > 0;
        const canCancel = isFinalized || isPartiallyPaid;

        const drawerFormData = buildInvoiceFormData(inv);

        const drawerCalculations = recalculateInvoice(drawerFormData);

        return (
          <div className="fixed inset-0 z-50 overflow-hidden">
            <div
              className="absolute inset-0 bg-neutral-950/40 backdrop-blur-2xs"
              onClick={() => setSelectedInvoiceId(null)}
            />
            <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 xs:pl-6 sm:pl-10">
              <div className="w-screen max-w-4xl bg-neutral-100 shadow-2xl border-l border-neutral-200 flex flex-col">
                {/* Drawer Header */}
                <div className="px-5 py-3 border-b border-neutral-200 flex items-center justify-between bg-white">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold uppercase bg-neutral-900 text-white px-2 py-0.5 rounded-xs">
                      TAX INVOICE
                    </span>
                    <span className="font-mono font-bold text-neutral-900">{formatInvoiceNo(inv.invoiceNumber)}</span>
                  </div>

                  {/* Template Switcher Pills */}
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {INVOICE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setDrawerTemplateId(tpl.id)}
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-xs transition-colors ${drawerTemplateId === tpl.id
                            ? 'bg-neutral-900 text-white font-bold'
                            : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                          }`}
                      >
                        {tpl.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        printInvoiceDocument(
                          '.printable-invoice-root',
                          formatInvoiceNo(selectedInvoice.invoiceNumber),
                        )
                      }
                      className="p-1.5 text-neutral-700 hover:text-neutral-900 border border-neutral-300 hover:bg-neutral-50 rounded-xs flex items-center gap-1 text-xs font-mono"
                    >
                      <Printer size={13} />
                      <span>Print</span>
                    </button>
                    <button
                      onClick={() => setSelectedInvoiceId(null)}
                      className="p-1.5 rounded-xs text-neutral-400 hover:text-neutral-700"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Printable Invoice Body using InvoiceRenderer */}
                <div className="p-4 sm:p-6 flex-1 overflow-y-auto">
                  {inv.items.length === 0 && (
                    <div className="mb-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xs px-4 py-3 text-xs font-mono">
                      Line items are loading (GET /invoices/:id)...
                    </div>
                  )}
                  <div className="printable-invoice-root">
                    <InvoiceRenderer data={drawerFormData} calculations={drawerCalculations} />
                  </div>
                </div>

                {/* Drawer Footer Actions â€” backend lifecycle operations */}
                <div className="p-4 border-t border-neutral-200 bg-white space-y-2">
                  {actionError && (
                    <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center gap-2">
                      <AlertCircle size={13} />
                      {actionError}
                    </div>
                  )}
                  {paySuccess && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 size={13} />
                        {paySuccess}
                      </span>
                      <button onClick={() => setPaySuccess('')} className="p-0.5 hover:text-emerald-950" title="Dismiss">
                        <X size={13} />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {canFinalize && (
                        <button
                          onClick={() => handleFinalize(inv)}
                          disabled={busyAction !== null}
                          className="px-3 py-1.5 bg-emerald-700 disabled:opacity-50 text-white hover:bg-emerald-800 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                          title="Issue the invoice: generates the invoice number and posts the double-entry journal"
                        >
                          {busyAction === 'Finalize' ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                          <span>Finalize & Issue</span>
                        </button>
                      )}
                      {isDraft && inv.items.length === 0 && (
                        <span className="text-[11px] font-mono text-amber-700">
                          Loading line items before finalize is available...
                        </span>
                      )}
                      {(inv.apiStatus !== 'PAID' && inv.apiStatus !== 'PARTIALLY_PAID') && (
                        <button
                          onClick={() => {
                            setSelectedInvoiceId(null);
                            setEditingDraftData({
                              id: inv.id,
                              formData: drawerFormData,
                            });
                          }}
                          disabled={busyAction !== null || inv.items.length === 0}
                          className="px-3 py-1.5 bg-neutral-900 disabled:opacity-50 text-white hover:bg-neutral-800 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                          title="Edit all details and line items of this invoice"
                        >
                          <Pencil size={13} />
                          <span>Edit Invoice</span>
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const input = window.prompt('Update draft notes', inv.notes || '');
                          if (input === null) return;
                          void runInvoiceAction('Update', () =>
                            dispatch(updateInvoice({ id: inv.id, payload: { notes: input || undefined } })).unwrap(),
                          );
                        }}
                        disabled={busyAction !== null}
                        className="px-3 py-1.5 bg-white disabled:opacity-50 border border-neutral-300 text-neutral-800 hover:bg-neutral-100 text-xs font-medium rounded-xs font-mono flex items-center gap-1.5"
                        title="PATCH /invoices/:id â€” draft notes (full item edits open the editor flow)"
                      >
                        {busyAction === 'Update' ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
                        <span>Edit Notes</span>
                      </button>
                      {canCancel && (
                        <button
                          onClick={() => openPaymentModal(inv)}
                          disabled={busyAction !== null}
                          className="px-3 py-1.5 bg-emerald-700 disabled:opacity-50 text-white hover:bg-emerald-800 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                          title="Record a customer payment against this invoice (creates + posts a payment)"
                        >
                          {busyAction === 'Pay' ? <Loader2 size={13} className="animate-spin" /> : <Wallet size={13} />}
                          <span>Record Payment</span>
                        </button>
                      )}
                      {canCancel && (
                        <button
                          onClick={() => handleCancel(inv)}
                          disabled={busyAction !== null}
                          className="px-3 py-1.5 bg-white disabled:opacity-50 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                          title="Cancels the invoice and reverses its posted journal entry"
                        >
                          {busyAction === 'Cancel' ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
                          <span>Cancel Invoice</span>
                        </button>
                      )}
                      {isDraft && (
                        <button
                          onClick={() => handleDeleteDraft(inv)}
                          disabled={busyAction !== null}
                          className="px-3 py-1.5 bg-white disabled:opacity-50 border border-neutral-300 text-neutral-700 hover:bg-neutral-100 text-xs font-medium rounded-xs font-mono flex items-center gap-1.5"
                        >
                          {busyAction === 'Delete' ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                          <span>Delete Draft</span>
                        </button>
                      )}
                      {inv.apiStatus === 'PAID' && (
                        <span className="text-[11px] font-mono text-emerald-700 flex items-center gap-1.5">
                          <CheckCircle2 size={13} /> Fully paid & settled
                        </span>
                      )}
                      {(inv.apiStatus === 'PAID' || inv.apiStatus === 'PARTIALLY_PAID') && (
                        <button
                          onClick={() => {
                            const posted = paymentsState.items.find(
                              (p) =>
                                p.status === PaymentStatus.POSTED &&
                                p.customerId === inv.customerId &&
                                p.allocations?.some((a) => a.invoiceId === inv.id),
                            );
                            if (posted) {
                              handleVoidPayment(inv, posted.id, posted.paymentNumber);
                            } else {
                              setActionError(
                                'No posted payment for this invoice in this session to void. Payments made in earlier sessions cannot be listed because the backend has no GET /payments endpoint.',
                              );
                            }
                          }}
                          disabled={busyAction !== null}
                          className="px-3 py-1.5 bg-white disabled:opacity-50 border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-medium rounded-xs font-mono flex items-center gap-1.5"
                          title="Void a posted payment (reverses its journal entry) â€” limited to payments created in this session"
                        >
                          {busyAction === 'Void' ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
                          <span>Void Payment</span>
                        </button>
                      )}
                      {isCancelled && (
                        <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5">
                          <Ban size={13} /> Cancelled â€” journal entry reversed
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => setSelectedInvoiceId(null)}
                      className="px-4 py-1.5 bg-neutral-900 text-white rounded-xs text-xs font-semibold font-mono"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};


