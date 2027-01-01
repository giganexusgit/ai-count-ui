import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Building2,
  Calculator,
  ChevronDown,
  FileCheck,
  FileText,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  User,
  X,
  AlertCircle,
} from 'lucide-react';
import { productsApi } from '../../api/productsApi';
import { purchasesApi } from '../../api/purchasesApi';
import type { Product } from '../../api/productsTypes';
import type { CreatePurchaseBillDto, PurchaseBill } from '../../api/purchasesTypes';
import { formatINR, numberToWordsIndian } from '../../utils/formatters';

export interface PurchaseVendorOption {
  id: string;
  name: string;
  gstin?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  email?: string;
  phone?: string;
}

export interface PurchaseLineItemForm {
  id: string;
  productId?: string;
  productName?: string;
  description: string;
  hsn: string;
  unit: string;
  quantity: number;
  rate: number;
  discountAmt: number;
  prcAmt: number;
  gstRate: number;
}

interface PurchaseBillEditorProps {
  vendors: PurchaseVendorOption[];
  products: Product[];
  currentOrg?: {
    name?: string;
    gstin?: string;
    state?: string;
    stateCode?: string;
  } | null;
  editingBill?: PurchaseBill | null;
  isSaving: boolean;
  saveError: string;
  onClearError: () => void;
  onCancel: () => void;
  onSubmit: (payload: CreatePurchaseBillDto) => Promise<void>;
}

const GST_RATES = [0, 5, 12, 18, 28];
const ITEM_UNITS = ['Pieces', 'NOS', 'Pairs', 'Sets', 'Box', 'Kg', 'Ltr'];
const PAYMENT_TERMS_OPTIONS = [
  { label: 'Net 30 Days', days: 30 },
  { label: 'Due on Receipt', days: 0 },
  { label: 'Net 15 Days', days: 15 },
  { label: 'Net 45 Days', days: 45 },
  { label: 'Net 60 Days', days: 60 },
];

const addDaysToDate = (dateStr: string, days: number): string => {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
};

const normalizeState = (s?: string) =>
  (s || '').replace(/\(\d+\)/g, '').trim().toLowerCase();

const computeRateExclGst = (rawPrice: number, gstPct: number, inclGst: boolean) => {
  if (!inclGst || gstPct <= 0) return Math.round(rawPrice * 100) / 100;
  return Math.round((rawPrice / (1 + gstPct / 100)) * 100) / 100;
};

const VendorSearchSelect: React.FC<{
  vendors: PurchaseVendorOption[];
  selectedId: string;
  onSelect: (vendor: PurchaseVendorOption | null) => void;
}> = ({ vendors, selectedId, onSelect }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedVendor = vendors.find((v) => v.id === selectedId);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.gstin || '').toLowerCase().includes(q) ||
        (v.city || '').toLowerCase().includes(q),
    );
  }, [vendors, query]);

  return (
    <div className="relative" ref={containerRef}>
      <div
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white font-sans text-xs flex items-center justify-between cursor-pointer hover:border-neutral-500"
      >
        <span className={selectedVendor ? 'text-neutral-900 font-medium truncate' : 'text-neutral-400'}>
          {selectedVendor
            ? `${selectedVendor.name}${selectedVendor.gstin ? ` (${selectedVendor.gstin})` : ''}`
            : 'Select supplier / vendor...'}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {selectedVendor && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(null);
              }}
              className="p-0.5 text-neutral-400 hover:text-neutral-700"
              title="Clear vendor"
            >
              <X size={12} />
            </button>
          )}
          <ChevronDown size={14} className="text-neutral-400" />
        </div>
      </div>

      {open && (
        <div className="absolute z-40 mt-1 w-full bg-white border border-neutral-300 rounded-xs shadow-lg overflow-hidden">
          <div className="p-2 border-b border-neutral-200 flex items-center gap-2 bg-neutral-50">
            <Search size={13} className="text-neutral-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vendor name, GSTIN, city..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-neutral-400">
                No matching vendors found.
              </div>
            ) : (
              filtered.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onSelect(v);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full px-3 py-2 text-left hover:bg-neutral-100 flex items-center justify-between gap-2 text-xs ${
                    v.id === selectedId ? 'bg-neutral-100 font-semibold' : ''
                  }`}
                >
                  <span className="truncate text-neutral-900">{v.name}</span>
                  <span className="font-mono text-[10px] text-neutral-500 shrink-0">
                    {v.gstin || 'UNREGISTERED'}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const PurchaseProductSelect: React.FC<{
  products: Product[];
  selectedId?: string;
  selectedName?: string;
  onSelect: (product: Product | null) => void;
}> = ({ products, selectedId, selectedName, onSelect }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>(products);
  const [searching, setSearching] = useState(false);
  const [menuRect, setMenuRect] = useState<{ top: number; left: number; width: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      setMenuRect({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 320),
      });
    };
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const fetched = await productsApi.search(trimmed, 40);
        setResults(fetched.data ?? []);
      } catch {
        const q = trimmed.toLowerCase();
        setResults(
          q
            ? products.filter(
                (p) =>
                  p.name.toLowerCase().includes(q) ||
                  (p.tyreSize || '').toLowerCase().includes(q) ||
                  (p.sku || '').toLowerCase().includes(q),
              )
            : products.slice(0, 40),
        );
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, query, products]);

  const selectedProd = products.find((p) => p.id === selectedId);
  const displayName = selectedProd?.name || selectedName || '';

  return (
    <div className="relative" ref={containerRef}>
      <div
        ref={triggerRef}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-2.5 py-1.5 border border-neutral-300 rounded-xs bg-white text-xs flex items-center justify-between cursor-pointer hover:border-neutral-500"
      >
        <span className={displayName ? 'text-neutral-900 font-medium truncate' : 'text-neutral-400 truncate'}>
          {displayName || 'Custom / Search product...'}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {(selectedId || displayName) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(null);
              }}
              className="p-0.5 text-neutral-400 hover:text-neutral-700"
              title="Clear product"
            >
              <X size={11} />
            </button>
          )}
          <ChevronDown size={13} className="text-neutral-400" />
        </div>
      </div>

      {open &&
        menuRect &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: menuRect.top,
              left: menuRect.left,
              width: menuRect.width,
              zIndex: 9999,
            }}
            className="bg-white border border-neutral-300 rounded-xs shadow-xl overflow-hidden"
          >
            <div className="p-2 border-b border-neutral-200 flex items-center gap-2 bg-neutral-50">
              <Search size={12} className="text-neutral-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tyre size, battery code, brand..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100">
              {results.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-neutral-400">
                  {searching ? 'Searching catalogue...' : 'No matching products found.'}
                </div>
              ) : (
                results.map((p) => {
                  const listPrice = Number(p.dealerPrice ?? p.nlp ?? p.retailerPrice ?? p.rcp ?? p.salePrice ?? 0);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelect(p);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-neutral-100 flex items-center justify-between gap-2 text-xs ${
                        p.id === selectedId ? 'bg-neutral-100 font-semibold' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-neutral-900 truncate">{p.name}</div>
                        <div className="text-[10px] font-mono text-neutral-500 truncate">
                          {[p.brandName || p.brand?.name, p.hsn ? `HSN: ${p.hsn}` : '', p.sku]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      {listPrice > 0 && (
                        <span className="font-mono text-[11px] font-semibold text-neutral-900 shrink-0">
                          {formatINR(listPrice, false)}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export const PurchaseBillEditor: React.FC<PurchaseBillEditorProps> = ({
  vendors,
  products,
  currentOrg,
  editingBill,
  isSaving,
  saveError,
  onClearError,
  onCancel,
  onSubmit,
}) => {
  const today = new Date().toISOString().slice(0, 10);

  const [vendorId, setVendorId] = useState<string>(() => editingBill?.vendorId || vendors[0]?.id || '');
  const [billNumber, setBillNumber] = useState<string>(() =>
    (editingBill?.billNumber || '').replace(/^DRAFT-/i, ''),
  );
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState<string>(() => editingBill?.vendorInvoiceNumber || '');

  useEffect(() => {
    if (editingBill) return;
    let active = true;
    void purchasesApi
      .getNextNumber()
      .then((res) => {
        if (!active || !res?.billNumber) return;
        setBillNumber((prev) => prev || res.billNumber);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [editingBill]);
  const [billDate, setBillDate] = useState<string>(() =>
    editingBill?.billDate ? editingBill.billDate.slice(0, 10) : today,
  );
  const [paymentTerms, setPaymentTerms] = useState<string>(() => editingBill?.terms || 'Net 30 Days');
  const [dueDate, setDueDate] = useState<string>(() =>
    editingBill?.dueDate ? editingBill.dueDate.slice(0, 10) : addDaysToDate(today, 30),
  );
  const [placeOfSupply, setPlaceOfSupply] = useState<string>(
    () => editingBill?.placeOfSupply || currentOrg?.state || '',
  );
  const [isInterState, setIsInterState] = useState<boolean>(() => Boolean(editingBill?.isInterState));
  const [itcEligible, setItcEligible] = useState<boolean>(() => Boolean(editingBill?.itcEligible));
  const [reverseCharge, setReverseCharge] = useState<boolean>(() => Boolean(editingBill?.reverseCharge));
  const [notes, setNotes] = useState<string>(() => editingBill?.notes || '');
  const [billDiscount, setBillDiscount] = useState<number>(0);
  const [billDiscountType, setBillDiscountType] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [localError, setLocalError] = useState<string>('');

  const [items, setItems] = useState<PurchaseLineItemForm[]>(() => {
    if (editingBill?.items && editingBill.items.length > 0) {
      return editingBill.items.map((it, idx) => ({
        id: it.id || `bill_item_${idx}`,
        productId: it.productId,
        productName:
          it.productId ? products.find((p) => p.id === it.productId)?.name || it.description : undefined,
        description: it.description || '',
        hsn: it.hsn || '40111010',
        unit: 'Pieces',
        quantity: Math.max(0.0001, Number(it.quantity) || 1),
        rate: Number(it.unitPrice) || 0,
        discountAmt: Number(it.discount) || 0,
        prcAmt: 0,
        gstRate: Number(it.taxRate) ?? 18,
      }));
    }
    return [
      {
        id: '1',
        description: '',
        hsn: '40111010',
        unit: 'Pieces',
        quantity: 1,
        rate: 0,
        discountAmt: 0,
        prcAmt: 0,
        gstRate: 18,
      },
    ];
  });

  const selectedVendor = vendors.find((v) => v.id === vendorId);

  const handleSelectVendor = (vendor: PurchaseVendorOption | null) => {
    if (!vendor) {
      setVendorId('');
      return;
    }
    setVendorId(vendor.id);
    const nextPos = vendor.state || currentOrg?.state || '';
    setPlaceOfSupply(nextPos);
    const orgCode = (currentOrg?.gstin || '').trim().slice(0, 2) || (currentOrg?.stateCode || '').trim();
    const vendCode = (vendor.gstin || '').trim().slice(0, 2);
    const inter =
      /^\d{2}$/.test(orgCode) && /^\d{2}$/.test(vendCode)
        ? orgCode !== vendCode
        : Boolean(
            currentOrg?.state &&
              vendor.state &&
              normalizeState(currentOrg.state) !== normalizeState(vendor.state),
          );
    setIsInterState(inter);
  };

  const handleBillDateChange = (nextDate: string) => {
    setBillDate(nextDate);
    const matched = PAYMENT_TERMS_OPTIONS.find((t) => t.label === paymentTerms);
    if (matched) {
      setDueDate(addDaysToDate(nextDate, matched.days));
    }
  };

  const handlePaymentTermsChange = (nextTerms: string) => {
    setPaymentTerms(nextTerms);
    const matched = PAYMENT_TERMS_OPTIONS.find((t) => t.label === nextTerms);
    if (matched) {
      setDueDate(addDaysToDate(billDate, matched.days));
    }
  };

  const updateItem = (idx: number, field: keyof PurchaseLineItemForm, value: unknown) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)),
    );
  };

  const handleSelectProduct = async (idx: number, prod: Product | null) => {
    if (!prod) {
      setItems((prev) =>
        prev.map((it, i) =>
          i === idx ? { ...it, productId: undefined, productName: undefined } : it,
        ),
      );
      return;
    }

    let detail = prod;
    try {
      detail = await productsApi.get(prod.id);
    } catch {
      // use list record
    }
    const gstPct = Number(detail.gstRate ?? detail.taxRate ?? 18);
    const rawPrice = Number(
      detail.dealerPrice ?? detail.nlp ?? detail.retailerPrice ?? detail.rcp ?? detail.salePrice ?? 0,
    );
    const rateExcl = computeRateExclGst(rawPrice, gstPct, Boolean(detail.priceIncludesGst));
    const defaultHsn =
      detail.hsn ||
      (detail.productCategory === 'Batteries' ? '85071000' : '40111010');

    setItems((prev) =>
      prev.map((it, i) =>
        i === idx
          ? {
              ...it,
              productId: detail.id,
              productName: detail.name,
              description: detail.name,
              hsn: defaultHsn,
              unit: detail.unit || it.unit || 'Pieces',
              rate: rateExcl,
              gstRate: gstPct,
            }
          : it,
      ),
    );
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        description: '',
        hsn: '40111010',
        unit: 'Pieces',
        quantity: 1,
        rate: 0,
        discountAmt: 0,
        prcAmt: 0,
        gstRate: 18,
      },
    ]);
  };

  const removeItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const totals = useMemo(() => {
    let grossSubtotal = 0;
    let totalDiscount = 0;
    let totalPrc = 0;
    let taxableAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    items.forEach((it) => {
      const qty = Math.max(0, Number(it.quantity) || 0);
      const rate = Math.max(0, Number(it.rate) || 0);
      const lineGross = qty * rate;
      const lineDisc = Math.min(lineGross, Math.max(0, Number(it.discountAmt) || 0));
      const linePrc = Math.max(0, Number(it.prcAmt) || 0);
      const lineTaxable = Math.max(0, lineGross - lineDisc + linePrc);
      const gst = Number(it.gstRate) || 0;
      const taxAmt = (lineTaxable * gst) / 100;

      grossSubtotal += lineGross;
      totalDiscount += lineDisc;
      totalPrc += linePrc;
      taxableAmount += lineTaxable;

      if (isInterState) {
        totalIgst += taxAmt;
      } else {
        totalCgst += taxAmt / 2;
        totalSgst += taxAmt / 2;
      }
    });

    const preDiscountTotal = Math.max(0, taxableAmount + totalCgst + totalSgst + totalIgst);
    const rawBillDiscount = Math.max(0, Number(billDiscount) || 0);
    const appliedBillDiscount =
      billDiscountType === 'PERCENT'
        ? Math.round(((preDiscountTotal * Math.min(100, rawBillDiscount)) / 100) * 100) / 100
        : Math.min(preDiscountTotal, Math.round(rawBillDiscount * 100) / 100);

    const scale =
      appliedBillDiscount > 0 && preDiscountTotal > 0
        ? Math.max(0, (preDiscountTotal - appliedBillDiscount) / preDiscountTotal)
        : 1;

    const scaledTaxable = Math.round(taxableAmount * scale * 100) / 100;
    const scaledCgst = Math.round(totalCgst * scale * 100) / 100;
    const scaledSgst = Math.round(totalSgst * scale * 100) / 100;
    const scaledIgst = Math.round(totalIgst * scale * 100) / 100;
    const rawTotal = Math.max(0, preDiscountTotal - appliedBillDiscount);
    const grandTotal = Math.round(rawTotal);
    const roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;

    return {
      grossSubtotal: Math.round(grossSubtotal * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      totalPrc: Math.round(totalPrc * 100) / 100,
      appliedBillDiscount,
      taxableAmount: scaledTaxable,
      totalCgst: scaledCgst,
      totalSgst: scaledSgst,
      totalIgst: scaledIgst,
      roundOff,
      grandTotal,
      amountInWords: numberToWordsIndian(grandTotal),
    };
  }, [items, isInterState, billDiscount, billDiscountType]);

  const handleFormSubmit = async () => {
    if (isSaving) return;
    setLocalError('');
    onClearError();

    if (!vendorId) {
      setLocalError('Please select a supplier / vendor before saving the bill.');
      return;
    }

    const validItems = items.filter((it) => it.description.trim() || it.productId);
    if (validItems.length === 0) {
      setLocalError('Please add at least one line item with a product or description.');
      return;
    }

    for (const it of validItems) {
      const qty = Number(it.quantity) || 0;
      const rate = Number(it.rate) || 0;
      if (qty <= 0 || rate <= 0) {
        setLocalError('Each line item must have Quantity and Rate greater than zero.');
        return;
      }
      if ((Number(it.discountAmt) || 0) >= qty * rate) {
        setLocalError('Item discount amount must be less than line gross amount.');
        return;
      }
    }

    // Distribute any combined bill-level discount proportionally across line items
    const lineNets = validItems.map((it) =>
      Math.max(
        0,
        (Number(it.quantity) || 0) * (Number(it.rate) || 0) -
          (Number(it.discountAmt) || 0) +
          Math.max(0, Number(it.prcAmt) || 0),
      ),
    );
    const totalLineNet = lineNets.reduce((sum, v) => sum + v, 0);
    const totalLineGrossWithTax = validItems.reduce((sum, it, idx) => {
      const gst = Number(it.gstRate) || 0;
      return sum + lineNets[idx] * (1 + gst / 100);
    }, 0);
    const extraPreTaxTotal =
      totals.appliedBillDiscount > 0 && totalLineGrossWithTax > 0
        ? Math.min(
            totalLineNet,
            Math.round((totals.appliedBillDiscount * (totalLineNet / totalLineGrossWithTax)) * 100) / 100,
          )
        : 0;
    let remainingExtra = extraPreTaxTotal;

    const payload: CreatePurchaseBillDto = {
      vendorId,
      billNumber: billNumber.trim(),
      vendorInvoiceNumber: vendorInvoiceNumber.trim() ? vendorInvoiceNumber.trim() : undefined,
      billDate,
      dueDate: dueDate || undefined,
      placeOfSupply: placeOfSupply.trim() || undefined,
      isInterState,
      reverseCharge,
      itcEligible,
      notes: notes.trim() || undefined,
      terms: paymentTerms || undefined,
      items: validItems.map((it, idx) => {
        const baseDisc = Math.round((Number(it.discountAmt) || 0) * 100) / 100;
        let extraShare = 0;
        if (extraPreTaxTotal > 0 && totalLineNet > 0) {
          if (idx === validItems.length - 1) {
            extraShare = Math.round(remainingExtra * 100) / 100;
          } else {
            extraShare = Math.round((extraPreTaxTotal * (lineNets[idx] / totalLineNet)) * 100) / 100;
            remainingExtra = Math.max(0, remainingExtra - extraShare);
          }
        }
        const qty = Number(it.quantity) || 1;
        const linePrc = Math.max(0, Number(it.prcAmt) || 0);
        const effectiveUnitPrice =
          Math.round(((qty * (Number(it.rate) || 0) + linePrc) / qty) * 100) / 100;
        return {
          ...(it.productId ? { productId: it.productId } : {}),
          description: (it.description.trim() || it.productName || 'Purchase Item').trim(),
          hsn: it.hsn.trim() || '40111010',
          quantity: qty,
          unitPrice: effectiveUnitPrice,
          discount: Math.round((baseDisc + extraShare) * 100) / 100,
          taxRate: Number(it.gstRate) || 0,
          itcEligible,
        };
      }),
    };

    await onSubmit(payload);
  };

  const displayError = localError || saveError;

  return (
    <div className="min-h-screen bg-neutral-100 flex flex-col font-sans">
      {/* Top Sticky Action Header — matches Sales InvoiceCreationFlow */}
      <header className="sticky top-0 z-30 bg-white border-b border-neutral-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-neutral-600 hover:text-neutral-950 px-2.5 py-1.5 rounded-xs hover:bg-neutral-100 transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Back to Purchases</span>
          </button>

          <div className="h-5 w-px bg-neutral-300 hidden sm:block" />

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-neutral-950 flex items-center gap-2">
                <span>{editingBill ? 'Edit Purchase Bill' : 'Record Purchase Bill'}</span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-300">
                  {editingBill?.status || 'Draft'}
                </span>
              </h1>
            </div>
            <div className="text-[11px] text-neutral-500 font-mono flex items-center gap-1">
              <Building2 size={12} className="text-neutral-500" />
              <span>{currentOrg?.name || 'Organization'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-800 rounded-xs font-mono text-xs font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleFormSubmit()}
            disabled={isSaving}
            className="px-4 py-1.5 bg-neutral-950 hover:bg-neutral-900 disabled:opacity-50 text-white rounded-xs font-mono text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
          >
            {isSaving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <FileCheck size={14} />
                <span>
                  {editingBill ? 'Update Purchase Bill' : 'Inward Bill to Ledger'} (
                  {formatINR(totals.grandTotal, false)})
                </span>
              </>
            )}
          </button>
        </div>
      </header>

      {displayError && (
        <div className="bg-red-50 border-b border-red-200 text-red-800 px-4 sm:px-6 py-2.5 text-xs flex items-center justify-between gap-3 font-mono">
          <span className="flex items-center gap-2">
            <AlertCircle size={14} className="text-red-600 shrink-0" />
            {displayError}
          </span>
          <button
            type="button"
            onClick={() => {
              setLocalError('');
              onClearError();
            }}
            className="p-1 hover:text-red-950"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-5xl mx-auto space-y-6 pb-12">
          {/* 1. VENDOR & BILL DETAILS */}
          <div className="bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-neutral-800 font-mono text-xs pb-2.5 border-b border-neutral-200">
              <User size={14} />
              <span>1. Vendor &amp; Bill Details</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
              <div className="md:col-span-4">
                <label className="block font-semibold text-neutral-700 mb-1">
                  Supplier / Vendor (Billed From) <span className="text-red-500">*</span>
                </label>
                <VendorSearchSelect
                  vendors={vendors}
                  selectedId={vendorId}
                  onSelect={handleSelectVendor}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-neutral-700 mb-1">
                  Bill / Invoice #
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    placeholder="Auto (or enter #)"
                    className="w-full px-3 py-2 pr-7 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
                  />
                  {billNumber && (
                    <button
                      type="button"
                      onClick={() => setBillNumber('')}
                      title="Clear bill number"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-neutral-700 mb-1">
                  Vendor Bill / Ref No.
                </label>
                <input
                  type="text"
                  value={vendorInvoiceNumber}
                  onChange={(e) => setVendorInvoiceNumber(e.target.value)}
                  placeholder="e.g. SUP-2026-084"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-neutral-700 mb-1">Bill Date *</label>
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => handleBillDateChange(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-neutral-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
                />
              </div>
            </div>

            {selectedVendor && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3.5 bg-neutral-50 border border-neutral-200 rounded-xs text-[11px] text-neutral-600">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold">
                    Supplier Address
                  </div>
                  <div className="font-semibold text-neutral-900">{selectedVendor.name}</div>
                  <div>
                    {[selectedVendor.address, selectedVendor.city, selectedVendor.state]
                      .filter(Boolean)
                      .join(', ') || 'No address on file'}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold">
                    Tax &amp; Registration
                  </div>
                  <div className="font-mono text-neutral-900 font-semibold">
                    GSTIN: {selectedVendor.gstin || 'UNREGISTERED'}
                  </div>
                  <div className="font-mono">PAN: {selectedVendor.pan || '—'}</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold">
                    Contact Details
                  </div>
                  <div>{selectedVendor.email || '—'}</div>
                  <div className="font-mono">
                    {selectedVendor.phone ? `Ph: ${selectedVendor.phone}` : 'No contact info on file'}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">GST Supply Type</label>
                <select
                  value={isInterState ? 'inter' : 'intra'}
                  onChange={(e) => setIsInterState(e.target.value === 'inter')}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900"
                >
                  <option value="intra">Intra-State (CGST + SGST)</option>
                  <option value="inter">Inter-State (IGST)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Place of Supply</label>
                <input
                  type="text"
                  value={placeOfSupply}
                  onChange={(e) => setPlaceOfSupply(e.target.value)}
                  placeholder="e.g. Maharashtra (27)"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Payment Terms</label>
                <select
                  value={paymentTerms}
                  onChange={(e) => handlePaymentTermsChange(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900"
                >
                  {PAYMENT_TERMS_OPTIONS.map((t) => (
                    <option key={t.label} value={t.label}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 2. LINE ITEMS */}
          <div className="bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-200">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-neutral-800 font-mono text-xs">
                <Package size={14} />
                <span>2. Line Items</span>
              </div>
              <button
                type="button"
                onClick={addItem}
                className="px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white rounded-xs font-mono text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Plus size={13} />
                <span>Add Item</span>
              </button>
            </div>

            <div className="overflow-x-auto visible-table-scrollbar pb-1">
              <table className="w-full min-w-[1140px] text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                    <th className="py-2 pr-2 min-w-[220px]">Product</th>
                    <th className="py-2 pr-2 min-w-[170px]">Description (Optional)</th>
                    <th className="py-2 pr-2 min-w-[96px]">HSN/SAC</th>
                    <th className="py-2 pr-2 min-w-[76px] text-right">Qty</th>
                    <th className="py-2 pr-2 min-w-[96px]">Unit</th>
                    <th className="py-2 pr-2 min-w-[96px] text-right">Rate (₹)</th>
                    <th className="py-2 pr-2 min-w-[92px] text-right">Disc (₹)</th>
                    <th className="py-2 pr-2 min-w-[92px] text-right">PRC (₹)</th>
                    <th className="py-2 pr-2 min-w-[82px]">GST %</th>
                    <th className="py-2 pr-2 min-w-[104px] text-right">Amount</th>
                    <th className="py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {items.map((item, idx) => {
                    const lineGross = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
                    const lineNet = Math.max(
                      0,
                      lineGross - (Number(item.discountAmt) || 0) + Math.max(0, Number(item.prcAmt) || 0),
                    );
                    return (
                      <tr key={item.id} className="align-top">
                        <td className="py-2 pr-2">
                          <PurchaseProductSelect
                            products={products}
                            selectedId={item.productId}
                            selectedName={item.productName}
                            onSelect={(p) => void handleSelectProduct(idx, p)}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            placeholder={item.productId ? 'Optional description' : 'Item description'}
                            value={item.description}
                            onChange={(e) => updateItem(idx, 'description', e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            placeholder="HSN"
                            value={item.hsn}
                            onChange={(e) => updateItem(idx, 'hsn', e.target.value)}
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.quantity === 0 ? '' : item.quantity}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              updateItem(
                                idx,
                                'quantity',
                                e.target.value === '' ? 0 : Math.max(0, parseFloat(e.target.value) || 0),
                              )
                            }
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono text-right focus:outline-none focus:border-neutral-900"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <select
                            value={item.unit || 'Pieces'}
                            onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono bg-white focus:outline-none focus:border-neutral-900"
                          >
                            {ITEM_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.rate === 0 ? '' : item.rate}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              updateItem(idx, 'rate', parseFloat(e.target.value) || 0)
                            }
                            placeholder="0"
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono text-right focus:outline-none focus:border-neutral-900"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.discountAmt === 0 ? '' : item.discountAmt}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              updateItem(idx, 'discountAmt', Math.max(0, parseFloat(e.target.value) || 0))
                            }
                            placeholder="0"
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono text-right focus:outline-none focus:border-neutral-900"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.prcAmt === 0 ? '' : item.prcAmt}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              updateItem(idx, 'prcAmt', Math.max(0, parseFloat(e.target.value) || 0))
                            }
                            placeholder="0"
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono text-right focus:outline-none focus:border-neutral-900"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <select
                            value={item.gstRate}
                            onChange={(e) => updateItem(idx, 'gstRate', Number(e.target.value))}
                            className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono bg-white focus:outline-none focus:border-neutral-900"
                          >
                            {GST_RATES.map((r) => (
                              <option key={r} value={r}>
                                {r}%
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-2 text-right font-mono font-semibold text-neutral-900 pt-3">
                          {formatINR(lineNet, false)}
                        </td>
                        <td className="py-2 pt-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            disabled={items.length <= 1}
                            className="p-1 text-neutral-400 hover:text-red-600 disabled:opacity-30"
                            title="Remove item"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. NOTES & ITC DECLARATIONS + SUMMARY */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs space-y-3 text-xs">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-neutral-800 font-mono pb-2 border-b border-neutral-200">
                <FileText size={14} />
                <span>3. Notes &amp; ITC Declarations</span>
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Bill Notes / Remarks
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional supplier bill notes or reference details..."
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-neutral-800 font-medium">
                <input
                  type="checkbox"
                  checked={itcEligible}
                  onChange={(e) => setItcEligible(e.target.checked)}
                />
                <span>Eligible for GSTR-3B Input Tax Credit (ITC) claim</span>
              </label>
              <div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-neutral-700">
                  <input
                    type="checkbox"
                    checked={reverseCharge}
                    onChange={(e) => setReverseCharge(e.target.checked)}
                  />
                  <span>Tax subject to Reverse Charge (RCM)</span>
                </label>
              </div>
            </div>

            <div className="md:col-span-5 bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-neutral-800 font-mono pb-2 border-b border-neutral-200">
                <Calculator size={14} />
                <span>Summary</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Taxable Value</span>
                <span className="font-mono font-medium text-neutral-900">
                  {formatINR(totals.taxableAmount)}
                </span>
              </div>
              {totals.totalDiscount > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Item Discounts</span>
                  <span className="font-mono text-emerald-700">
                    -{formatINR(totals.totalDiscount)}
                  </span>
                </div>
              )}
              {totals.totalPrc > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>PRC Charges</span>
                  <span className="font-mono text-neutral-900">
                    +{formatINR(totals.totalPrc)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-neutral-600 pt-1">
                <span className="shrink-0">Bill Discount (Optional)</span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex border border-neutral-300 rounded-xs overflow-hidden font-mono text-[10px]">
                    <button
                      type="button"
                      onClick={() => setBillDiscountType('AMOUNT')}
                      className={`px-2 py-1 transition-colors ${
                        billDiscountType === 'AMOUNT'
                          ? 'bg-neutral-900 text-white font-semibold'
                          : 'bg-white text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      ₹
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillDiscountType('PERCENT')}
                      className={`px-2 py-1 transition-colors ${
                        billDiscountType === 'PERCENT'
                          ? 'bg-neutral-900 text-white font-semibold'
                          : 'bg-white text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      %
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={billDiscountType === 'PERCENT' ? 100 : undefined}
                    step="any"
                    placeholder="0"
                    value={billDiscount === 0 ? '' : billDiscount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setBillDiscount(billDiscountType === 'PERCENT' ? Math.min(100, val) : val);
                    }}
                    className="w-24 px-2 py-1 border border-neutral-300 rounded-xs font-mono text-right text-neutral-900 focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>
              {totals.appliedBillDiscount > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Bill Discount Applied</span>
                  <span className="font-mono text-emerald-700">
                    -{formatINR(totals.appliedBillDiscount)}
                  </span>
                </div>
              )}
              {isInterState ? (
                <div className="flex justify-between text-neutral-600">
                  <span>IGST</span>
                  <span className="font-mono">{formatINR(totals.totalIgst)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-neutral-600">
                    <span>CGST</span>
                    <span className="font-mono">{formatINR(totals.totalCgst)}</span>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>SGST</span>
                    <span className="font-mono">{formatINR(totals.totalSgst)}</span>
                  </div>
                </>
              )}
              {Math.abs(totals.roundOff) > 0 && (
                <div className="flex justify-between text-neutral-500">
                  <span>Round Off</span>
                  <span className="font-mono">
                    {totals.roundOff > 0 ? `+${totals.roundOff.toFixed(2)}` : totals.roundOff.toFixed(2)}
                  </span>
                </div>
              )}
              <div className="pt-2.5 border-t border-neutral-200 flex justify-between items-baseline">
                <span className="font-bold text-neutral-950 text-sm">Grand Total</span>
                <span className="font-mono font-bold text-lg text-neutral-950">
                  {formatINR(totals.grandTotal)}
                </span>
              </div>
              <div className="text-[10px] font-mono text-neutral-500 pt-1">
                {totals.amountInWords}
              </div>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="bg-white border border-neutral-200 rounded-xs p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="text-xs text-neutral-500">
              <strong className="text-neutral-800">Ready to save?</strong> Record this purchase bill to the ledger and update ITC / inventory.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-800 rounded-xs font-mono text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleFormSubmit()}
                disabled={isSaving}
                className="px-5 py-2 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white rounded-xs font-mono text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isSaving ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <FileCheck size={14} />
                    <span>
                      {editingBill ? 'Update Purchase Bill' : 'Inward Bill to Ledger'} (
                      {formatINR(totals.grandTotal, false)})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
