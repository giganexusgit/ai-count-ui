import React, { useEffect, useState } from 'react';
import {
  InvoiceFormData,
  InvoiceItemForm,
  InvoiceCalculations,
} from './types';
import { formatINR, numberToWordsIndian } from '../../utils/formatters';
import { useAccounting } from '../../context/AccountingContext';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { fetchProducts } from '../../features/products/productsSlice';
import {
  Plus,
  Trash2,
  Eye,
  ChevronDown,
  ChevronUp,
  User,
  Package,
  Calculator,
} from 'lucide-react';

interface InvoiceEditorProps {
  formData: InvoiceFormData;
  calculations: InvoiceCalculations;
  onChange: (updated: InvoiceFormData) => void;
  currentStep?: number;
  setCurrentStep?: (step: number) => void;
  onPreview: () => void;
}

const GST_RATES = [0, 5, 12, 18, 28];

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

export const InvoiceEditor: React.FC<InvoiceEditorProps> = ({
  formData,
  calculations,
  onChange,
  onPreview,
}) => {
  const { customers, currentOrg } = useAccounting();
  const dispatch = useAppDispatch();
  const products = useAppSelector((state) => state.products.items);
  const activeOrganizationId = useAppSelector(
    (state) => state.organizations.activeOrganizationId,
  );

  const [showMoreOptions, setShowMoreOptions] = useState(false);

  useEffect(() => {
    if (activeOrganizationId) {
      void dispatch(fetchProducts());
    }
  }, [activeOrganizationId, dispatch]);

  const updateMeta = (field: keyof typeof formData.metadata, val: any) => {
    onChange({
      ...formData,
      metadata: { ...formData.metadata, [field]: val },
    });
  };

  const updateBusiness = (field: keyof typeof formData.business, val: string) => {
    onChange({
      ...formData,
      business: { ...formData.business, [field]: val },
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
          gstin: '',
          billingAddress: '',
          shippingAddress: '',
          city: '',
          state: '',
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
        pincode: '',
        email: cust.email || '',
        phone: cust.phone || '',
        contactPerson: cust.contactPerson || '',
        placeOfSupply: cust.state || '',
      },
      metadata: {
        ...formData.metadata,
        isInterstate,
      },
    });
  };

  const recomputeLine = (item: InvoiceItemForm): InvoiceItemForm => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.rate) || 0;
    const discount = Number(item.discountPct) || 0;
    const gstRate = Number(item.gstRate) || 0;

    const gross = qty * rate;
    const taxable = gross - gross * (discount / 100);
    const totalTax = taxable * (gstRate / 100);

    item.amount = Math.round(taxable * 100) / 100;
    if (formData.metadata.isInterstate) {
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

  const updateItem = (index: number, field: keyof InvoiceItemForm, value: any) => {
    const updatedItems = [...formData.items];
    const item = recomputeLine({ ...updatedItems[index], [field]: value });
    updatedItems[index] = item;
    onChange({ ...formData, items: updatedItems });
  };

  const handleSelectProduct = (index: number, productId: string) => {
    const updatedItems = [...formData.items];
    if (!productId) {
      updatedItems[index] = { ...updatedItems[index], productId: undefined };
      onChange({ ...formData, items: updatedItems });
      return;
    }
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    const item = recomputeLine({
      ...updatedItems[index],
      productId: product.id,
      description: product.name,
      hsn: product.hsn || '',
      unit: product.unit || 'Pieces',
      rate: Number(product.salePrice ?? product.rate ?? 0),
      gstRate: Number(product.gstRate ?? updatedItems[index].gstRate ?? 18),
    });
    updatedItems[index] = item;
    onChange({ ...formData, items: updatedItems });
  };

  const addItem = () => {
    const newItem: InvoiceItemForm = {
      id: Date.now().toString(),
      description: '',
      hsn: '',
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
      {/* 1. Customer & Invoice Dates */}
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
              Customer <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.customer.id || ''}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900 font-medium"
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.gstin ? `(${c.gstin})` : ''}
                </option>
              ))}
            </select>
            {formData.customer.id && (
              <div className="mt-1.5 text-[11px] font-mono text-neutral-500 truncate">
                {formData.customer.city ? `${formData.customer.city}, ` : ''}
                {formData.customer.state || 'No state'} ·{' '}
                {formData.metadata.isInterstate ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
              </div>
            )}
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-neutral-700 mb-1">Invoice #</label>
            <input
              type="text"
              value={formData.metadata.invoiceNumber}
              onChange={(e) => updateMeta('invoiceNumber', e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-neutral-700 mb-1">Invoice Date</label>
            <input
              type="date"
              value={formData.metadata.invoiceDate}
              onChange={(e) => updateMeta('invoiceDate', e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block font-semibold text-neutral-700 mb-1">Due Date</label>
            <input
              type="date"
              value={formData.metadata.dueDate}
              onChange={(e) => updateMeta('dueDate', e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono focus:outline-none focus:border-neutral-900"
            />
          </div>
        </div>
      </div>

      {/* 2. Line Items */}
      <div className="bg-white border border-neutral-200 rounded-xs p-5 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 font-mono">
            <Package size={14} />
            <span>2. Line Items</span>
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-mono uppercase text-neutral-500">
                <th className="py-2 pr-2 w-44">Product (Optional)</th>
                <th className="py-2 pr-2">Description *</th>
                <th className="py-2 pr-2 w-20 text-right">Qty</th>
                <th className="py-2 pr-2 w-28 text-right">Rate (₹)</th>
                <th className="py-2 pr-2 w-20 text-right">Disc %</th>
                <th className="py-2 pr-2 w-20 text-right">GST %</th>
                <th className="py-2 pr-2 w-28 text-right">Total</th>
                <th className="py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {formData.items.map((item, idx) => (
                <tr key={item.id} className="align-top">
                  <td className="py-2 pr-2">
                    <select
                      value={item.productId || ''}
                      onChange={(e) => handleSelectProduct(idx, e.target.value)}
                      className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs bg-white focus:outline-none focus:border-neutral-900"
                    >
                      <option value="">Custom item...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      placeholder="Item or service description"
                      value={item.description}
                      onChange={(e) => updateItem(idx, 'description', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, 'quantity', parseFloat(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 border border-neutral-300 rounded-xs font-mono text-right focus:outline-none focus:border-neutral-900"
                    />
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

      {/* 3. Summary & Collapsible Options */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-7 bg-white border border-neutral-200 rounded-xs p-5 shadow-2xs">
          <button
            type="button"
            onClick={() => setShowMoreOptions((prev) => !prev)}
            className="w-full flex items-center justify-between text-xs font-semibold text-neutral-800"
          >
            <span>More Options (Tax Regime, Notes, Terms &amp; Bank Details)</span>
            {showMoreOptions ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showMoreOptions && (
            <div className="mt-4 pt-4 border-t border-neutral-200 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    GST Supply Type
                  </label>
                  <select
                    value={formData.metadata.isInterstate ? 'inter' : 'intra'}
                    onChange={(e) => updateMeta('isInterstate', e.target.value === 'inter')}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xs bg-white"
                  >
                    <option value="intra">Intra-State (CGST + SGST)</option>
                    <option value="inter">Inter-State (IGST)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Place of Supply
                  </label>
                  <input
                    type="text"
                    value={formData.customer.placeOfSupply}
                    onChange={(e) => updateCustomer('placeOfSupply', e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Customer Notes / Remarks
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => onChange({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={formData.business.bankName}
                    onChange={(e) => updateBusiness('bankName', e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Account / IFSC</label>
                  <input
                    type="text"
                    value={formData.business.accountNumber}
                    onChange={(e) => updateBusiness('accountNumber', e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}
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
    </div>
  );
};
