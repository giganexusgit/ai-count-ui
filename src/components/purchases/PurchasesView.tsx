import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  ScanLine,
  AlertCircle,
  Eye,
  X,
  CheckCircle2,
  Trash2,
  Banknote,
  Ban,
  RefreshCw,
  Loader2,
  ShieldCheck,
  FileText,
  ChevronDown,
  Pencil,
  Printer,
  ArrowUpDown,
  RotateCcw,
} from 'lucide-react';
import { printInvoiceDocument } from '../../utils/printInvoice';
import { useAccounting } from '../../context/AccountingContext';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { TablePagination, paginateItems } from '../common/TablePagination';
import { DateRangePicker } from '../common/DateRangePicker';
import {
  DateRangeFilter,
  SortOption,
  SORT_OPTIONS,
  matchesDateRange,
  sortRecords,
} from '../../utils/listFilters';
import {
  fetchVendorPayments,
  fetchVendorPaymentById,
  createVendorPayment,
  postVendorPayment,
  voidVendorPayment,
} from '../../features/vendorPayments/vendorPaymentsSlice';
import {
  fetchBills,
  fetchBillById,
  createBill,
  updateBill,
  deleteBill,
  finalizeBill,
  cancelBill,
} from '../../features/purchases/purchasesSlice';
import { fetchAccounts } from '../../features/accounts/accountsSlice';
import { fetchProducts } from '../../features/products/productsSlice';
import {
  fetchInventoryMovements,
  fetchLowStockProducts,
} from '../../features/inventory/inventorySlice';
import { productsApi } from '../../api/productsApi';
import { purchasesApi, type PurchaseSummary } from '../../api/purchasesApi';
import type { Product } from '../../api/productsTypes';
import { VendorPaymentStatus } from '../../api/vendorPaymentsTypes';
import type { VendorPayment } from '../../api/vendorPaymentsTypes';
import type { CreatePurchaseBillDto, PurchaseBill } from '../../api/purchasesTypes';
import { PurchaseBillEditor } from './PurchaseBillEditor';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { formatINR, formatDate } from '../../utils/formatters';

interface PurchasesViewProps {
  navigate: (route: string) => void;
  initialRecordBill?: boolean;
}

const formatBillNo = (num?: string) => (num || '').replace(/^DRAFT-/i, '');

const BILL_STATUS_TABS = ['All', 'DRAFT', 'FINALIZED', 'CANCELLED', 'PAID', 'PARTIALLY_PAID'];

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  navigate,
  initialRecordBill = false,
}) => {
  // Vendors still come from AccountingContext (which maps the vendors Redux
  // slice onto the legacy UI shape); they are real backend data, not mock.
  const { vendors, currentOrg } = useAccounting();
  const dispatch = useAppDispatch();
  const vpState = useAppSelector((state) => state.vendorPayments);
  const accountsState = useAppSelector((state) => state.accounts);
  const billsState = useAppSelector((state) => state.purchases);
  const activeOrganizationId = useAppSelector(
    (state) => state.organizations.activeOrganizationId,
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [vendorFilter, setVendorFilter] = useState<string>('');
  const [itcFilter, setItcFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE'>('ALL');
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ from: '', to: '' });
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(initialRecordBill);
  const [isOcrScanning, setIsOcrScanning] = useState(false);

  // ────────────────────────────────────────────────────────────────
  // PURCHASE BILLS — real backend module (GET/POST/PATCH/DELETE
  // /api/v1/bills + finalize/cancel). The list loads on mount / tenant
  // switch / refresh; every mutation goes through the purchasesSlice
  // thunks via dispatch().
  // ────────────────────────────────────────────────────────────────
  const [billRefresh, setBillRefresh] = useState(0);
  const [billError, setBillError] = useState('');
  const [billSuccess, setBillSuccess] = useState('');
  const [billBusy, setBillBusy] = useState<string | null>(null);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);

  // ────────────────────────────────────────────────────────────────
  // VENDOR PAYMENTS — real backend module (GET/POST /vendor-payments).
  // ────────────────────────────────────────────────────────────────
  const [vpRefresh, setVpRefresh] = useState(0);
  const [vpError, setVpError] = useState('');
  const [vpSuccess, setVpSuccess] = useState('');
  const [vpBusy, setVpBusy] = useState<string | null>(null);

  // Pay-vendor modal state (POST /vendor-payments)
  const [showPayModal, setShowPayModal] = useState(false);
  const [payVendorId, setPayVendorId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payRef, setPayRef] = useState('');

  // Detail modal state (GET /vendor-payments/{id} + post/void actions)
  const [selectedVpId, setSelectedVpId] = useState<string | null>(null);
  const [postAccountId, setPostAccountId] = useState('');

  useEffect(() => {
    if (!activeOrganizationId) return;
    if (dateRange.from && dateRange.to && dateRange.from > dateRange.to) return;

    let cancelled = false;
    setSummaryLoading(true);
    purchasesApi
      .getSummary({
        fromDate: dateRange.from || undefined,
        toDate: dateRange.to || undefined,
      })
      .then((res) => {
        if (!cancelled) {
          setSummary(res);
        }
      })
      .catch(() => {
        // Keep previous summary or zeroed fallback if request fails
      })
      .finally(() => {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeOrganizationId,
    dateRange.from,
    dateRange.to,
    billRefresh,
    vpRefresh,
    billsState.items,
    vpState.items,
  ]);

  useEffect(() => {
    if (activeOrganizationId) {
      dispatch(fetchBills());
    }
  }, [activeOrganizationId, billRefresh, dispatch]);

  useEffect(() => {
    if (activeOrganizationId) {
      dispatch(fetchVendorPayments());
    }
  }, [activeOrganizationId, vpRefresh, dispatch]);

  // "View bill" → GET /bills/:id to refresh status/items; the fulfilled case
  // upserts into the list so the drawer re-renders with fresh data.
  useEffect(() => {
    if (selectedBillId) {
      dispatch(fetchBillById(selectedBillId));
    }
  }, [selectedBillId, dispatch]);

  // Accounts feed the "pay from" picker in the post action; fetched once.
  useEffect(() => {
    if (activeOrganizationId && accountsState.status === 'idle') {
      dispatch(fetchAccounts());
    }
  }, [activeOrganizationId, accountsState.status, dispatch]);

  const vendorNameById = useMemo(() => {
    const map = new Map<string, string>();
    vendors.forEach((v) => map.set(v.id, v.name));
    return map;
  }, [vendors]);

  const vendorLabel = (b: PurchaseBill) =>
    b.vendorNameSnapshot || b.vendor?.name || vendorNameById.get(b.vendorId) || '—';
  const vendorGstinLabel = (b: PurchaseBill) =>
    b.vendorGstinSnapshot || b.vendor?.gstin || '';

  const selectedVp: VendorPayment | null = selectedVpId
    ? vpState.items.find((p) => p.id === selectedVpId) ?? null
    : null;

  const selectedBill: PurchaseBill | null = selectedBillId
    ? billsState.items.find((b) => b.id === selectedBillId) ?? null
    : null;

  const openPayModal = () => {
    setPayVendorId(vendors[0]?.id || '');
    setPayAmount('');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayRef('');
    setVpError('');
    setShowPayModal(true);
  };

  const submitVendorPayment = async () => {
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      setVpError('Enter a payment amount greater than zero.');
      return;
    }
    setVpBusy('create');
    setVpError('');
    try {
      const created = await dispatch(
        createVendorPayment({
          vendorId: payVendorId || undefined,
          amount,
          paymentDate: payDate,
          referenceNumber: payRef.trim() ? payRef.trim() : undefined,
        }),
      ).unwrap();
      setShowPayModal(false);
      setVpSuccess(`Payment ${created.paymentNumber} saved as DRAFT.`);
    } catch (err) {
      setVpError(getApiErrorMessage(err, 'Failed to create the vendor payment.'));
    } finally {
      setVpBusy(null);
    }
  };

  const openVpDetail = (id: string) => {
    setSelectedVpId(id);
    setVpError('');
    setVpSuccess('');
    // Refresh the record from GET /vendor-payments/{id}
    dispatch(fetchVendorPaymentById(id));
  };

  const handlePostVp = async (vp: VendorPayment) => {
    if (!postAccountId) {
      setVpError('Select the bank/cash account to pay from before posting.');
      return;
    }
    setVpBusy('post');
    setVpError('');
    try {
      const posted = await dispatch(
        postVendorPayment({ id: vp.id, paymentAccountId: postAccountId }),
      ).unwrap();
      setVpSuccess(`Payment ${posted.paymentNumber} posted to the ledger.`);
    } catch (err) {
      setVpError(getApiErrorMessage(err, 'Failed to post the vendor payment.'));
    } finally {
      setVpBusy(null);
    }
  };

  const handleVoidVp = async (vp: VendorPayment) => {
    if (!window.confirm(`Void payment ${vp.paymentNumber}? Its journal entry will be reversed.`)) return;
    setVpBusy('void');
    setVpError('');
    try {
      await dispatch(voidVendorPayment(vp.id)).unwrap();
      setVpSuccess(`Payment ${vp.paymentNumber} voided (journal entry reversed).`);
    } catch (err) {
      setVpError(getApiErrorMessage(err, 'Failed to void the vendor payment.'));
    } finally {
      setVpBusy(null);
    }
  };

  // ────────────────────────────────────────────────────────────────
  // PURCHASE BILLS — lifecycle actions (backend status rules).
  // Only DRAFT bills can be updated/finalized/deleted; only FINALIZED
  // bills can be cancelled (and not PAID/PARTIALLY_PAID).
  // ────────────────────────────────────────────────────────────────
  const runBillAction = async (label: string, action: () => Promise<unknown>, onDone?: () => void) => {
    setBillBusy(label);
    setBillError('');
    try {
      await action();
      onDone?.();
    } catch (err) {
      setBillError(getApiErrorMessage(err, `Failed to ${label.toLowerCase()} the purchase bill.`));
    } finally {
      setBillBusy(null);
    }
  };

  const syncInventoryAndProducts = () => {
    void dispatch(fetchInventoryMovements({ force: true }));
    void dispatch(fetchLowStockProducts({ force: true }));
  };

  const handleFinalizeBill = (bill: PurchaseBill) =>
    runBillAction(
      'Finalize',
      () => dispatch(finalizeBill(bill.id)).unwrap(),
      syncInventoryAndProducts,
    );

  const handleCancelBill = (bill: PurchaseBill) => {
    if (!window.confirm(`Cancel purchase bill ${bill.billNumber}? Its posted journal entry will be reversed.`)) return;
    void runBillAction(
      'Cancel',
      () => dispatch(cancelBill(bill.id)).unwrap(),
      syncInventoryAndProducts,
    );
  };

  const handleDeleteDraft = (bill: PurchaseBill) => {
    const msg =
      bill.status === 'FINALIZED'
        ? `Delete finalized purchase bill ${bill.billNumber}? Its journal entry, ITC, and stock will be reversed.`
        : `Delete purchase bill ${bill.billNumber}? This cannot be undone.`;
    if (!window.confirm(msg)) return;
    void runBillAction('Delete', async () => {
      await dispatch(deleteBill(bill.id)).unwrap();
      syncInventoryAndProducts();
      setSelectedBillId(null);
    });
  };

  const handleEditNotes = (bill: PurchaseBill) => {
    const input = window.prompt('Update draft notes', bill.notes || '');
    if (input === null) return;
    void runBillAction('Update', () =>
      dispatch(updateBill({ id: bill.id, payload: { notes: input || undefined } })).unwrap(),
    );
  };

  // New / Edit Purchase Bill form
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [editingBillObj, setEditingBillObj] = useState<PurchaseBill | null>(null);
  const [billNumber, setBillNumber] = useState('');
  const [selectedVendorId, setSelectedVendorId] = useState(vendors[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [taxableAmount, setTaxableAmount] = useState('');
  const [billDiscountAmt, setBillDiscountAmt] = useState('0');
  const [gstRate, setGstRate] = useState('18');
  const [itcEligible, setItcEligible] = useState(true);

  // Dynamic Catalogue & Tyre Size selection (backed by PostgreSQL products + price lists)
  const productsState = useAppSelector((state) => state.products);
  const [selectedCatalogBrand, setSelectedCatalogBrand] = useState('');
  const [tyreSizeSearch, setTyreSizeSearch] = useState('');
  const [catalogSearchResults, setCatalogSearchResults] = useState<Product[]>([]);
  const [catalogSearching, setCatalogSearching] = useState(false);
  const [selectedCatalogProduct, setSelectedCatalogProduct] = useState<Product | null>(null);
  const [billQuantity, setBillQuantity] = useState('1');
  const [unitExclusiveRate, setUnitExclusiveRate] = useState<number | null>(null);
  const [selectedProductHsn, setSelectedProductHsn] = useState('');
  const [catalogDropdownOpen, setCatalogDropdownOpen] = useState(false);
  const catalogBoxRef = useRef<HTMLDivElement>(null);
  const catalogSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!catalogDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (catalogBoxRef.current && !catalogBoxRef.current.contains(e.target as Node)) {
        setCatalogDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    catalogSearchInputRef.current?.focus();
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [catalogDropdownOpen]);

  useEffect(() => {
    if (isRecordModalOpen && productsState.status === 'idle') {
      dispatch(fetchProducts({ force: true }));
    }
  }, [isRecordModalOpen, productsState.status, dispatch]);

  const catalogBrands = useMemo(() => {
    const set = new Set<string>();
    for (const p of productsState.items) {
      const b = (p.brandName || p.brand?.name || '').trim();
      if (b) set.add(b);
    }
    if (set.size === 0) {
      ['Amaron', 'BKT', 'Bridgestone', 'Continental', 'Exide', 'Michelin', 'PowerZone', 'Thyros', 'Zenova'].forEach((b) =>
        set.add(b),
      );
    }
    return Array.from(set).sort();
  }, [productsState.items]);

  useEffect(() => {
    if (!isRecordModalOpen) return;
    let cancelled = false;
    const term = tyreSizeSearch.trim();
    const termLower = term.toLowerCase();

    const filterLocalProducts = () =>
      productsState.items
        .filter((p) => {
          const brand = (p.brandName || p.brand?.name || '').trim();
          if (selectedCatalogBrand && brand.toLowerCase() !== selectedCatalogBrand.toLowerCase()) {
            return false;
          }
          if (!termLower) return true;
          const haystack = [
            p.name,
            p.sku,
            p.tyreSize,
            p.normalizedTyreSize,
            p.manufacturerProductCode,
            p.materialCode,
            p.batteryCapacity,
            p.pattern,
            brand,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(termLower);
        })
        .slice(0, 60);

    // Populate immediately from loaded products so the dropdown is responsive
    setCatalogSearchResults(filterLocalProducts());

    const timer = setTimeout(async () => {
      setCatalogSearching(true);
      try {
        const res = await productsApi.search(term, 60, selectedCatalogBrand || undefined);
        if (!cancelled) {
          const filtered = selectedCatalogBrand
            ? res.data.filter(
                (p) =>
                  (p.brandName || p.brand?.name || '').toLowerCase() ===
                  selectedCatalogBrand.toLowerCase(),
              )
            : res.data;
          setCatalogSearchResults(filtered.length > 0 ? filtered : filterLocalProducts());
        }
      } catch {
        if (!cancelled) {
          setCatalogSearchResults(filterLocalProducts());
        }
      } finally {
        if (!cancelled) setCatalogSearching(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isRecordModalOpen, selectedCatalogBrand, tyreSizeSearch, productsState.items]);

  const handleSelectCatalogProduct = async (productId: string) => {
    if (!productId) {
      setSelectedCatalogProduct(null);
      setUnitExclusiveRate(null);
      setSelectedProductHsn('');
      return;
    }
    const prod =
      catalogSearchResults.find((p) => p.id === productId) ||
      productsState.items.find((p) => p.id === productId) ||
      null;
    if (!prod) return;

    setSelectedCatalogProduct(prod);
    const qty = Math.max(1, parseFloat(billQuantity) || 1);
    const initialGst = Number(prod.gstRate || prod.taxRate?.rate || (prod.productCategory === 'Batteries' ? 28 : 18));
    const usesExclusiveNlp = prod.nlp != null && prod.dealerPrice == null;
    const rawPrice = Number(
      prod.dealerPrice ?? prod.nlp ?? prod.purchasePrice ?? prod.retailerPrice ?? prod.rcp ?? prod.salePrice ?? 0,
    );
    const initialRate =
      !usesExclusiveNlp && prod.priceIncludesGst && initialGst > 0
        ? Math.round((rawPrice / (1 + initialGst / 100)) * 100) / 100
        : rawPrice;

    setSelectedProductHsn(
      prod.hsn || prod.taxRate?.hsnCode || (prod.productCategory === 'Batteries' ? '85071000' : '40111010'),
    );
    setGstRate(String(initialGst));
    setUnitExclusiveRate(initialRate);
    if (initialRate > 0) {
      setTaxableAmount(String(Math.round(qty * initialRate * 100) / 100));
    }

    try {
      const [info, activated] = await Promise.all([
        productsApi.getPriceInfo(prod.id).catch(() => null),
        prod.isActivated === false && prod.masterProductId
          ? productsApi.activateMaster(prod.masterProductId).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (activated?.id) {
        setSelectedCatalogProduct(activated);
      }
      if (info) {
        const nextGst = Number(info.applicableGstRate ?? initialGst);
        const nextRate = Number(info.exclusiveRate ?? initialRate);
        setSelectedProductHsn(info.hsn || info.taxConfig?.hsnCode || prod.hsn || '40111010');
        setGstRate(String(nextGst));
        setUnitExclusiveRate(nextRate);
        if (nextRate > 0) {
          setTaxableAmount(String(Math.round(qty * nextRate * 100) / 100));
        }
      }
    } catch {
      // keep initial values
    }
  };

  const handleBillQuantityChange = (val: string) => {
    setBillQuantity(val);
    const qty = parseFloat(val);
    if (unitExclusiveRate !== null && !Number.isNaN(qty) && qty > 0) {
      setTaxableAmount(String(Math.round(qty * unitExclusiveRate * 100) / 100));
    }
  };

  const openBillModal = () => {
    setEditingBillId(null);
    setEditingBillObj(null);
    if (!selectedVendorId && vendors.length > 0) {
      setSelectedVendorId(vendors[0].id);
    }
    setBillNumber('');
    setDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setTaxableAmount('');
    setBillDiscountAmt('0');
    setGstRate('18');
    setItcEligible(true);
    setSelectedCatalogProduct(null);
    setTyreSizeSearch('');
    setBillQuantity('1');
    setUnitExclusiveRate(null);
    setSelectedProductHsn('');
    setBillError('');
    setBillSuccess('');
    setIsRecordModalOpen(true);
  };

  const openEditBillModal = (bill: PurchaseBill) => {
    setSelectedBillId(null);
    setEditingBillId(bill.id);
    setEditingBillObj(bill);
    setBillNumber(bill.vendorInvoiceNumber || '');
    setSelectedVendorId(bill.vendorId || vendors[0]?.id || '');
    setDate(bill.billDate ? bill.billDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setDueDate(bill.dueDate ? bill.dueDate.slice(0, 10) : '');
    setItcEligible(bill.itcEligible !== false);

    const firstItem = bill.items?.[0];
    if (firstItem) {
      const qty = Math.max(1, Number(firstItem.quantity) || 1);
      const unitPrice = Number(firstItem.unitPrice) || 0;
      const gross = Math.round(qty * unitPrice * 100) / 100;
      const disc = Number(firstItem.discount) || 0;

      setBillQuantity(String(qty));
      setTaxableAmount(String(gross || Number(bill.grossSubtotal) || Number(bill.taxableAmount) || ''));
      setBillDiscountAmt(String(Math.round(disc * 100) / 100));
      setGstRate(String(Number(firstItem.taxRate) || 18));
      setSelectedProductHsn(firstItem.hsn || '40111010');
      setUnitExclusiveRate(unitPrice || null);
      const matched = firstItem.productId
        ? productsState.items.find((p) => p.id === firstItem.productId) || null
        : null;
      setSelectedCatalogProduct(matched);
    } else {
      setBillQuantity('1');
      setTaxableAmount(String(Number(bill.grossSubtotal) || Number(bill.taxableAmount) || ''));
      setBillDiscountAmt('0');
      setGstRate('18');
      setSelectedProductHsn('40111010');
      setUnitExclusiveRate(null);
      setSelectedCatalogProduct(null);
    }

    setBillError('');
    setBillSuccess('');
    setIsRecordModalOpen(true);
  };

  // Simulated OCR autofill demo
  const handleSimulateOcr = () => {
    setIsOcrScanning(true);
    setTimeout(() => {
      setIsOcrScanning(false);
      setBillNumber('OCR-INV-7712');
      if (vendors.length > 1) {
        setSelectedVendorId(vendors[1].id);
      }
      setTaxableAmount('84500');
      setGstRate('18');
      setDate('2026-08-06');
      setDueDate('2026-09-05');
      setItcEligible(true);
    }, 900);
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (billBusy) return;
    if (!selectedVendorId) {
      setBillError('Select a supplier / vendor before saving the bill.');
      return;
    }
    const taxable = parseFloat(taxableAmount);
    if (!taxable || taxable <= 0) {
      setBillError('Enter a taxable material cost greater than zero.');
      return;
    }
    const discountAmt = Math.max(0, Math.round((parseFloat(billDiscountAmt) || 0) * 100) / 100);
    if (discountAmt >= taxable) {
      setBillError('Discount amount must be less than the material cost.');
      return;
    }
    const rate = parseFloat(gstRate) || 0;
    const qty = Math.max(0.0001, parseFloat(billQuantity) || 1);
    const computedUnitPrice = Math.round((taxable / qty) * 100) / 100;

    setBillBusy(editingBillId ? 'update' : 'create');
    setBillError('');
    try {
      const payload = {
        vendorId: selectedVendorId,
        vendorInvoiceNumber: billNumber.trim() ? billNumber.trim() : undefined,
        billDate: date,
        dueDate: dueDate || undefined,
        itcEligible,
        items: [
          {
            ...(selectedCatalogProduct ? { productId: selectedCatalogProduct.id } : {}),
            description: selectedCatalogProduct
              ? selectedCatalogProduct.name
              : 'Industrial Inward Material Purchase',
            hsn: selectedProductHsn || '40111010',
            quantity: qty,
            unitPrice: computedUnitPrice,
            discount: discountAmt,
            taxRate: rate,
            itcEligible,
          },
        ],
      };

      if (editingBillId) {
        await dispatch(updateBill({ id: editingBillId, payload })).unwrap();
        syncInventoryAndProducts();
        setBillSuccess('Purchase bill updated.');
      } else {
        await dispatch(createBill(payload)).unwrap();
        setBillSuccess('Purchase bill saved as DRAFT.');
      }
      setIsRecordModalOpen(false);
      setEditingBillId(null);
      setBillNumber('');
      setTaxableAmount('');
      setBillDiscountAmt('0');
      setSelectedCatalogProduct(null);
      setTyreSizeSearch('');
      setBillQuantity('1');
      setUnitExclusiveRate(null);
    } catch (err) {
      setBillError(
        getApiErrorMessage(
          err,
          editingBillId ? 'Failed to update the purchase bill.' : 'Failed to create the purchase bill.',
        ),
      );
    } finally {
      setBillBusy(null);
    }
  };

  const hasCustomDateFilter = Boolean(dateRange.from || dateRange.to);
  const totalPurchases = Math.round(summary?.totalPurchases ?? 0);
  const totalBillsCount = summary?.totalBillsCount ?? 0;
  const totalItc = summary?.claimableItc ?? 0;
  const itcEligibleCount = summary?.itcEligibleCount ?? 0;
  const openPayables = Math.round(summary?.payablesToSettle ?? 0);
  const openPayablesCount = summary?.payablesBillsCount ?? 0;
  const totalSettledPayments = Math.round(summary?.paidAndSettled ?? 0);
  const paidSettledCount = summary?.paidCount ?? 0;
  const paidSettledLabel =
    summary?.paidSource === 'purchase_bills'
      ? 'paid bills settled'
      : 'vendor payments posted';

  const vendorFilterOptions = Array.from(
    new Map(
      billsState.items
        .map((b) => vendorLabel(b).trim())
        .filter((name) => name && name !== '—')
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  ).sort((a, b) => a.localeCompare(b));

  const filteredBills = sortRecords(
    billsState.items.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (
        vendorFilter &&
        vendorLabel(b).trim().toLowerCase() !== vendorFilter.toLowerCase()
      ) {
        return false;
      }
      if (itcFilter === 'ELIGIBLE' && !(Number(b.itcClaimedAmount) > 0)) return false;
      if (itcFilter === 'INELIGIBLE' && Number(b.itcClaimedAmount) > 0) return false;
      if (!matchesDateRange(b.billDate, dateRange)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          b.billNumber.toLowerCase().includes(q) ||
          (b.vendorInvoiceNumber || '').toLowerCase().includes(q) ||
          vendorLabel(b).toLowerCase().includes(q) ||
          vendorGstinLabel(b).toLowerCase().includes(q)
        );
      }
      return true;
    }),
    sortBy,
    {
      getDate: (b) => b.billDate || '',
      getAmount: (b) => Math.round(Number(b.grandTotal || 0)),
      getNumber: (b) => b.billNumber || '',
      getParty: (b) => vendorLabel(b),
    },
  );
  const paginatedBills = paginateItems(filteredBills, page, pageSize);

  const billStatusBadgeClass = (status: PurchaseBill['status']) => {
    switch (status) {
      case 'FINALIZED':
      case 'PAID':
        return 'bg-emerald-100 text-emerald-900';
      case 'PARTIALLY_PAID':
        return 'bg-amber-100 text-amber-900';
      case 'CANCELLED':
        return 'bg-red-100 text-red-900';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  const handleSaveBillPayload = async (payload: CreatePurchaseBillDto) => {
    if (billBusy) return;
    setBillBusy(editingBillId ? 'update' : 'create');
    setBillError('');
    try {
      if (editingBillId) {
        await dispatch(updateBill({ id: editingBillId, payload })).unwrap();
        syncInventoryAndProducts();
        setBillSuccess('Purchase bill updated.');
      } else {
        await dispatch(createBill(payload)).unwrap();
        setBillSuccess('Purchase bill saved as DRAFT.');
      }
      setIsRecordModalOpen(false);
      setEditingBillId(null);
      setEditingBillObj(null);
    } catch (err) {
      setBillError(
        getApiErrorMessage(
          err,
          editingBillId ? 'Failed to update the purchase bill.' : 'Failed to create the purchase bill.',
        ),
      );
    } finally {
      setBillBusy(null);
    }
  };

  if (isRecordModalOpen) {
    return (
      <PurchaseBillEditor
        vendors={vendors}
        products={productsState.items}
        currentOrg={currentOrg}
        editingBill={editingBillObj}
        isSaving={billBusy === 'create' || billBusy === 'update'}
        saveError={billError}
        onClearError={() => setBillError('')}
        onCancel={() => {
          setIsRecordModalOpen(false);
          setEditingBillId(null);
          setEditingBillObj(null);
          if (initialRecordBill) navigate('/purchases');
        }}
        onSubmit={handleSaveBillPayload}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 p-6 rounded-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-950 tracking-tight">
            Purchases & Vendor Inwarding
          </h1>
          <p className="text-xs text-slate-500 font-mono mt-1">
            Vendor tax invoices, GSTR-2B Input Tax Credit (ITC) reconciliation & Payables
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              openBillModal();
              handleSimulateOcr();
            }}
            className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold px-3.5 py-2 rounded-xs flex items-center gap-1.5 transition-colors"
          >
            <ScanLine size={14} className="text-slate-700" />
            <span>Bill Ingestion (OCR)</span>
          </button>
          <button
            onClick={openPayModal}
            id="record-vendor-payment-btn"
            className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-4 py-2 rounded-xs flex items-center gap-2 transition-colors"
          >
            <Banknote size={14} />
            <span>Pay Vendor</span>
          </button>
          <button
            onClick={openBillModal}
            id="record-vendor-bill-btn"
            className="bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-xs flex items-center gap-2 transition-colors"
          >
            <Plus size={14} />
            <span>Record Vendor Bill</span>
          </button>
        </div>
      </div>

      {/* ───── VENDOR PAYMENTS (real backend module) ───── */}
      <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
        <div className="border-b border-slate-200 p-4 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Banknote size={15} className="text-emerald-700" />
              Vendor Payments — Outgoing Cash Disbursements
            </h3>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              GET /vendor-payments • drafts → post (books journal) → void (reverses journal)
            </p>
          </div>
          <button
            onClick={() => setVpRefresh((t) => t + 1)}
            disabled={vpState.status === 'loading'}
            className="bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-xs flex items-center gap-1.5"
          >
            <RefreshCw size={13} className={vpState.status === 'loading' ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-4 space-y-3">
          {vpError && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><AlertCircle size={13} />{vpError}</span>
              <button onClick={() => setVpError('')} className="p-0.5 hover:text-red-950" title="Dismiss">
                <X size={13} />
              </button>
            </div>
          )}
          {vpSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><CheckCircle2 size={13} />{vpSuccess}</span>
              <button onClick={() => setVpSuccess('')} className="p-0.5 hover:text-emerald-950" title="Dismiss">
                <X size={13} />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left swiss-table border-collapse">
              <thead>
                <tr>
                  <th className="w-36">Payment No</th>
                  <th>Vendor</th>
                  <th className="w-28">Date</th>
                  <th className="w-32">Reference</th>
                  <th className="text-right w-32">Amount</th>
                  <th className="text-center w-28">Status</th>
                  <th className="text-right w-20">Actions</th>
                </tr>
              </thead>
              <tbody>
                {vpState.status === 'loading' && vpState.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400 text-xs font-mono flex items-center justify-center gap-2">
                      <Loader2 size={14} className="animate-spin" /> Loading vendor payments...
                    </td>
                  </tr>
                ) : vpState.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400 text-xs font-mono">
                      No vendor payments yet. Use “Pay Vendor” to create one.
                    </td>
                  </tr>
                ) : (
                  vpState.items.map((vp) => (
                    <tr
                      key={vp.id}
                      onClick={() => openVpDetail(vp.id)}
                      className="cursor-pointer hover:bg-slate-50 transition-colors"
                    >
                      <td className="font-mono font-bold text-slate-900 whitespace-nowrap">{vp.paymentNumber}</td>
                      <td className="text-xs font-semibold text-slate-900">
                        {(vp.vendorId && vendorNameById.get(vp.vendorId)) || 'Unassigned'}
                      </td>
                      <td className="font-mono text-slate-600 whitespace-nowrap text-xs">{formatDate(vp.paymentDate)}</td>
                      <td className="font-mono text-slate-600 whitespace-nowrap text-xs">{vp.referenceNumber || '—'}</td>
                      <td className="text-right font-mono font-bold text-slate-950 whitespace-nowrap">{formatINR(Number(vp.amount))}</td>
                      <td className="text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${vp.status === VendorPaymentStatus.POSTED
                              ? 'bg-emerald-100 text-emerald-900'
                              : vp.status === VendorPaymentStatus.VOIDED
                                ? 'bg-red-100 text-red-900'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                        >
                          {vp.status}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => openVpDetail(vp.id)}
                          className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xs"
                          title="View payment (GET /vendor-payments/{id})"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredBills.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 p-4 rounded-xs">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            {hasCustomDateFilter ? 'Total Purchases' : 'Total Purchases (FY)'}
          </div>
          <div className={`text-xl font-bold font-mono text-slate-950 mt-1.5 transition-opacity ${summaryLoading ? 'animate-pulse opacity-60' : ''}`}>
            {formatINR(totalPurchases, false)}
          </div>
          <div className="mt-1 text-[10px] font-mono text-slate-500">
            {totalBillsCount} inward bills registered
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xs">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Claimable ITC (Tax Credit)
          </div>
          <div className={`text-xl font-bold font-mono text-emerald-700 mt-1.5 transition-opacity ${summaryLoading ? 'animate-pulse opacity-60' : ''}`}>
            {formatINR(totalItc, false)}
          </div>
          <div className="mt-1 text-[10px] font-mono text-emerald-700 font-semibold">
            {itcEligibleCount} bills eligible under Sec 16(2)
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xs">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Payables to Settle
          </div>
          <div className={`text-xl font-bold font-mono text-slate-950 mt-1.5 transition-opacity ${summaryLoading ? 'animate-pulse opacity-60' : ''}`}>
            {formatINR(openPayables, false)}
          </div>
          <div className="mt-1 text-[10px] font-mono text-slate-600">
            {openPayablesCount} bills awaiting payment
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xs">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            Paid &amp; Settled
          </div>
          <div className={`text-xl font-bold font-mono text-emerald-700 mt-1.5 transition-opacity ${summaryLoading ? 'animate-pulse opacity-60' : ''}`}>
            {formatINR(totalSettledPayments, false)}
          </div>
          <div className="mt-1 text-[10px] font-mono text-slate-500">
            {paidSettledCount} {paidSettledLabel}
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white border border-slate-200 rounded-xs p-3.5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            {BILL_STATUS_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setStatusFilter(tab);
                  setPage(1);
                }}
                className={`px-3 py-1 text-xs font-mono rounded-xs transition-colors whitespace-nowrap ${
                  statusFilter === tab
                    ? 'bg-slate-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="text-[11px] text-slate-500 font-mono whitespace-nowrap">
              Showing <span className="font-semibold text-slate-800">{filteredBills.length}</span> purchase vouchers
            </div>
            <button
              onClick={() => setBillRefresh((t) => t + 1)}
              disabled={billsState.status === 'loading'}
              className="h-7 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold px-2.5 rounded-xs inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw size={12} className={billsState.status === 'loading' ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search bill no, vendor, GSTIN..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50/70 border border-slate-200 rounded-xs focus:bg-white focus:outline-none focus:border-slate-900 transition-colors"
            />
          </div>

          <select
            aria-label="Filter by vendor"
            value={vendorFilter}
            onChange={(e) => {
              setVendorFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 w-full sm:w-44 px-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-900 truncate transition-colors"
          >
            <option value="">All Vendors</option>
            {vendorFilterOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by ITC status"
            value={itcFilter}
            onChange={(e) => {
              setItcFilter(e.target.value as 'ALL' | 'ELIGIBLE' | 'INELIGIBLE');
              setPage(1);
            }}
            className="h-9 w-full sm:w-32 px-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-900 transition-colors"
          >
            <option value="ALL">All ITC</option>
            <option value="ELIGIBLE">ITC Eligible</option>
            <option value="INELIGIBLE">Ineligible</option>
          </select>

          <DateRangePicker
            value={dateRange}
            commitOnApply
            onChange={(next) => {
              setDateRange(next);
              setPage(1);
            }}
            className="w-full sm:w-48"
          />

          <div className="relative w-full sm:w-48">
            <ArrowUpDown size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              aria-label="Sort purchase bills"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              className="h-9 w-full pl-8 pr-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-900 transition-colors"
            >
              {SORT_OPTIONS('Vendor', 'Bill No').map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {(searchQuery || vendorFilter || itcFilter !== 'ALL' || dateRange.from || dateRange.to || sortBy !== 'date-desc') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setVendorFilter('');
                setItcFilter('ALL');
                setDateRange({ from: '', to: '' });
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

      {/* Purchases Table */}
      <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
        <div className="p-4 space-y-3">
          {billsState.error && billsState.items.length === 0 && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertCircle size={13} />
                {getApiErrorMessage({ message: billsState.error }, 'Failed to load purchase bills.')}
              </span>
              <button
                onClick={() => setBillRefresh((t) => t + 1)}
                className="px-2 py-0.5 border border-red-300 rounded-xs text-red-900 hover:bg-red-100"
              >
                Retry
              </button>
            </div>
          )}
          {billError && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><AlertCircle size={13} />{billError}</span>
              <button onClick={() => setBillError('')} className="p-0.5 hover:text-red-950" title="Dismiss">
                <X size={13} />
              </button>
            </div>
          )}
          {billSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><CheckCircle2 size={13} />{billSuccess}</span>
              <button onClick={() => setBillSuccess('')} className="p-0.5 hover:text-emerald-950" title="Dismiss">
                <X size={13} />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left swiss-table border-collapse">
              <thead>
                <tr>
                  <th className="w-28">Bill No</th>
                  <th>Vendor & GSTIN</th>
                  <th className="w-24">Bill Date</th>
                  <th className="w-24">Due Date</th>
                  <th className="text-right w-28">Taxable Amt</th>
                  <th className="text-right w-24">GST Tax</th>
                  <th className="text-right w-32">Total Bill</th>
                  <th className="text-center w-28">ITC Status</th>
                  <th className="text-center w-24">Status</th>
                  <th className="text-right w-24">Actions</th>
                </tr>
              </thead>
              <tbody>
                {billsState.status === 'loading' && billsState.items.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400 text-xs font-mono flex items-center justify-center gap-2">
                      <Loader2 size={14} className="animate-spin" /> Loading purchase bills...
                    </td>
                  </tr>
                ) : billsState.items.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400 text-xs font-mono">
                      No purchase bills yet. Use “Record Vendor Bill” to create one.
                    </td>
                  </tr>
                ) : (
                  paginatedBills.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => {
                        setSelectedBillId(b.id);
                        setBillError('');
                        setBillSuccess('');
                      }}
                      className="cursor-pointer hover:bg-slate-50 transition-colors"
                    >
                      <td className="font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatBillNo(b.billNumber)}
                      </td>
                      <td className="text-xs">
                        <div className="font-semibold text-slate-900">{vendorLabel(b)}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          GSTIN: {vendorGstinLabel(b) || '—'}
                        </div>
                      </td>
                      <td className="font-mono text-slate-600 whitespace-nowrap text-xs">
                        {formatDate(b.billDate)}
                      </td>
                      <td className="font-mono text-slate-600 whitespace-nowrap text-xs">
                        {b.dueDate ? formatDate(b.dueDate) : '—'}
                      </td>
                      <td className="text-right font-mono text-slate-700 whitespace-nowrap">
                        {formatINR(Number(b.taxableAmount))}
                      </td>
                      <td className="text-right font-mono text-slate-600 whitespace-nowrap text-xs">
                        {formatINR(Number(b.cgstAmount) + Number(b.sgstAmount) + Number(b.igstAmount))}
                      </td>
                      <td className="text-right font-mono font-bold text-slate-950 whitespace-nowrap">
                        {formatINR(Math.round(Number(b.grandTotal)), false)}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${b.itcEligible
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500'
                            }`}
                        >
                          {b.itcEligible ? 'ITC Eligible' : 'Ineligible'}
                        </span>
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${billStatusBadgeClass(b.status)}`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          {b.status !== 'PAID' && b.status !== 'PARTIALLY_PAID' && (
                            <button
                              onClick={() => openEditBillModal(b)}
                              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xs"
                              title="Edit Purchase Bill"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSelectedBillId(b.id);
                              setBillError('');
                              setBillSuccess('');
                            }}
                            className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xs"
                            title="View / Print Purchase Bill"
                          >
                            <Eye size={13} />
                          </button>
                          {b.status !== 'PAID' && b.status !== 'PARTIALLY_PAID' && (
                            <button
                              onClick={() => handleDeleteDraft(b)}
                              disabled={billBusy !== null}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-xs"
                              title="Delete Purchase Bill"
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
            totalItems={filteredBills.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>

      {/* PAY VENDOR MODAL (POST /vendor-payments via dispatch) */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight">Pay Vendor</h3>
                <p className="text-xs text-slate-500 font-mono">Creates a DRAFT vendor payment</p>
              </div>
              <button
                onClick={() => setShowPayModal(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Vendor</label>
                  <select
                    value={payVendorId}
                    onChange={(e) => setPayVendorId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white font-medium focus:outline-none focus:border-slate-900"
                  >
                    <option value="">— Unassigned —</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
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
              {vpError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center gap-2">
                  <AlertCircle size={13} />{vpError}
                </div>
              )}
              <p className="text-[11px] text-slate-500 font-mono bg-slate-50 border border-slate-200 rounded-xs p-2.5">
                The draft must then be <strong>posted</strong> from the payments table (choose the
                bank/cash account) — posting books the journal entry.
              </p>
              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={vpBusy !== null}
                  onClick={submitVendorPayment}
                  className="px-5 py-2 bg-emerald-700 disabled:opacity-50 text-white hover:bg-emerald-800 rounded-xs font-semibold flex items-center gap-2"
                >
                  {vpBusy === 'create' ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Draft Payment</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VENDOR PAYMENT DETAIL MODAL (GET by id + post/void) */}
      {selectedVp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight font-mono">
                  Vendor Payment • {selectedVp.paymentNumber}
                </h3>
                <p className="text-xs text-slate-500 font-mono">Status: {selectedVp.status}</p>
              </div>
              <button
                onClick={() => setSelectedVpId(null)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xs">
                <div className="text-[11px] text-slate-400 uppercase font-mono">Amount</div>
                <div className="text-2xl font-bold font-mono text-slate-950 mt-1">
                  {formatINR(Number(selectedVp.amount))}
                </div>
              </div>
              <div className="space-y-2 font-mono text-xs">
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500 font-sans">Vendor:</span>
                  <span className="font-semibold text-slate-900">
                    {(selectedVp.vendorId && vendorNameById.get(selectedVp.vendorId)) || 'Unassigned'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500 font-sans">Payment Date:</span>
                  <span className="text-slate-900">{formatDate(selectedVp.paymentDate)}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500 font-sans">Reference:</span>
                  <span className="text-slate-900">{selectedVp.referenceNumber || '—'}</span>
                </div>
                {selectedVp.journalEntryId && (
                  <div className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-slate-500 font-sans">Journal Entry:</span>
                    <span className="text-slate-900 font-mono text-[10px] max-w-[180px] truncate">
                      {selectedVp.journalEntryId}
                    </span>
                  </div>
                )}
              </div>

              {selectedVp.status === VendorPaymentStatus.DRAFT && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="block font-medium text-slate-700">
                    Pay from Bank / Cash Account *
                  </label>
                  <select
                    value={postAccountId}
                    onChange={(e) => setPostAccountId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white font-medium focus:outline-none focus:border-slate-900"
                  >
                    <option value="">— select account —</option>
                    {accountsState.items.map((a) => (
                      <option key={a.id} value={a.id}>
                        {(a as { code?: string }).code ? `${(a as { code?: string }).code} — ` : ''}
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={vpBusy !== null || !postAccountId}
                    onClick={() => handlePostVp(selectedVp)}
                    className="w-full py-2 bg-emerald-700 disabled:opacity-50 text-white hover:bg-emerald-800 text-xs font-semibold rounded-xs flex items-center justify-center gap-2"
                  >
                    {vpBusy === 'post' ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        <span>Posting...</span>
                      </>
                    ) : (
                      <span>Post Payment to Ledger</span>
                    )}
                  </button>
                </div>
              )}

              {selectedVp.status === VendorPaymentStatus.POSTED && (
                <button
                  type="button"
                  disabled={vpBusy !== null}
                  onClick={() => handleVoidVp(selectedVp)}
                  className="w-full py-2 bg-white disabled:opacity-50 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-xs flex items-center justify-center gap-2"
                >
                  {vpBusy === 'void' ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Voiding...</span>
                    </>
                  ) : (
                    <>
                      <Ban size={13} />
                      <span>Void Payment (reverse journal entry)</span>
                    </>
                  )}
                </button>
              )}

              {vpError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center gap-2">
                  <AlertCircle size={13} />{vpError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Record Purchase Bill Modal */}
      {isRecordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight">
                  Inward Vendor Bill & Purchase Voucher
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Record purchase invoice to claim Input Tax Credit (ITC)
                </p>
              </div>
              <button
                onClick={() => setIsRecordModalOpen(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {/* OCR Progress Banner if running */}
            {isOcrScanning && (
              <div className="p-3 bg-slate-100 border-b border-slate-200 text-slate-900 text-xs flex items-center gap-2">
                <div className="w-3.5 h-3.5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin shrink-0" />
                <span>Reading vendor invoice data & HSN classification...</span>
              </div>
            )}

            <form onSubmit={handleCreateBill} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Vendor Bill / Ref No. *
                  </label>
                  <input
                    type="text"
                    required
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono font-bold focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Select Supplier / Vendor *
                  </label>
                  <select
                    value={selectedVendorId}
                    onChange={(e) => setSelectedVendorId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.gstin})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Bill Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Payment Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              {/* Dynamic Catalogue & Tyre Size Selector */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xs space-y-3">
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-8">
                    <label className="block font-medium text-slate-700 mb-1">
                      Catalogue / Brand
                    </label>
                    <select
                      value={selectedCatalogBrand}
                      onChange={(e) => {
                        setSelectedCatalogBrand(e.target.value);
                        setSelectedCatalogProduct(null);
                        setUnitExclusiveRate(null);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white"
                    >
                      <option value="">All Catalogues</option>
                      {catalogBrands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-4">
                    <label className="block font-medium text-slate-700 mb-1">
                      Qty *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={billQuantity}
                      onChange={(e) => handleBillQuantityChange(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900 bg-white"
                    />
                  </div>
                </div>

                <div ref={catalogBoxRef} className="relative">
                  <label className="block font-medium text-slate-700 mb-1">
                    Select Product (Tyre / Battery / Item)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCatalogDropdownOpen((prev) => !prev)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900 flex items-center justify-between gap-2 text-left"
                  >
                    <span className={selectedCatalogProduct ? 'text-slate-900 font-medium truncate' : 'text-slate-400 truncate'}>
                      {selectedCatalogProduct
                        ? `${selectedCatalogProduct.name}${
                            selectedCatalogProduct.manufacturerProductCode || selectedCatalogProduct.materialCode
                              ? ` [${selectedCatalogProduct.manufacturerProductCode || selectedCatalogProduct.materialCode}]`
                              : ''
                          }`
                        : 'Search tyre size (195/65R15), battery code, capacity, or brand...'}
                    </span>
                    <span className="flex items-center gap-1 shrink-0 text-slate-400">
                      {selectedCatalogProduct && (
                        <span
                          role="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleSelectCatalogProduct('');
                            setTyreSizeSearch('');
                          }}
                          title="Clear product"
                          className="p-0.5 hover:text-slate-700"
                        >
                          <X size={13} />
                        </span>
                      )}
                      <ChevronDown size={14} />
                    </span>
                  </button>

                  {catalogDropdownOpen && (
                    <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-300 rounded-xs shadow-xl">
                      <div className="p-2 border-b border-slate-200 flex items-center gap-2 bg-slate-50">
                        <Search size={13} className="text-slate-400 shrink-0" />
                        <input
                          ref={catalogSearchInputRef}
                          type="text"
                          value={tyreSizeSearch}
                          onChange={(e) => setTyreSizeSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setCatalogDropdownOpen(false);
                            } else if (e.key === 'Enter' && catalogSearchResults.length > 0) {
                              e.preventDefault();
                              void handleSelectCatalogProduct(catalogSearchResults[0].id);
                              setCatalogDropdownOpen(false);
                              setTyreSizeSearch('');
                            }
                          }}
                          placeholder="Search size, battery code, capacity, brand..."
                          className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                        {catalogSearching && (
                          <Loader2 size={12} className="animate-spin text-slate-400 shrink-0" />
                        )}
                        {tyreSizeSearch && (
                          <button
                            type="button"
                            onClick={() => setTyreSizeSearch('')}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                        {catalogSearchResults.length === 0 ? (
                          <div className="px-3 py-4 text-center text-slate-500 text-xs">
                            {catalogSearching ? 'Searching catalogue...' : 'No matching products found.'}
                          </div>
                        ) : (
                          catalogSearchResults.map((p) => {
                            const code = p.manufacturerProductCode || p.materialCode || p.sku;
                            const isSelected = p.id === selectedCatalogProduct?.id;
                            const isBattery = p.productCategory === 'Batteries' || Boolean(p.batteryCapacity);
                            const listPrice = Number(p.dealerPrice ?? p.retailerPrice ?? p.rcp ?? p.salePrice ?? 0);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  void handleSelectCatalogProduct(p.id);
                                  setCatalogDropdownOpen(false);
                                  setTyreSizeSearch('');
                                }}
                                className={`w-full px-3 py-2 text-left hover:bg-slate-100 flex items-center justify-between gap-2 ${
                                  isSelected ? 'bg-slate-100 font-semibold' : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs text-slate-900 truncate">{p.name}</div>
                                  <div className="text-[10px] font-mono text-slate-500 truncate">
                                    {(isBattery
                                      ? [
                                          p.brandName || p.brand?.name,
                                          p.productSeries,
                                          p.batteryCapacity,
                                          p.warrantySummary ? `Warr: ${p.warrantySummary}` : '',
                                          code ? `Code: ${code}` : '',
                                        ]
                                      : [
                                          p.brandName || p.brand?.name,
                                          p.pattern,
                                          p.fitmentPosition,
                                          p.liSi,
                                          code ? `Code: ${code}` : '',
                                        ]
                                    )
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                </div>
                                {listPrice > 0 && (
                                  <span className="text-xs font-mono font-semibold text-slate-900 shrink-0">
                                    {formatINR(listPrice, false)}
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedCatalogProduct && (
                  <div className="text-[11px] font-mono text-slate-600 space-y-1.5 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        HSN: <strong>{selectedProductHsn || (selectedCatalogProduct.productCategory === 'Batteries' ? '85071000' : '40111010')}</strong>
                        {selectedCatalogProduct.productSeries ? ` · Series: ${selectedCatalogProduct.productSeries}` : ''}
                        {selectedCatalogProduct.batteryCapacity ? ` · Capacity: ${selectedCatalogProduct.batteryCapacity}` : ''}
                        {selectedCatalogProduct.warrantySummary ? ` · Warranty: ${selectedCatalogProduct.warrantySummary}` : ''}
                        {selectedCatalogProduct.tyreSize ? ` · Size: ${selectedCatalogProduct.tyreSize}` : ''}
                        {selectedCatalogProduct.fitmentPosition ? ` · Pos: ${selectedCatalogProduct.fitmentPosition}` : ''}
                        {selectedCatalogProduct.pattern ? ` · Pattern: ${selectedCatalogProduct.pattern}` : ''}
                      </span>
                      {unitExclusiveRate !== null && (
                        <span>
                          Base Rate: <strong>{formatINR(unitExclusiveRate)}</strong>/unit
                        </span>
                      )}
                    </div>

                    {(selectedCatalogProduct.basicPrice != null ||
                      selectedCatalogProduct.tubePrice != null ||
                      selectedCatalogProduct.eprCharges != null ||
                      selectedCatalogProduct.nlp != null ||
                      selectedCatalogProduct.dealerPrice != null ||
                      selectedCatalogProduct.retailerPrice != null ||
                      selectedCatalogProduct.rcp != null ||
                      selectedCatalogProduct.mrp != null) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-500">Use Price:</span>
                        {(
                          [
                            selectedCatalogProduct.nlp != null ? { label: `NLP ₹${selectedCatalogProduct.nlp}`, raw: Number(selectedCatalogProduct.nlp), incl: false } : null,
                            selectedCatalogProduct.dealerPrice != null ? { label: `DP ₹${selectedCatalogProduct.dealerPrice}`, raw: Number(selectedCatalogProduct.dealerPrice), incl: Boolean(selectedCatalogProduct.priceIncludesGst) } : null,
                            selectedCatalogProduct.retailerPrice != null ? { label: `Retailer ₹${selectedCatalogProduct.retailerPrice}`, raw: Number(selectedCatalogProduct.retailerPrice), incl: Boolean(selectedCatalogProduct.priceIncludesGst) } : null,
                            selectedCatalogProduct.rcp != null ? { label: `RCP ₹${selectedCatalogProduct.rcp}`, raw: Number(selectedCatalogProduct.rcp), incl: Boolean(selectedCatalogProduct.priceIncludesGst) } : null,
                            selectedCatalogProduct.mrp != null ? { label: `MRP ₹${selectedCatalogProduct.mrp}`, raw: Number(selectedCatalogProduct.mrp), incl: Boolean(selectedCatalogProduct.priceIncludesGst) } : null,
                          ].filter(Boolean) as Array<{ label: string; raw: number; incl: boolean }>
                        ).map((tier) => (
                          <button
                            key={tier.label}
                            type="button"
                            onClick={() => {
                              const g = Number(gstRate) || 0;
                              const excl = tier.incl && g > 0 ? Math.round((tier.raw / (1 + g / 100)) * 100) / 100 : tier.raw;
                              const qty = Math.max(1, parseFloat(billQuantity) || 1);
                              setUnitExclusiveRate(excl);
                              setTaxableAmount(String(Math.round(qty * excl * 100) / 100));
                            }}
                            className="px-2 py-0.5 border border-slate-300 bg-white hover:bg-slate-900 hover:text-white rounded-xs text-[10px] transition-colors"
                          >
                            {tier.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {(selectedCatalogProduct.fitmentGuide || selectedCatalogProduct.offerNotes) && (
                      <div className="text-[10px] text-slate-500">
                        {selectedCatalogProduct.fitmentGuide
                          ? `Fitment: ${selectedCatalogProduct.fitmentGuide}`
                          : selectedCatalogProduct.offerNotes}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Material Cost (INR ₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={taxableAmount}
                    onChange={(e) => setTaxableAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Discount (INR ₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={billDiscountAmt}
                    onChange={(e) => setBillDiscountAmt(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Applicable GST Rate *
                  </label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900 bg-white"
                  >
                    <option value="0">0% (Nil Rated)</option>
                    <option value="5">5% (CGST 2.5% + SGST 2.5%)</option>
                    <option value="12">12% (CGST 6% + SGST 6%)</option>
                    <option value="18">18% (CGST 9% + SGST 9%)</option>
                    <option value="28">28% (CGST 14% + SGST 14%)</option>
                  </select>
                </div>
              </div>

              {(() => {
                const gross = parseFloat(taxableAmount) || 0;
                const discAmt = Math.max(0, Math.min(gross, Math.round((parseFloat(billDiscountAmt) || 0) * 100) / 100));
                const netTaxable = Math.max(0, Math.round((gross - discAmt) * 100) / 100);
                const gstAmt = Math.round(netTaxable * ((parseFloat(gstRate) || 0) / 100) * 100) / 100;
                const total = Math.round((netTaxable + gstAmt) * 100) / 100;
                if (gross <= 0) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xs text-[11px] font-mono text-slate-700">
                    {discAmt > 0 && (
                      <span>Discount: <strong className="text-red-700">-{formatINR(discAmt)}</strong></span>
                    )}
                    <span>Net Taxable: <strong>{formatINR(netTaxable)}</strong></span>
                    <span>GST ({gstRate}%): <strong>{formatINR(gstAmt)}</strong></span>
                    <span>Bill Total: <strong className="text-slate-950">{formatINR(total)}</strong></span>
                  </div>
                );
              })()}

              <div className="flex items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xs">
                <input
                  type="checkbox"
                  id="itc-check"
                  checked={itcEligible}
                  onChange={(e) => setItcEligible(e.target.checked)}
                  className="rounded-xs text-slate-900 focus:ring-0"
                />
                <label htmlFor="itc-check" className="font-mono text-slate-800 cursor-pointer">
                  Eligible for GSTR-3B Input Tax Credit (ITC) claim
                </label>
              </div>

              {billError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center gap-2">
                  <AlertCircle size={13} />{billError}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsRecordModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={billBusy !== null}
                  className="px-5 py-2 bg-slate-950 disabled:opacity-50 text-white hover:bg-slate-800 rounded-xs font-semibold flex items-center gap-2"
                >
                  {billBusy === 'create' || billBusy === 'update' ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>{editingBillId ? 'Saving Changes...' : 'Saving Draft...'}</span>
                    </>
                  ) : (
                    <span>{editingBillId ? 'Update Purchase Bill' : 'Inward Bill to Ledger'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bill View Drawer — Professional Document View */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-neutral-950/40 backdrop-blur-2xs"
            onClick={() => setSelectedBillId(null)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 xs:pl-6 sm:pl-10">
            <div className="w-screen max-w-4xl bg-neutral-100 shadow-2xl border-l border-neutral-200 flex flex-col">
              {/* Top Drawer Header */}
              <div className="px-5 py-3 border-b border-neutral-200 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold uppercase bg-neutral-900 text-white px-2 py-0.5 rounded-xs">
                    PURCHASE BILL
                  </span>
                  <span className="font-mono font-bold text-neutral-900">
                    {formatBillNo(selectedBill.billNumber)}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${billStatusBadgeClass(selectedBill.status)}`}
                  >
                    {selectedBill.status}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      printInvoiceDocument(
                        '.printable-purchase-root',
                        formatBillNo(selectedBill.billNumber),
                      )
                    }
                    className="p-1.5 text-neutral-700 hover:text-neutral-900 border border-neutral-300 hover:bg-neutral-50 rounded-xs flex items-center gap-1 text-xs font-mono"
                  >
                    <Printer size={13} />
                    <span>Print</span>
                  </button>
                  <button
                    onClick={() => setSelectedBillId(null)}
                    className="p-1.5 rounded-xs text-neutral-400 hover:text-neutral-700"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Printable Purchase Voucher Body */}
              <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-4">
                <div className="printable-invoice-root printable-purchase-root">
                  <div className="invoice-document bg-white text-neutral-900 text-[10px] leading-snug p-5 sm:p-6 font-sans border border-neutral-300 shadow-xs w-full max-w-4xl mx-auto print:max-w-none print:w-full print:p-0 print:border-none print:shadow-none">
                    {/* Header Banner */}
                    <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5 mb-2">
                      <div className="flex items-center gap-3">
                        {currentOrg?.showLogoOnDocuments !== false && currentOrg?.logoUrl && (
                          <img
                            src={currentOrg.logoUrl}
                            alt={currentOrg.name || 'Company Logo'}
                            style={{ maxHeight: `${currentOrg.logoSize ?? 40}px` }}
                            className="w-auto object-contain shrink-0"
                          />
                        )}
                        <div>
                          <div className="text-[10px] font-semibold text-neutral-600 uppercase">
                            Inward Purchase Voucher
                          </div>
                          <div className="text-sm font-bold uppercase tracking-wider text-neutral-950">
                            PURCHASE BILL &amp; ITC RECORD
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-xs font-bold text-neutral-950">
                          {formatBillNo(selectedBill.billNumber)}
                        </div>
                        <div className="text-[10px] text-neutral-600">
                          Status: {selectedBill.status}
                        </div>
                      </div>
                    </div>

                    {/* Metadata Grid */}
                    <div className="border border-neutral-800 grid grid-cols-2 divide-x divide-neutral-800 text-[10px]">
                      <div className="px-2.5 py-1.5 space-y-0.5">
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-5 text-neutral-700">Bill Number</span>
                          <span className="col-span-7 font-mono font-bold">{formatBillNo(selectedBill.billNumber)}</span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-5 text-neutral-700">Vendor Ref No.</span>
                          <span className="col-span-7 font-mono">{selectedBill.vendorInvoiceNumber || '—'}</span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-5 text-neutral-700">ITC Eligibility</span>
                          <span className="col-span-7 font-semibold text-emerald-700">
                            {selectedBill.itcEligible ? 'Eligible (Sec 16(2))' : 'Ineligible'}
                          </span>
                        </div>
                      </div>
                      <div className="px-2.5 py-1.5 space-y-0.5">
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-5 text-neutral-700">Bill Date</span>
                          <span className="col-span-7 font-mono">{formatDate(selectedBill.billDate)}</span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-5 text-neutral-700">Payment Due Date</span>
                          <span className="col-span-7 font-mono">
                            {selectedBill.dueDate ? formatDate(selectedBill.dueDate) : '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-5 text-neutral-700">Supply Type</span>
                          <span className="col-span-7">
                            {selectedBill.isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Supplier & Buyer Schedule */}
                    <div className="border-x border-b border-neutral-800 grid grid-cols-2 divide-x divide-neutral-800 text-[10px]">
                      <div className="px-2.5 py-1.5 space-y-1">
                        <div className="font-bold text-neutral-950 mb-0.5">
                          Details of Supplier (Vendor)
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-4 text-neutral-700">Name</span>
                          <span className="col-span-8 font-semibold uppercase break-words">
                            {vendorLabel(selectedBill)}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-4 text-neutral-700">Address</span>
                          <span className="col-span-8 break-words">
                            {[
                              selectedBill.vendor?.address,
                              selectedBill.vendor?.city,
                              selectedBill.vendor?.state,
                            ]
                              .filter(Boolean)
                              .join(', ') || '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-4 text-neutral-700">GSTIN</span>
                          <span className="col-span-8 font-mono">
                            {vendorGstinLabel(selectedBill) || 'UNREGISTERED'}
                          </span>
                        </div>
                      </div>

                      <div className="px-2.5 py-1.5 space-y-1">
                        <div className="font-bold text-neutral-950 mb-0.5">
                          Details of Buyer (Billed To)
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-4 text-neutral-700">Name</span>
                          <span className="col-span-8 font-semibold uppercase break-words">
                            {currentOrg?.name || '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-4 text-neutral-700">Address</span>
                          <span className="col-span-8 break-words">
                            {[
                              currentOrg?.address,
                              currentOrg?.city,
                              currentOrg?.state,
                              currentOrg?.pincode,
                            ]
                              .filter(Boolean)
                              .join(', ') || '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1">
                          <span className="col-span-4 text-neutral-700">GSTIN</span>
                          <span className="col-span-8 font-mono">
                            {currentOrg?.gstin || '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Line Items Table */}
                    <div className="border-x border-b border-neutral-800 overflow-x-auto">
                      <table className="w-full border-collapse text-[9.5px]">
                        <thead>
                          <tr className="bg-neutral-100 border-b border-neutral-800 font-bold text-neutral-900">
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-center w-8">#</th>
                            <th className="border-r border-neutral-800 px-2 py-1 text-left min-w-[160px]">Item &amp; Description</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-center whitespace-nowrap">HSN</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-right whitespace-nowrap">Qty</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-right whitespace-nowrap">Rate</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-right whitespace-nowrap">Disc.</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-right whitespace-nowrap">Taxable</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-right whitespace-nowrap">GST %</th>
                            <th className="border-r border-neutral-800 px-1.5 py-1 text-right whitespace-nowrap">GST Amt</th>
                            <th className="px-1.5 py-1 text-right whitespace-nowrap">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-300">
                          {(selectedBill.items || []).length === 0 ? (
                            <tr>
                              <td colSpan={10} className="px-3 py-4 text-center text-neutral-500 font-mono">
                                No line items recorded.
                              </td>
                            </tr>
                          ) : (
                            (selectedBill.items || []).map((it, idx) => (
                              <tr key={it.id || idx}>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-center font-mono">{idx + 1}</td>
                                <td className="border-r border-neutral-800 px-2 py-1 font-medium text-neutral-950">{it.description}</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-center font-mono whitespace-nowrap">{it.hsn || '—'}</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono whitespace-nowrap">{Number(it.quantity).toFixed(2)}</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono whitespace-nowrap">{formatINR(Number(it.unitPrice), false)}</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono whitespace-nowrap">{formatINR(Number(it.discount || 0), false)}</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono whitespace-nowrap">{formatINR(Number(it.taxableAmount), false)}</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono whitespace-nowrap">{Number(it.taxRate).toFixed(0)}%</td>
                                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono whitespace-nowrap">{formatINR(Number(it.taxAmount), false)}</td>
                                <td className="px-1.5 py-1 text-right font-mono font-bold text-neutral-950 whitespace-nowrap">{formatINR(Number(it.lineTotal), false)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Totals & Ledger Summary */}
                    <div className="border-x border-b border-neutral-800 grid grid-cols-12 divide-x divide-neutral-800">
                      <div className="col-span-7 p-2.5 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase text-neutral-700">
                          Accounting Ledger Posting Preview
                        </div>
                        <div className="bg-neutral-900 text-neutral-100 p-2.5 rounded-xs font-mono text-[10px] space-y-1">
                          <div className="flex justify-between">
                            <span>Dr. Purchase Account</span>
                            <span>{formatINR(Number(selectedBill.taxableAmount))}</span>
                          </div>
                          <div className="flex justify-between text-emerald-400">
                            <span>Dr. Input Tax Credit (ITC)</span>
                            <span>{formatINR(Number(selectedBill.itcClaimedAmount))}</span>
                          </div>
                          <div className="flex justify-between text-neutral-300 border-t border-neutral-700 pt-1">
                            <span>Cr. {vendorLabel(selectedBill)}</span>
                            <span>{formatINR(Math.round(Number(selectedBill.grandTotal)))}</span>
                          </div>
                        </div>
                        {selectedBill.notes && (
                          <div className="text-[10px] text-neutral-600 pt-1">
                            <strong>Notes:</strong> {selectedBill.notes}
                          </div>
                        )}
                      </div>

                      <div className="col-span-5 p-2.5 space-y-1 font-mono text-[10px]">
                        <div className="flex justify-between">
                          <span className="font-sans text-neutral-600">Gross Subtotal</span>
                          <span>{formatINR(Number(selectedBill.grossSubtotal))}</span>
                        </div>
                        {Number(selectedBill.discountTotal) > 0 && (
                          <div className="flex justify-between text-red-700">
                            <span className="font-sans">Discount</span>
                            <span>-{formatINR(Number(selectedBill.discountTotal))}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-neutral-200 pt-1 font-semibold">
                          <span className="font-sans">Taxable Amount</span>
                          <span>{formatINR(Number(selectedBill.taxableAmount))}</span>
                        </div>
                        {selectedBill.isInterState ? (
                          <div className="flex justify-between">
                            <span className="font-sans text-neutral-600">IGST</span>
                            <span>{formatINR(Number(selectedBill.igstAmount))}</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-between">
                              <span className="font-sans text-neutral-600">CGST</span>
                              <span>{formatINR(Number(selectedBill.cgstAmount))}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="font-sans text-neutral-600">SGST</span>
                              <span>{formatINR(Number(selectedBill.sgstAmount))}</span>
                            </div>
                          </>
                        )}
                        {(() => {
                          const rawTotal =
                            Number(selectedBill.taxableAmount) + Number(selectedBill.taxTotal);
                          const roundedTotal = Math.round(Number(selectedBill.grandTotal));
                          const roundOff =
                            Math.round((roundedTotal - rawTotal) * 100) / 100;
                          if (Math.abs(roundOff) === 0) return null;
                          return (
                            <div className="flex justify-between text-neutral-500">
                              <span className="font-sans">Round Off</span>
                              <span>
                                {roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}
                              </span>
                            </div>
                          );
                        })()}
                        <div className="flex justify-between border-t border-neutral-800 pt-1.5 text-xs font-bold text-neutral-950">
                          <span className="font-sans">Grand Total</span>
                          <span>{formatINR(Math.round(Number(selectedBill.grandTotal)), false)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-neutral-200 bg-white space-y-2">
                {billError && (
                  <div className="bg-red-50 border border-red-200 text-red-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><AlertCircle size={13} />{billError}</span>
                    <button onClick={() => setBillError('')} className="p-0.5 hover:text-red-950" title="Dismiss">
                      <X size={13} />
                    </button>
                  </div>
                )}
                {billSuccess && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xs px-3 py-2 text-xs flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><CheckCircle2 size={13} />{billSuccess}</span>
                    <button onClick={() => setBillSuccess('')} className="p-0.5 hover:text-emerald-950" title="Dismiss">
                      <X size={13} />
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {selectedBill.status === 'DRAFT' && (
                      <>
                        <button
                          onClick={() => handleFinalizeBill(selectedBill)}
                          disabled={billBusy !== null}
                          className="px-3 py-1.5 bg-emerald-700 disabled:opacity-50 text-white hover:bg-emerald-800 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                          title="Finalize the bill: generates the bill number and posts the double-entry journal"
                        >
                          {billBusy === 'Finalize' ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                          <span>Finalize Bill</span>
                        </button>
                        <button
                          onClick={() => handleEditNotes(selectedBill)}
                          disabled={billBusy !== null}
                          className="px-3 py-1.5 bg-white disabled:opacity-50 border border-slate-300 text-slate-800 hover:bg-slate-100 text-xs font-medium rounded-xs font-mono flex items-center gap-1.5"
                          title="PATCH /bills/:id — draft notes"
                        >
                          {billBusy === 'Update' ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
                          <span>Edit Notes</span>
                        </button>
                      </>
                    )}
                    {selectedBill.status !== 'PAID' && selectedBill.status !== 'PARTIALLY_PAID' && (
                      <button
                        onClick={() => {
                          setSelectedBillId(null);
                          openEditBillModal(selectedBill);
                        }}
                        disabled={billBusy !== null}
                        className="px-3 py-1.5 bg-white disabled:opacity-50 border border-slate-300 text-slate-800 hover:bg-slate-100 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                        title="Edit purchase bill details"
                      >
                        <Pencil size={13} />
                        <span>Edit Bill</span>
                      </button>
                    )}
                    {selectedBill.status === 'FINALIZED' && (
                      <button
                        onClick={() => handleCancelBill(selectedBill)}
                        disabled={billBusy !== null}
                        className="px-3 py-1.5 bg-white disabled:opacity-50 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                        title="Cancels the bill and reverses its posted journal entry"
                      >
                        {billBusy === 'Cancel' ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
                        <span>Cancel Bill</span>
                      </button>
                    )}
                    {selectedBill.status !== 'PAID' && selectedBill.status !== 'PARTIALLY_PAID' && (
                      <button
                        onClick={() => handleDeleteDraft(selectedBill)}
                        disabled={billBusy !== null}
                        className="px-3 py-1.5 bg-white disabled:opacity-50 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-xs font-mono flex items-center gap-1.5"
                        title="Delete purchase bill"
                      >
                        {billBusy === 'Delete' ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        <span>Delete</span>
                      </button>
                    )}
                    {selectedBill.status === 'CANCELLED' && (
                      <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5">
                        <Ban size={13} /> Cancelled — journal entry reversed
                      </span>
                    )}
                    {(selectedBill.status === 'PAID' || selectedBill.status === 'PARTIALLY_PAID') && (
                      <span className="text-[11px] font-mono text-emerald-700 flex items-center gap-1.5">
                        <CheckCircle2 size={13} /> Settled — no actions available
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setSelectedBillId(null)}
                    className="px-4 py-1.5 bg-slate-900 text-white rounded-xs text-xs font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
