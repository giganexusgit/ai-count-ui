import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  ArrowLeft,
  ExternalLink,
  Printer,
  Package,
  AlertCircle,
  Loader2,
  History,
} from 'lucide-react';
import { productsApi } from '../../api/productsApi';
import { invoicesApi } from '../../api/invoicesApi';
import { purchasesApi } from '../../api/purchasesApi';
import type {
  ProductHistoryResponse,
  ProductHistoryTransaction,
} from '../../api/productsTypes';
import type { PurchaseBill } from '../../api/purchasesTypes';
import { useAccounting } from '../../context/AccountingContext';
import { toUiInvoice } from '../../features/invoices/invoiceMappers';
import { InvoiceRenderer } from '../invoices/templates/InvoiceRenderer';
import { INVOICE_TEMPLATES, recalculateInvoice } from '../invoices/mockInvoiceData';
import type { InvoiceFormData, InvoiceTemplateId } from '../invoices/types';
import { printInvoiceDocument } from '../../utils/printInvoice';
import { toApiError } from '../../lib/apiError';
import { formatINR } from '../../utils/formatters';
import { TablePagination, paginateItems } from '../common/TablePagination';

type TypeFilter = 'ALL' | 'SALE' | 'PURCHASE' | 'STOCK';

const TYPE_BADGE_CLASS: Record<string, string> = {
  SALE_INVOICE: 'bg-blue-50 text-blue-800 border-blue-200',
  PURCHASE_BILL: 'bg-purple-50 text-purple-800 border-purple-200',
  SALE_RETURN: 'bg-amber-50 text-amber-800 border-amber-200',
  PURCHASE_RETURN: 'bg-orange-50 text-orange-800 border-orange-200',
  OPENING: 'bg-slate-100 text-slate-700 border-slate-200',
  STOCK_IN: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  STOCK_OUT: 'bg-rose-50 text-rose-800 border-rose-200',
  ADJUSTMENT: 'bg-slate-100 text-slate-800 border-slate-300',
};

const STATUS_BADGE_CLASS: Record<string, string> = {
  PAID: 'bg-emerald-100 text-emerald-900',
  FINALIZED: 'bg-blue-100 text-blue-900',
  PARTIALLY_PAID: 'bg-amber-100 text-amber-900',
  DRAFT: 'bg-slate-100 text-slate-700',
  CANCELLED: 'bg-red-100 text-red-800',
  RECORDED: 'bg-slate-100 text-slate-700',
};

export const ProductHistoryPanel: React.FC = () => {
  const { currentOrg } = useAccounting();

  const [codeInput, setCodeInput] = useState('');
  const [searchedCode, setSearchedCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [historyData, setHistoryData] = useState<ProductHistoryResponse | null>(null);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Original document drawer state (keeps searchedCode & historyData intact)
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [selectedInvoiceForm, setSelectedInvoiceForm] = useState<InvoiceFormData | null>(null);
  const [selectedInvoiceNumber, setSelectedInvoiceNumber] = useState('');
  const [drawerTemplateId, setDrawerTemplateId] = useState<InvoiceTemplateId>('classic');
  const [selectedBill, setSelectedBill] = useState<PurchaseBill | null>(null);

  const runSearch = async (rawCode?: string) => {
    const code = (rawCode ?? codeInput).trim();
    if (!code) {
      setError('Please enter a product code to search.');
      setHistoryData(null);
      setSearchedCode('');
      return;
    }

    setLoading(true);
    setError('');
    setSearchedCode(code);
    setPage(1);
    setTypeFilter('ALL');
    setSelectedInvoiceForm(null);
    setSelectedBill(null);

    try {
      const result = await productsApi.getHistoryByCode(code);
      setHistoryData(result);
    } catch (err) {
      setHistoryData(null);
      setError(toApiError(err).message || `No product found with product code "${code}".`);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setCodeInput('');
    setSearchedCode('');
    setHistoryData(null);
    setError('');
    setPage(1);
    setTypeFilter('ALL');
    setSelectedInvoiceForm(null);
    setSelectedBill(null);
    setDrawerError('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void runSearch();
    }
  };

  const openTransactionDetail = async (tx: ProductHistoryTransaction) => {
    if (!tx.referenceId) return;
    setDrawerLoading(true);
    setDrawerError('');
    setSelectedInvoiceForm(null);
    setSelectedBill(null);

    try {
      if (tx.referenceType === 'INVOICE') {
        const apiInv = await invoicesApi.get(tx.referenceId);
        const uiInv = toUiInvoice(apiInv, {
          gstin: currentOrg?.gstin,
          stateCode: currentOrg?.stateCode,
          state: currentOrg?.state,
        });
        const isInterstate = Boolean(uiInv.isInterState);
        const formData: InvoiceFormData = {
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
          },
          customer: {
            id: apiInv.customerId,
            name: apiInv.customer?.name || uiInv.customerName,
            tradeName: '',
            gstin: apiInv.customer?.gstin || uiInv.customerGstin || 'UNREGISTERED',
            pan: '',
            billingAddress: apiInv.customer?.address || '',
            shippingAddress: apiInv.customer?.address || '',
            city: '',
            state: apiInv.customer?.state || currentOrg?.state || '',
            pincode: '',
            email: apiInv.customer?.email || '',
            phone: apiInv.customer?.phone || '',
            placeOfSupply: currentOrg?.state || '',
          },
          metadata: {
            invoiceNumber: uiInv.invoiceNumber,
            invoiceDate: uiInv.date,
            dueDate: uiInv.dueDate,
            poNumber: '',
            paymentTerms: 'Net 30 Days',
            reverseCharge: false,
            isInterstate,
          },
          items: uiInv.items.map((item) => ({
            id: item.id,
            productId: item.productId,
            description: item.description,
            hsn: item.hsn,
            quantity: item.quantity,
            unit: item.unit,
            rate: item.rate,
            discountPct: item.discountPct,
            gstRate: item.gstRate,
            amount: item.amount,
            cgst: item.cgst,
            sgst: item.sgst,
            igst: item.igst,
            total: item.amount + item.cgst + item.sgst + item.igst,
          })),
          additionalDiscount: uiInv.additionalDiscount || 0,
          additionalDiscountType: 'AMOUNT',
          shippingCharges: 0,
          notes: uiInv.notes || '',
          termsAndConditions: uiInv.termsAndConditions || '',
          authorizedSignatory: 'Authorised Signatory',
          signatoryTitle: 'Authorised Signatory',
        };
        setSelectedInvoiceNumber(apiInv.invoiceNumber);
        setSelectedInvoiceForm(formData);
      } else if (tx.referenceType === 'PURCHASE_BILL') {
        const bill = await purchasesApi.get(tx.referenceId);
        setSelectedBill(bill);
      }
    } catch (err) {
      setDrawerError(toApiError(err).message || 'Failed to load original transaction details.');
    } finally {
      setDrawerLoading(false);
    }
  };

  const closeDrawer = () => {
    setSelectedInvoiceForm(null);
    setSelectedBill(null);
    setDrawerError('');
  };

  const filteredTransactions = useMemo(() => {
    if (!historyData) return [];
    return historyData.transactions.filter((tx) => {
      if (typeFilter === 'ALL') return true;
      if (typeFilter === 'SALE') return tx.transactionType === 'SALE_INVOICE' || tx.transactionType === 'SALE_RETURN';
      if (typeFilter === 'PURCHASE') return tx.transactionType === 'PURCHASE_BILL' || tx.transactionType === 'PURCHASE_RETURN';
      return !['SALE_INVOICE', 'SALE_RETURN', 'PURCHASE_BILL', 'PURCHASE_RETURN'].includes(tx.transactionType);
    });
  }, [historyData, typeFilter]);

  const paginatedTransactions = useMemo(
    () => paginateItems(filteredTransactions, page, pageSize),
    [filteredTransactions, page, pageSize],
  );

  const invoiceWithTemplate = useMemo(() => {
    if (!selectedInvoiceForm) return null;
    const data = { ...selectedInvoiceForm, templateId: drawerTemplateId };
    return {
      data,
      calculations: recalculateInvoice(data),
    };
  }, [selectedInvoiceForm, drawerTemplateId]);

  const prod = historyData?.product;

  return (
    <div className="bg-white border border-slate-200 rounded-xs p-4 space-y-4">
      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 max-w-xl">
          <label
            htmlFor="product-history-code-search"
            className="block text-xs font-semibold text-slate-800 mb-1.5"
          >
            Search Product History by Product Code
          </label>
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => void runSearch()}
              aria-label="Search product history"
              className="absolute left-2.5 text-slate-400 hover:text-slate-900 transition-colors"
            >
              <Search size={15} />
            </button>
            <input
              id="product-history-code-search"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter product code (e.g. AAM-BA-A48ATZ14R)"
              className="w-full pl-9 pr-9 py-2 text-xs font-mono border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
            />
            {(codeInput || searchedCode) && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear product history search"
                title="Clear search"
                className="absolute right-2.5 text-slate-400 hover:text-slate-900 transition-colors"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void runSearch()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xs hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <History size={14} />}
            <span>{loading ? 'Searching…' : 'View History'}</span>
          </button>
          {(historyData || error) && (
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-2 text-xs font-mono text-slate-600 border border-slate-300 rounded-xs hover:bg-slate-50 transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center gap-2 text-xs font-mono text-slate-600 py-4 border-t border-slate-100">
          <Loader2 size={15} className="animate-spin text-slate-900" />
          <span>Fetching product details and complete transaction history for "{searchedCode}"…</span>
        </div>
      )}

      {/* Not Found / Error State */}
      {!loading && error && (
        <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-xs">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="font-semibold underline hover:no-underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search Results */}
      {!loading && historyData && prod && (
        <div className="space-y-4 pt-2 border-t border-slate-200">
          {/* Product Details Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xs p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-white border border-slate-200 rounded-xs text-slate-700 mt-0.5">
                  <Package size={16} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-950">{prod.name}</h2>
                    {prod.isDeleted && (
                      <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-red-100 text-red-800 rounded-xs">
                        Deleted
                      </span>
                    )}
                    {!prod.isDeleted && !prod.isEnabled && (
                      <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-amber-100 text-amber-800 rounded-xs">
                        Inactive
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-600 mt-0.5">
                    Product Code: <span className="font-semibold text-slate-900">{prod.sku || '—'}</span>
                    {prod.manufacturerProductCode && (
                      <span className="ml-3">Mfr Code: {prod.manufacturerProductCode}</span>
                    )}
                    {prod.materialCode && (
                      <span className="ml-3">Material: {prod.materialCode}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-left sm:text-right font-mono">
                <div className="text-[11px] text-slate-500">Current Stock</div>
                <div
                  className={`text-sm font-bold ${
                    prod.currentStock <= prod.lowStockThreshold ? 'text-amber-700' : 'text-slate-950'
                  }`}
                >
                  {prod.currentStock} {prod.unit}
                </div>
              </div>
            </div>

            {/* Attribute Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-200 text-xs">
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">Brand</div>
                <div className="font-medium text-slate-900">{prod.brandName || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">Category</div>
                <div className="font-medium text-slate-900">{prod.categoryName || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">HSN Code</div>
                <div className="font-mono text-slate-900">{prod.hsn || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">Unit</div>
                <div className="font-mono text-slate-900">{prod.unit || 'Pieces'}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">Sale Price</div>
                <div className="font-mono text-slate-900">{formatINR(prod.salePrice ?? 0, false)}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">Purchase Price</div>
                <div className="font-mono text-slate-900">
                  {prod.purchasePrice != null ? formatINR(prod.purchasePrice, false) : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">GST Rate</div>
                <div className="font-mono text-slate-900">{prod.gstRate ?? 0}%</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-500">Opening Stock</div>
                <div className="font-mono text-slate-900">{prod.openingStock}</div>
              </div>
              {prod.tyreSize && (
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Tyre Size</div>
                  <div className="font-mono text-slate-900">{prod.tyreSize}</div>
                </div>
              )}
              {prod.pattern && (
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Pattern</div>
                  <div className="text-slate-900">{prod.pattern}</div>
                </div>
              )}
              {prod.batteryCapacity && (
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Capacity</div>
                  <div className="font-mono text-slate-900">{prod.batteryCapacity}</div>
                </div>
              )}
              {prod.warrantySummary && (
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Warranty</div>
                  <div className="text-slate-900">{prod.warrantySummary}</div>
                </div>
              )}
              {prod.mrp != null && (
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">MRP</div>
                  <div className="font-mono text-slate-900">{formatINR(prod.mrp, false)}</div>
                </div>
              )}
              {prod.dealerPrice != null && (
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Dealer Price</div>
                  <div className="font-mono text-slate-900">{formatINR(prod.dealerPrice, false)}</div>
                </div>
              )}
            </div>
          </div>

          {/* Summary Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="border border-slate-200 rounded-xs p-3">
              <div className="text-[10px] font-mono uppercase text-slate-500">Total Transactions</div>
              <div className="text-base font-bold font-mono text-slate-950 mt-0.5">
                {historyData.summary.totalTransactions}
              </div>
            </div>
            <div className="border border-slate-200 rounded-xs p-3">
              <div className="text-[10px] font-mono uppercase text-slate-500">Total Purchased</div>
              <div className="text-base font-bold font-mono text-slate-950 mt-0.5">
                {historyData.summary.totalPurchasedQty} {prod.unit}
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                {formatINR(historyData.summary.totalPurchaseAmount, false)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-xs p-3">
              <div className="text-[10px] font-mono uppercase text-slate-500">Total Sold</div>
              <div className="text-base font-bold font-mono text-slate-950 mt-0.5">
                {historyData.summary.totalSoldQty} {prod.unit}
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                {formatINR(historyData.summary.totalSalesAmount, false)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-xs p-3">
              <div className="text-[10px] font-mono uppercase text-slate-500">Current Stock</div>
              <div className="text-base font-bold font-mono text-slate-950 mt-0.5">
                {prod.currentStock} {prod.unit}
              </div>
            </div>
          </div>

          {/* Transaction History Header & Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
              Complete Transaction History ({filteredTransactions.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'SALE', label: 'Sales' },
                  { id: 'PURCHASE', label: 'Purchases' },
                  { id: 'STOCK', label: 'Stock & Returns' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(f.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-xs transition-colors ${
                    typeFilter === f.id
                      ? 'bg-slate-900 text-white font-semibold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {drawerError && (
            <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2.5 rounded-xs">
              <span>{drawerError}</span>
              <button
                type="button"
                onClick={() => setDrawerError('')}
                className="font-semibold underline hover:no-underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Empty Transaction State */}
          {filteredTransactions.length === 0 ? (
            <div className="border border-dashed border-slate-300 rounded-xs p-8 text-center">
              <p className="text-xs font-semibold text-slate-700">No transaction history found</p>
              <p className="text-[11px] text-slate-500 mt-1">
                This product exists in your catalog, but no matching purchase, sales, return, or stock records were found.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                      <th className="py-2.5 px-3">Invoice / Txn No</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Customer / Supplier</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Purchase Price</th>
                      <th className="py-2.5 px-3 text-right">Selling Price</th>
                      <th className="py-2.5 px-3 text-right">Discount</th>
                      <th className="py-2.5 px-3 text-right">Tax / GST</th>
                      <th className="py-2.5 px-3 text-right">Total Amount</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {paginatedTransactions.map((tx) => {
                      const canOpenDocument =
                        Boolean(tx.referenceId) &&
                        (tx.referenceType === 'INVOICE' || tx.referenceType === 'PURCHASE_BILL');

                      return (
                        <tr
                          key={tx.id}
                          onClick={canOpenDocument ? () => void openTransactionDetail(tx) : undefined}
                          className={`hover:bg-slate-50 transition-colors ${
                            canOpenDocument ? 'cursor-pointer' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {tx.transactionNumber}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-semibold border rounded-xs ${
                                TYPE_BADGE_CLASS[tx.transactionType] ||
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {tx.transactionTypeLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {tx.transactionDate}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800 max-w-[200px] truncate">
                            {tx.partyName || '—'}
                            {tx.notes && tx.partyName === '—' && (
                              <span className="text-[11px] text-slate-500">{tx.notes}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-slate-900">
                            {tx.quantity}
                            {tx.balanceAfter != null && (
                              <div className="text-[10px] text-slate-500">Bal: {tx.balanceAfter}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-slate-700">
                            {tx.purchasePrice != null ? formatINR(tx.purchasePrice, false) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-slate-700">
                            {tx.sellingPrice != null ? formatINR(tx.sellingPrice, false) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-slate-600">
                            {tx.discount != null && tx.discount > 0 ? formatINR(tx.discount, false) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-slate-600">
                            {tx.taxAmount != null
                              ? `${formatINR(tx.taxAmount, false)}${tx.taxRate != null ? ` (${tx.taxRate}%)` : ''}`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap text-slate-950">
                            {tx.totalAmount != null ? formatINR(tx.totalAmount, false) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-semibold rounded-xs ${
                                STATUS_BADGE_CLASS[tx.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {canOpenDocument ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void openTransactionDetail(tx);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-900 hover:underline"
                              >
                                <span>View</span>
                                <ExternalLink size={11} />
                              </button>
                            ) : (
                              <span className="text-[11px] font-mono text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <TablePagination
                totalItems={filteredTransactions.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Drawer Loading Overlay */}
      {drawerLoading && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xs px-5 py-4 flex items-center gap-3 text-xs font-mono text-slate-800 shadow-lg">
            <Loader2 size={16} className="animate-spin" />
            <span>Loading original document…</span>
          </div>
        </div>
      )}

      {/* Sales Invoice Detail Drawer */}
      {invoiceWithTemplate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="bg-white w-full max-w-4xl h-full flex flex-col shadow-2xl border-l border-slate-200">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xs hover:bg-slate-100"
                >
                  <ArrowLeft size={13} />
                  <span>Back to Product History</span>
                </button>
                <span className="text-xs font-mono font-bold text-slate-900">
                  {selectedInvoiceNumber}
                </span>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto">
                {INVOICE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setDrawerTemplateId(tpl.id)}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded-xs transition-colors ${
                      drawerTemplateId === tpl.id
                        ? 'bg-slate-900 text-white font-bold'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                  >
                    {tpl.name.split(' ')[0]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printInvoiceDocument('.product-history-printable-invoice', selectedInvoiceNumber)
                  }
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-xs hover:bg-slate-100 inline-flex items-center gap-1"
                >
                  <Printer size={13} />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close invoice drawer"
                  className="p-1.5 text-slate-500 hover:text-slate-900"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 flex-1 overflow-y-auto bg-slate-100">
              <div className="product-history-printable-invoice bg-white shadow-sm">
                <InvoiceRenderer
                  data={invoiceWithTemplate.data}
                  calculations={invoiceWithTemplate.calculations}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Bill Detail Drawer */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="bg-white w-full max-w-3xl h-full flex flex-col shadow-2xl border-l border-slate-200">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xs hover:bg-slate-100"
                >
                  <ArrowLeft size={13} />
                  <span>Back to Product History</span>
                </button>
                <span className="text-xs font-mono font-bold text-slate-900">
                  Purchase Bill: {selectedBill.billNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close purchase bill drawer"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-xs p-4">
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Supplier</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {selectedBill.vendorNameSnapshot || selectedBill.vendor?.name || '—'}
                  </div>
                  {selectedBill.vendorGstinSnapshot && (
                    <div className="font-mono text-[11px] text-slate-600">
                      GSTIN: {selectedBill.vendorGstinSnapshot}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Bill Date</div>
                  <div className="font-mono text-slate-900 mt-0.5">{selectedBill.billDate}</div>
                  {selectedBill.dueDate && (
                    <div className="font-mono text-[11px] text-slate-500">
                      Due: {selectedBill.dueDate}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-500">Status</div>
                  <div className="mt-0.5">
                    <span
                      className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-semibold rounded-xs ${
                        STATUS_BADGE_CLASS[selectedBill.status] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {selectedBill.status}
                    </span>
                  </div>
                  {selectedBill.vendorInvoiceNumber && (
                    <div className="font-mono text-[11px] text-slate-600 mt-1">
                      Vendor Inv: {selectedBill.vendorInvoiceNumber}
                    </div>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xs overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                      <th className="py-2 px-3">Item Description</th>
                      <th className="py-2 px-3">HSN</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 px-3 text-right">Discount</th>
                      <th className="py-2 px-3 text-right">Tax</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedBill.items || []).map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-3 text-slate-900 font-medium">
                          {item.description}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{item.hsn || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{item.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatINR(Number(item.unitPrice ?? 0), false)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatINR(Number(item.discount ?? 0), false)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatINR(Number(item.taxAmount ?? 0), false)} ({item.taxRate}%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-950">
                          {formatINR(Number(item.lineTotal ?? 0), false)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-full max-w-xs border border-slate-200 rounded-xs p-4 space-y-2 bg-slate-50 font-mono">
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Amount</span>
                    <span>{formatINR(Number(selectedBill.taxableAmount ?? 0), false)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Tax Total</span>
                    <span>{formatINR(Number(selectedBill.taxTotal ?? 0), false)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-950 pt-2 border-t border-slate-200 text-sm">
                    <span>Grand Total</span>
                    <span>{formatINR(Number(selectedBill.grandTotal ?? 0), false)}</span>
                  </div>
                </div>
              </div>

              {selectedBill.notes && (
                <div className="border border-slate-200 rounded-xs p-3 bg-white">
                  <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">Notes</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{selectedBill.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
