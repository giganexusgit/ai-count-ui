import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  InvoiceFormData,
  InvoiceItemForm,
  InvoiceCalculations,
} from './types';
import { formatINR, numberToWordsIndian } from '../../utils/formatters';
import { useAccounting } from '../../context/AccountingContext';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { fetchProducts } from '../../features/products/productsSlice';
import { productsApi } from '../../api/productsApi';
import type { Product } from '../../api/productsTypes';
import {
  Plus,
  Trash2,
  Eye,
  User,
  Package,
  Calculator,
  Truck,
  FileText,
  FileCheck,
  Loader2,
  Search,
  ChevronDown,
  X,
} from 'lucide-react';

interface InvoiceEditorProps {
  formData: InvoiceFormData;
  calculations: InvoiceCalculations;
  onChange: (updated: InvoiceFormData) => void;
  currentStep?: number;
  setCurrentStep?: (step: number) => void;
  onPreview: () => void;
  onSaveDraft?: () => void;
  isSaving?: boolean;
}

const GST_RATES = [0, 5, 12, 18, 28];
const ITEM_UNITS = ['Pieces', 'NOS', 'PCS', 'EA', 'SET', 'KGS', 'MTR', 'HRS', 'BOX'];

const detectInterstate = (
  orgState?: string,
  orgGstin?: string,
  custState?: string,
  custGstin?: string,
): boolean => {
  const orgCode = orgGstin?.trim().slice(0, 2);
  const custCode = custGstin?.trim().slice(0, 2);
  if (orgCode && custCode && /^\d{2}$/.test(orgCode) && /^\d{2}$/.test(custCode)) {
    return orgCode !== custCode;
  }
  if (orgState && custState) {
    return orgState.trim().toLowerCase() !== custState.trim().toLowerCase();
  }
  return false;
};

const MAX_VISIBLE_CUSTOMERS = 50;

interface CustomerOption {
  id: string;
  name: string;
  tradeName?: string;
  gstin?: string;
  pan?: string;
  city?: string;
  state?: string;
  phone?: string;
}

interface CustomerSearchSelectProps {
  customers: CustomerOption[];
  selectedId?: string;
  selectedName?: string;
  selectedGstin?: string;
  onSelect: (customerId: string) => void;
}

const CustomerSearchSelect: React.FC<CustomerSearchSelectProps> = React.memo(
  ({ customers, selectedId, selectedName, selectedGstin, onSelect }) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const deferredSearch = useDeferredValue(search);
    const boxRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      if (!open) return;
      const handleClickOutside = (event: MouseEvent) => {
        if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
          setOpen(false);
        }
      };
      document.addEventListener('mousedown', handleClickOutside);
      inputRef.current?.focus();
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [open]);

    const indexedCustomers = useMemo(
      () =>
        customers.map((c) => ({
          id: c.id,
          name: c.name,
          gstin: c.gstin,
          location: [c.city, c.state].filter(Boolean).join(', '),
          searchText: [c.name, c.tradeName, c.gstin, c.pan, c.city, c.state, c.phone]
            .filter(Boolean)
            .join(' ')
            .toLowerCase(),
        })),
      [customers],
    );

    const selectedCustomer = useMemo(
      () => (selectedId ? customers.find((c) => c.id === selectedId) || null : null),
      [customers, selectedId],
    );

    const { visibleCustomers, totalMatches } = useMemo(() => {
      const q = deferredSearch.trim().toLowerCase();
      const matched = q
        ? indexedCustomers.filter((item) => item.searchText.includes(q))
        : indexedCustomers;
      return {
        visibleCustomers: matched.slice(0, MAX_VISIBLE_CUSTOMERS),
        totalMatches: matched.length,
      };
    }, [indexedCustomers, deferredSearch]);

    const displayLabel = selectedCustomer
      ? `${selectedCustomer.name}${selectedCustomer.gstin ? ` (${selectedCustomer.gstin})` : ''}`
      : selectedName
        ? `${selectedName}${selectedGstin ? ` (${selectedGstin})` : ''}`
        : 'Search or select customer...';

    return (
      <div className="relative" ref={boxRef}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900 font-medium flex items-center justify-between gap-2 text-left"
        >
          <span className={selectedCustomer || selectedName ? 'text-neutral-900 truncate' : 'text-neutral-400 truncate'}>
            {displayLabel}
          </span>
          <span className="flex items-center gap-1 shrink-0 text-neutral-400">
            {selectedId && (
              <span
                role="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect('');
                  setSearch('');
                }}
                title="Clear customer"
                className="p-0.5 hover:text-neutral-700"
              >
                <X size={13} />
              </span>
            )}
            <ChevronDown size={14} />
          </span>
        </button>

        {open && (
          <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-neutral-300 rounded-xs shadow-lg">
            <div className="p-2 border-b border-neutral-200 flex items-center gap-2 bg-neutral-50">
              <Search size={13} className="text-neutral-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setOpen(false);
                  } else if (e.key === 'Enter' && visibleCustomers.length > 0) {
                    e.preventDefault();
                    onSelect(visibleCustomers[0].id);
                    setOpen(false);
                    setSearch('');
                  }
                }}
                placeholder="Search by name, GSTIN, city, phone..."
                className="w-full bg-transparent text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-neutral-400 hover:text-neutral-700"
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-neutral-100">
              {visibleCustomers.length === 0 ? (
                <div className="px-3 py-4 text-center text-neutral-500 text-xs">
                  No matching customers found.
                </div>
              ) : (
                <>
                  {visibleCustomers.map((c) => {
                    const isSelected = c.id === selectedId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onSelect(c.id);
                          setOpen(false);
                          setSearch('');
                        }}
                        className={`w-full px-3 py-2 text-left hover:bg-neutral-100 flex items-center justify-between gap-2 ${
                          isSelected ? 'bg-neutral-100 font-semibold text-neutral-950' : 'text-neutral-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{c.name}</div>
                          {c.location && (
                            <div className="text-[10px] text-neutral-500 truncate">
                              {c.location}
                            </div>
                          )}
                        </div>
                        {c.gstin && (
                          <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                            {c.gstin}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {totalMatches > MAX_VISIBLE_CUSTOMERS && (
                    <div className="px-3 py-1.5 text-[10px] text-neutral-500 bg-neutral-50 text-center font-mono">
                      Showing {MAX_VISIBLE_CUSTOMERS} of {totalMatches} matches — type to narrow results
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  },
);

interface ProductSearchSelectProps {
  products: Product[];
  selectedId?: string;
  selectedLabel?: string;
  onSelect: (product: Product | null) => void;
}

const ProductSearchSelect: React.FC<ProductSearchSelectProps> = React.memo(
  ({ products, selectedId, selectedLabel, onSelect }) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [remoteResults, setRemoteResults] = useState<Product[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
      top: 0,
      left: 0,
      width: 360,
    });
    const boxRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      if (!open) return;
      const updatePosition = () => {
        if (!buttonRef.current) return;
        const rect = buttonRef.current.getBoundingClientRect();
        setCoords({
          top: rect.bottom + 4,
          left: Math.max(8, Math.min(rect.left, window.innerWidth - 380)),
          width: Math.max(rect.width, 360),
        });
      };
      updatePosition();

      const handleClickOutside = (event: MouseEvent) => {
        if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
          setOpen(false);
        }
      };
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('scroll', updatePosition, true);
      window.addEventListener('resize', updatePosition);
      inputRef.current?.focus();
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        window.removeEventListener('scroll', updatePosition, true);
        window.removeEventListener('resize', updatePosition);
      };
    }, [open]);

    useEffect(() => {
      if (!open) return;
      const q = search.trim();
      let cancelled = false;
      const timer = setTimeout(async () => {
        setLoading(true);
        try {
          const res = await productsApi.search(q, 50);
          if (!cancelled) {
            setRemoteResults(res.data);
          }
        } catch {
          if (!cancelled) {
            setRemoteResults(null);
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      }, q ? 160 : 0);

      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [open, search]);

    const localFallback = useMemo(() => {
      const q = search.trim().toLowerCase();
      const normQ = q.replace(/[^a-z0-9]/g, '');
      const list = !q
        ? products
        : products.filter((p) => {
            const fields = [
              p.name,
              p.sku,
              p.brandName,
              p.brand?.name,
              p.tyreSize,
              p.width,
              p.aspectRatio,
              p.rimDiameter,
              p.pattern,
              p.manufacturerProductCode,
              p.materialCode,
              p.loadIndex,
              p.speedIndex,
              p.liSi,
              p.vehicleCategory,
              p.productSeries,
              p.batteryCapacity,
              p.warrantySummary,
              p.fitmentPosition,
              p.fitmentGuide,
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase();
            const normSize = (p.normalizedTyreSize || '').toLowerCase();
            return fields.includes(q) || (normQ.length > 0 && normSize.includes(normQ));
          });
      return list.slice(0, 50);
    }, [products, search]);

    const results = remoteResults ?? localFallback;
    const selectedObj = useMemo(
      () => (selectedId ? products.find((p) => p.id === selectedId) || results.find((p) => p.id === selectedId) : null),
      [products, results, selectedId],
    );

    const triggerLabel = selectedObj
      ? selectedObj.name
      : selectedLabel || 'Custom / Search product...';

    return (
      <div className="relative" ref={boxRef}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900 flex items-center justify-between gap-1 text-left text-xs"
          title={triggerLabel}
        >
          <span className={selectedObj || selectedLabel ? 'text-neutral-900 truncate' : 'text-neutral-500 truncate'}>
            {triggerLabel}
          </span>
          <span className="flex items-center gap-0.5 shrink-0 text-neutral-400">
            {selectedId && (
              <span
                role="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(null);
                  setSearch('');
                }}
                title="Clear product"
                className="p-0.5 hover:text-neutral-700"
              >
                <X size={11} />
              </span>
            )}
            <ChevronDown size={13} />
          </span>
        </button>

        {open && (
          <div
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-50 bg-white border border-neutral-300 rounded-xs shadow-xl"
          >
            <div className="p-2 border-b border-neutral-200 flex items-center gap-2 bg-neutral-50">
              <Search size={13} className="text-neutral-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setOpen(false);
                  } else if (e.key === 'Enter' && results.length > 0) {
                    e.preventDefault();
                    onSelect(results[0]);
                    setOpen(false);
                    setSearch('');
                  }
                }}
                placeholder="Search size (195/65R15), battery code, capacity, brand..."
                className="w-full bg-transparent text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
              {loading && <Loader2 size={12} className="animate-spin text-neutral-400 shrink-0" />}
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-neutral-400 hover:text-neutral-700"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100">
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  setOpen(false);
                  setSearch('');
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] text-neutral-500 hover:bg-neutral-50 font-mono"
              >
                Custom item (no catalog link)
              </button>

              {results.length === 0 ? (
                <div className="px-3 py-4 text-center text-neutral-500 text-xs">
                  {loading ? 'Searching catalog...' : 'No matching products found.'}
                </div>
              ) : (
                results.map((p) => {
                  const isSelected = p.id === selectedId;
                  const code = p.manufacturerProductCode || p.materialCode || p.sku;
                  const displayPrice = Number(p.rcp ?? p.retailerPrice ?? p.salePrice ?? p.rate ?? 0);
                  const isBattery = p.productCategory === 'Batteries' || Boolean(p.batteryCapacity);
                  const subParts = isBattery
                    ? [
                        p.brandName || p.brand?.name,
                        p.productSeries,
                        p.batteryCapacity,
                        p.warrantySummary ? `Warr: ${p.warrantySummary}` : '',
                        `HSN: ${p.hsn || '40111010'}`,
                        code ? `Code: ${code}` : '',
                      ]
                    : [
                        p.brandName || p.brand?.name,
                        p.pattern,
                        p.fitmentPosition,
                        p.liSi,
                        p.tyreType,
                        `HSN: ${p.hsn || '40111010'}`,
                        code ? `Code: ${code}` : '',
                      ];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelect(p);
                        setOpen(false);
                        setSearch('');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-neutral-100 flex items-start justify-between gap-2 ${
                        isSelected ? 'bg-neutral-100 font-semibold' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-neutral-900 truncate">{p.name}</div>
                        <div className="text-[10px] text-neutral-500 font-mono truncate">
                          {subParts.filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-semibold text-neutral-900">
                          {formatINR(displayPrice, false)}
                        </div>
                        <div className="text-[9px] font-mono text-neutral-500">
                          {p.priceIncludesGst ? 'Incl. GST' : 'Excl. GST'}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  },
);

export const InvoiceEditor: React.FC<InvoiceEditorProps> = ({
  formData,
  calculations,
  onChange,
  onPreview,
  onSaveDraft,
  isSaving = false,
}) => {
  const { customers, currentOrg } = useAccounting();
  const dispatch = useAppDispatch();
  const products = useAppSelector((state) => state.products.items);
  const activeOrganizationId = useAppSelector(
    (state) => state.organizations.activeOrganizationId,
  );

  useEffect(() => {
    // ProductSearchCombobox fetches via productsApi.search(); no bulk preload needed here.
  }, [activeOrganizationId]);

  const updateMeta = (field: keyof typeof formData.metadata, val: any) => {
    onChange({
      ...formData,
      metadata: { ...formData.metadata, [field]: val },
    });
  };

  const PAYMENT_TERMS_OPTIONS = [
    'Due on Receipt',
    'Net 7 Days',
    'Net 15 Days',
    'Net 30 Days',
    'Net 45 Days',
    'Net 60 Days',
    'Net 90 Days',
    'Advance Payment',
  ];

  const formatLocalYmd = (dt: Date): string =>
    [
      dt.getFullYear(),
      String(dt.getMonth() + 1).padStart(2, '0'),
      String(dt.getDate()).padStart(2, '0'),
    ].join('-');

  const computeDueDate = (baseDate: string, terms: string, fallback: string): string => {
    if (!baseDate) return fallback;
    const daysMatch = terms.match(/^Net\s+(\d+)\s+Days?$/i);
    const days =
      terms === 'Due on Receipt' || terms === 'Advance Payment'
        ? 0
        : daysMatch
          ? Number(daysMatch[1])
          : null;
    if (days !== null && !Number.isNaN(days)) {
      const dt = new Date(`${baseDate}T00:00:00`);
      if (!Number.isNaN(dt.getTime())) {
        dt.setDate(dt.getDate() + days);
        return formatLocalYmd(dt);
      }
    }
    return fallback;
  };

  const handlePaymentTermsChange = (terms: string) => {
    const nextDueDate = computeDueDate(
      formData.metadata.invoiceDate,
      terms,
      formData.metadata.dueDate,
    );

    onChange({
      ...formData,
      metadata: {
        ...formData.metadata,
        paymentTerms: terms,
        dueDate: nextDueDate,
      },
    });
  };

  const handleDueDateChange = (newDueDate: string) => {
    let nextTerms = formData.metadata.paymentTerms;
    if (formData.metadata.invoiceDate && newDueDate) {
      const start = new Date(`${formData.metadata.invoiceDate}T00:00:00`);
      const end = new Date(`${newDueDate}T00:00:00`);
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
        const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);
        if (diffDays === 0) {
          nextTerms = 'Due on Receipt';
        } else if (diffDays > 0) {
          nextTerms = `Net ${diffDays} Days`;
        }
      }
    }
    onChange({
      ...formData,
      metadata: {
        ...formData.metadata,
        dueDate: newDueDate,
        paymentTerms: nextTerms,
      },
    });
  };

  const handleInvoiceDateChange = (newDate: string) => {
    const nextDueDate = computeDueDate(
      newDate,
      formData.metadata.paymentTerms || 'Net 30 Days',
      formData.metadata.dueDate,
    );
    onChange({
      ...formData,
      metadata: {
        ...formData.metadata,
        invoiceDate: newDate,
        dueDate: nextDueDate,
      },
    });
  };

  const updateCustomer = (field: keyof typeof formData.customer, val: string) => {
    onChange({
      ...formData,
      customer: { ...formData.customer, [field]: val },
    });
  };

  const handleSelectCustomer = (customerId: string) => {
    if (!customerId) {
      onChange({
        ...formData,
        customer: {
          ...formData.customer,
          id: undefined,
          name: '',
          tradeName: '',
          gstin: '',
          pan: '',
          billingAddress: '',
          shippingAddress: '',
          city: '',
          state: '',
          pincode: '',
          email: '',
          phone: '',
          contactPerson: '',
          placeOfSupply: '',
        },
      });
      return;
    }

    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;

    const isInterstate = detectInterstate(
      currentOrg?.state,
      currentOrg?.gstin,
      cust.state,
      cust.gstin,
    );

    const termsDays = typeof cust.paymentTermsDays === 'number' ? cust.paymentTermsDays : null;
    const nextPaymentTerms =
      termsDays === 0
        ? 'Due on Receipt'
        : termsDays && termsDays > 0
          ? `Net ${termsDays} Days`
          : formData.metadata.paymentTerms;

    let nextDueDate = formData.metadata.dueDate;
    if (termsDays !== null && formData.metadata.invoiceDate) {
      const dt = new Date(`${formData.metadata.invoiceDate}T00:00:00`);
      if (!Number.isNaN(dt.getTime())) {
        dt.setDate(dt.getDate() + termsDays);
        nextDueDate = formatLocalYmd(dt);
      }
    }

    const pincodeMatch = cust.address?.match(/\b(\d{6})\b/);

    onChange({
      ...formData,
      customer: {
        ...formData.customer,
        id: cust.id,
        name: cust.name,
        tradeName: cust.tradeName || '',
        gstin: cust.gstin || '',
        pan: cust.pan || '',
        billingAddress: cust.address || '',
        shippingAddress: cust.address || '',
        city: cust.city || '',
        state: cust.state || '',
        pincode: pincodeMatch ? pincodeMatch[1] : '',
        email: cust.email || '',
        phone: cust.phone || '',
        contactPerson: cust.contactPerson || '',
        placeOfSupply: cust.state || (cust.gstin ? `State Code ${cust.gstin.slice(0, 2)}` : ''),
      },
      metadata: {
        ...formData.metadata,
        isInterstate,
        paymentTerms: nextPaymentTerms,
        dueDate: nextDueDate,
      },
      items: formData.items.map((it) => recomputeLine({ ...it }, isInterstate)),
    });
  };

  const recomputeLine = (
    item: InvoiceItemForm,
    isInterstateOverride?: boolean,
  ): InvoiceItemForm => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.rate) || 0;
    const discount = Number(item.discountPct) || 0;
    const gstRate = Number(item.gstRate) || 0;
    const isInter = isInterstateOverride ?? formData.metadata.isInterstate;

    const gross = qty * rate;
    const taxable = gross - gross * (discount / 100);
    const totalTax = taxable * (gstRate / 100);

    item.amount = Math.round(taxable * 100) / 100;
    if (isInter) {
      item.igst = Math.round(totalTax * 100) / 100;
      item.cgst = 0;
      item.sgst = 0;
    } else {
      item.cgst = Math.round((totalTax / 2) * 100) / 100;
      item.sgst = Math.round((totalTax / 2) * 100) / 100;
      item.igst = 0;
    }
    item.total = Math.round((taxable + totalTax) * 100) / 100;
    return item;
  };

  const handleToggleSupplyType = (isInter: boolean) => {
    onChange({
      ...formData,
      metadata: { ...formData.metadata, isInterstate: isInter },
      items: formData.items.map((it) => recomputeLine({ ...it }, isInter)),
    });
  };

  const updateItem = (index: number, field: keyof InvoiceItemForm, value: any) => {
    const updatedItems = [...formData.items];
    const current = { ...updatedItems[index], [field]: value };

    if (
      field === 'gstRate' &&
      current.priceIncludesGst &&
      current.inclusiveBasePrice !== undefined
    ) {
      const nextGst = Number(value) || 0;
      current.rate =
        nextGst > 0
          ? Math.round((current.inclusiveBasePrice / (1 + nextGst / 100)) * 100) / 100
          : current.inclusiveBasePrice;
    }

    if (field === 'rate') {
      current.priceIncludesGst = false;
      current.inclusiveBasePrice = undefined;
    }

    const item = recomputeLine(current);
    updatedItems[index] = item;
    onChange({ ...formData, items: updatedItems });
  };

  const handleSelectProduct = (index: number, product: Product | null) => {
    const updatedItems = [...formData.items];
    if (!product) {
      updatedItems[index] = {
        ...updatedItems[index],
        productId: undefined,
        productName: undefined,
        productCodeSnapshot: undefined,
        materialCodeSnapshot: undefined,
        tyreSizeSnapshot: undefined,
        patternSnapshot: undefined,
        brandSnapshot: undefined,
        priceSource: undefined,
        priceIncludesGst: false,
        inclusiveBasePrice: undefined,
      };
      onChange({ ...formData, items: updatedItems });
      return;
    }

    const policy = (product.priceSourcePolicy || 'SELLING_PRICE').toUpperCase();
    const rawPrice =
      policy === 'RCP'
        ? Number(product.rcp ?? product.retailerPrice ?? product.salePrice ?? product.rate ?? 0)
        : policy === 'MRP'
          ? Number(product.mrp ?? product.rcp ?? product.retailerPrice ?? product.salePrice ?? 0)
          : policy === 'RETAILER_PRICE'
            ? Number(product.retailerPrice ?? product.rcp ?? product.mrp ?? product.salePrice ?? 0)
            : policy === 'NLP'
              ? Number(product.nlp ?? product.dealerPrice ?? product.purchasePrice ?? product.salePrice ?? 0)
              : policy === 'DEALER_PRICE' || policy === 'PURCHASE_PRICE'
                ? Number(product.dealerPrice ?? product.purchasePrice ?? product.salePrice ?? 0)
                : Number(product.salePrice ?? product.rcp ?? product.retailerPrice ?? product.rate ?? 0);

    const gstRate = Number(product.gstRate || product.taxRate?.rate || 0);
    const resolvedHsn = product.hsn || product.taxRate?.hsnCode || '40111010';
    const includesGst = Boolean(product.priceIncludesGst);
    const exclusiveRate =
      includesGst && gstRate > 0
        ? Math.round((rawPrice / (1 + gstRate / 100)) * 100) / 100
        : rawPrice;

    const code = product.manufacturerProductCode || product.materialCode || product.sku || '';
    const isBattery = product.productCategory === 'Batteries' || Boolean(product.batteryCapacity);
    const targetRowId = updatedItems[index].id;
    const item = recomputeLine({
      ...updatedItems[index],
      productId: product.id,
      productName: product.name,
      productCodeSnapshot: product.manufacturerProductCode || product.sku || undefined,
      materialCodeSnapshot: product.materialCode || undefined,
      tyreSizeSnapshot: product.tyreSize || undefined,
      patternSnapshot: product.pattern || undefined,
      brandSnapshot: product.brandName || product.brand?.name || undefined,
      priceSource: policy,
      priceIncludesGst: includesGst,
      inclusiveBasePrice: includesGst ? rawPrice : undefined,
      description: product.name,
      hsn: resolvedHsn,
      unit: product.unit || 'Pieces',
      rate: exclusiveRate,
      gstRate,
    });
    updatedItems[index] = item;
    onChange({ ...formData, items: updatedItems });

    // Confirm latest tax & pricing configuration from backend tax master (and lazily activate master product if needed)
    const activationPromise =
      product.isActivated === false && product.masterProductId
        ? productsApi.activateMaster(product.masterProductId).catch(() => null)
        : Promise.resolve(null);

    void Promise.all([
      productsApi.getPriceInfo(product.id, policy).catch(() => null),
      activationPromise,
    ]).then(([info, activated]) => {
      if (!info && !activated) return;
      onChange({
        ...formData,
        items: updatedItems.map((it) => {
          if (it.id !== targetRowId || it.productId !== product.id) return it;
          const nextProductId = activated?.id || it.productId;
          const nextGst = Number(info?.applicableGstRate ?? activated?.gstRate ?? it.gstRate ?? 0);
          const nextHsn =
            info?.hsn || info?.taxConfig?.hsnCode || activated?.hsn || it.hsn || '40111010';
          const nextRate = Number(info?.exclusiveRate ?? it.rate ?? 0);
          return recomputeLine({
            ...it,
            productId: nextProductId,
            hsn: nextHsn,
            gstRate: nextGst,
            rate: nextRate,
            priceIncludesGst: info ? info.priceIncludesGst : it.priceIncludesGst,
            inclusiveBasePrice:
              info && info.priceIncludesGst ? info.rawPrice : it.inclusiveBasePrice,
          });
        }),
      });
    });
  };

  const addItem = () => {
    const newItem: InvoiceItemForm = {
      id: Date.now().toString(),
      description: '',
      hsn: '40111010',
      quantity: 1,
      unit: 'Pieces',
      rate: 0,
      discountPct: 0,
      gstRate: 18,
      amount: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      total: 0,
    };
    onChange({ ...formData, items: [...formData.items, newItem] });
  };

  const removeItem = (index: number) => {
    if (formData.items.length <= 1) return;
    onChange({
      ...formData,
      items: formData.items.filter((_, idx) => idx !== index),
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 font-sans">
      {/* 1. Customer & Invoice Details */}
      <div className="bg-white border border-neutral-200 rounded-xs p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 font-mono">
            <User size={14} />
            <span>1. Customer &amp; Invoice Details</span>
          </div>
          <button
            type="button"
            onClick={onPreview}
            className="text-xs font-mono font-semibold text-neutral-700 hover:text-neutral-950 inline-flex items-center gap-1.5 px-2.5 py-1 border border-neutral-300 rounded-xs bg-neutral-50 hover:bg-neutral-100"
          >
            <Eye size={13} />
            <span>Live Preview</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
          <div className="md:col-span-5">
            <label className="block font-semibold text-neutral-700 mb-1">
              Customer (Billed To) <span className="text-red-500">*</span>
            </label>
            <CustomerSearchSelect
              customers={customers}
              selectedId={formData.customer.id}
              selectedName={formData.customer.name}
              selectedGstin={formData.customer.gstin}
              onSelect={handleSelectCustomer}
            />
          </div>

          <div className="md:col-span-3">
            <label className="block font-semibold text-neutral-700 mb-1">Invoice #</label>
            <div className="relative">
              <input
                type="text"
                value={formData.metadata.invoiceNumber}
                onChange={(e) => updateMeta('invoiceNumber', e.target.value)}
                placeholder="Auto (or enter #)"
                className="w-full px-3 py-2 pr-7 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
              />
              {formData.metadata.invoiceNumber && (
                <button
                  type="button"
                  onClick={() => updateMeta('invoiceNumber', '')}
                  title="Clear invoice number"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-neutral-700 mb-1">Invoice Date</label>
            <input
              type="date"
              value={formData.metadata.invoiceDate}
              onChange={(e) => handleInvoiceDateChange(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-neutral-700 mb-1">Due Date</label>
            <input
              type="date"
              value={formData.metadata.dueDate}
              onChange={(e) => handleDueDateChange(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>
        </div>

        {formData.customer.id && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3.5 bg-neutral-50 border border-neutral-200 rounded-xs text-[11px] text-neutral-600">
            <div className="space-y-0.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold">
                Billing Address
              </div>
              <div className="font-semibold text-neutral-900">
                {formData.customer.name}
                {formData.customer.tradeName && formData.customer.tradeName !== formData.customer.name
                  ? ` (${formData.customer.tradeName})`
                  : ''}
              </div>
              <div className="text-neutral-600">
                {[
                  formData.customer.billingAddress,
                  formData.customer.city,
                  formData.customer.state,
                ]
                  .filter(Boolean)
                  .join(', ') || 'No address on file'}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold">
                Tax &amp; Registration
              </div>
              <div className="font-mono text-neutral-900 font-semibold">
                GSTIN: {formData.customer.gstin || 'UNREGISTERED'}
              </div>
              <div className="font-mono text-neutral-600">
                PAN: {formData.customer.pan || '—'}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold">
                Contact Details
              </div>
              <div className="text-neutral-800">
                {formData.customer.contactPerson || '—'}
              </div>
              <div className="text-neutral-600">
                {[
                  formData.customer.phone ? `Ph: ${formData.customer.phone}` : '',
                  formData.customer.email || '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'No contact info on file'}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2 border-t border-neutral-100">
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">GST Supply Type</label>
            <select
              value={formData.metadata.isInterstate ? 'inter' : 'intra'}
              onChange={(e) => handleToggleSupplyType(e.target.value === 'inter')}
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
              value={formData.customer.placeOfSupply}
              onChange={(e) => updateCustomer('placeOfSupply', e.target.value)}
              placeholder="e.g. Maharashtra (27)"
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">Payment Terms</label>
            <select
              value={formData.metadata.paymentTerms || 'Net 30 Days'}
              onChange={(e) => handlePaymentTermsChange(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900"
            >
              {formData.metadata.paymentTerms &&
                !PAYMENT_TERMS_OPTIONS.includes(formData.metadata.paymentTerms) && (
                  <option value={formData.metadata.paymentTerms}>
                    {formData.metadata.paymentTerms}
                  </option>
                )}
              {PAYMENT_TERMS_OPTIONS.map((term) => (
                <option key={term} value={term}>
                  {term}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. Dispatch & Order Reference (Optional) */}
      <div className="bg-white border border-neutral-200 rounded-xs p-5 space-y-3 shadow-2xs">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 font-mono border-b border-neutral-200 pb-2.5">
          <Truck size={14} />
          <span>2. Dispatch &amp; Order Details (Optional)</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">PO / SO No.</label>
            <input
              type="text"
              value={formData.metadata.poNumber || ''}
              onChange={(e) => updateMeta('poNumber', e.target.value)}
              placeholder="Optional"
              className="w-full px-2.5 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">DO No.</label>
            <input
              type="text"
              value={formData.metadata.doNumber || ''}
              onChange={(e) => updateMeta('doNumber', e.target.value)}
              placeholder="Optional"
              className="w-full px-2.5 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">Transporter</label>
            <input
              type="text"
              value={formData.metadata.transporterName || ''}
              onChange={(e) => updateMeta('transporterName', e.target.value)}
              placeholder="Optional"
              className="w-full px-2.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">Vehicle No.</label>
            <input
              type="text"
              value={formData.metadata.vehicleNumber || ''}
              onChange={(e) => updateMeta('vehicleNumber', e.target.value.toUpperCase())}
              placeholder="MH01AB1234"
              className="w-full px-2.5 py-2 border border-neutral-300 rounded-xs font-mono uppercase focus:outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">E-Way Bill No.</label>
            <input
              type="text"
              value={formData.metadata.ewayBillNo || ''}
              onChange={(e) => updateMeta('ewayBillNo', e.target.value)}
              placeholder="Optional"
              className="w-full px-2.5 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">E-Way Bill Date</label>
            <input
              type="date"
              value={formData.metadata.ewayBillDate || ''}
              onChange={(e) => updateMeta('ewayBillDate', e.target.value)}
              className="w-full px-2.5 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>
        </div>
      </div>

      {/* 3. Line Items */}
      <div className="bg-white border border-neutral-200 rounded-xs p-5 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 font-mono">
            <Package size={14} />
            <span>3. Line Items</span>
          </div>
          <button
            type="button"
            onClick={addItem}
            className="text-xs font-semibold px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white rounded-xs inline-flex items-center gap-1.5"
          >
            <Plus size={13} />
            <span>Add Item</span>
          </button>
        </div>

        <div className="overflow-x-auto visible-table-scrollbar pb-1">
          <table className="w-full min-w-[1040px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-mono uppercase text-neutral-500">
                <th className="py-2 pr-2 min-w-[200px]">Product</th>
                <th className="py-2 pr-2 min-w-[180px]">Description (Optional)</th>
                <th className="py-2 pr-2 min-w-[96px]">HSN/SAC</th>
                <th className="py-2 pr-2 min-w-[80px] text-right">Qty</th>
                <th className="py-2 pr-2 min-w-[96px]">Unit</th>
                <th className="py-2 pr-2 min-w-[96px] text-right">Rate (₹)</th>
                <th className="py-2 pr-2 min-w-[84px] text-right">Disc %</th>
                <th className="py-2 pr-2 min-w-[84px] text-right">GST %</th>
                <th className="py-2 pr-2 min-w-[104px] text-right">Total</th>
                <th className="py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {formData.items.map((item, idx) => (
                <tr key={item.id} className="align-top">
                  <td className="py-2 pr-2">
                    <ProductSearchSelect
                      products={products}
                      selectedId={item.productId}
                      selectedLabel={item.productName}
                      onSelect={(prod) => handleSelectProduct(idx, prod)}
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      placeholder={item.productId ? 'Optional description' : 'Item or service description'}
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
                      placeholder="1"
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
                      value={item.rate}
                      onChange={(e) => updateItem(idx, 'rate', parseFloat(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono text-right focus:outline-none focus:border-neutral-900"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={item.discountPct}
                      onChange={(e) => updateItem(idx, 'discountPct', parseFloat(e.target.value) || 0)}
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
                    {formatINR(item.total, false)}
                  </td>
                  <td className="py-2 pt-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      disabled={formData.items.length <= 1}
                      className="p-1 text-neutral-400 hover:text-red-600 disabled:opacity-30"
                      title="Remove item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Notes & Summary */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-7 bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs space-y-4 text-xs">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-neutral-800 font-mono pb-2 border-b border-neutral-200">
            <FileText size={14} />
            <span>4. Notes &amp; Tax Declarations</span>
          </div>
          <div>
            <label className="block font-semibold text-neutral-700 mb-1">
              Customer Notes / Remarks
            </label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={(e) => onChange({ ...formData, notes: e.target.value })}
              placeholder="Warranty, delivery remarks, or payment instructions..."
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer text-neutral-800 font-medium">
            <input
              type="checkbox"
              checked={formData.metadata.reverseCharge}
              onChange={(e) => updateMeta('reverseCharge', e.target.checked)}
            />
            <span>Tax subject to Reverse Charge (RCM)</span>
          </label>
        </div>

        <div className="md:col-span-5 bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-neutral-800 font-mono pb-2 border-b border-neutral-200">
            <Calculator size={14} />
            <span>Summary</span>
          </div>
          <div className="flex justify-between text-neutral-600">
            <span>Taxable Value</span>
            <span className="font-mono font-medium text-neutral-900">
              {formatINR(calculations.taxableAmount)}
            </span>
          </div>
          {calculations.itemDiscounts > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Item Discounts</span>
              <span className="font-mono text-emerald-700">
                -{formatINR(calculations.itemDiscounts)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-neutral-600 pt-1">
            <span className="shrink-0">Bill Discount (Optional)</span>
            <div className="flex items-center gap-1.5">
              <div className="inline-flex border border-neutral-300 rounded-xs overflow-hidden font-mono text-[10px]">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...formData,
                      additionalDiscountType: 'AMOUNT',
                    })
                  }
                  className={`px-2 py-1 transition-colors ${
                    (formData.additionalDiscountType ?? 'AMOUNT') === 'AMOUNT'
                      ? 'bg-neutral-900 text-white font-semibold'
                      : 'bg-white text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  ₹
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...formData,
                      additionalDiscountType: 'PERCENT',
                    })
                  }
                  className={`px-2 py-1 transition-colors ${
                    formData.additionalDiscountType === 'PERCENT'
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
                max={formData.additionalDiscountType === 'PERCENT' ? 100 : undefined}
                step="any"
                placeholder="0"
                value={formData.additionalDiscount === 0 ? '' : formData.additionalDiscount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  onChange({
                    ...formData,
                    additionalDiscount:
                      formData.additionalDiscountType === 'PERCENT' ? Math.min(100, val) : val,
                  });
                }}
                className="w-24 px-2 py-1 border border-neutral-300 rounded-xs font-mono text-right text-neutral-900 focus:outline-none focus:border-neutral-900"
              />
            </div>
          </div>
          {calculations.additionalDiscount > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Bill Discount Applied</span>
              <span className="font-mono text-emerald-700">
                -{formatINR(calculations.additionalDiscount)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-neutral-600">
            <span className="shrink-0">GST Type</span>
            <div className="inline-flex border border-neutral-300 rounded-xs overflow-hidden text-[11px] font-mono">
              <button
                type="button"
                onClick={() => handleToggleSupplyType(false)}
                className={`px-2 py-1 ${
                  !formData.metadata.isInterstate
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                CGST + SGST
              </button>
              <button
                type="button"
                onClick={() => handleToggleSupplyType(true)}
                className={`px-2 py-1 border-l border-neutral-300 ${
                  formData.metadata.isInterstate
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                IGST
              </button>
            </div>
          </div>
          {formData.metadata.isInterstate ? (
            <div className="flex justify-between text-neutral-600">
              <span>IGST</span>
              <span className="font-mono">{formatINR(calculations.totalIgst)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-neutral-600">
                <span>CGST</span>
                <span className="font-mono">{formatINR(calculations.totalCgst)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>SGST</span>
                <span className="font-mono">{formatINR(calculations.totalSgst)}</span>
              </div>
            </>
          )}
          {calculations.roundOff !== 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Round Off</span>
              <span className="font-mono">{calculations.roundOff.toFixed(2)}</span>
            </div>
          )}
          <div className="pt-2 border-t border-neutral-200 flex justify-between items-baseline">
            <span className="font-bold text-neutral-950 text-sm">Grand Total</span>
            <span className="font-mono font-bold text-lg text-neutral-950">
              {formatINR(calculations.grandTotal)}
            </span>
          </div>
          <div className="text-[10px] text-neutral-500 font-mono">
            {numberToWordsIndian(Math.round(calculations.grandTotal))}
          </div>
        </div>
      </div>

      {/* Bottom Save & Preview Action Section */}
      <div className="bg-white border border-neutral-200 rounded-xs px-5 py-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-neutral-600">
          <span className="font-semibold text-neutral-900">Ready to save?</span>{' '}
          Preview the invoice layout or save it as a draft to the ledger.
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPreview}
            className="px-4 py-2 bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-800 rounded-xs font-mono text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Eye size={14} />
            <span>Preview Invoice</span>
          </button>
          {onSaveDraft && (
            <button
              type="button"
              onClick={onSaveDraft}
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
                  <span>Save Invoice Draft ({formatINR(calculations.grandTotal, false)})</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
