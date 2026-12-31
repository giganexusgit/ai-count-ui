import React from 'react';
import { InvoiceFormData, InvoiceCalculations, getLineItemDisplay } from '../types';
import { formatDate, numberToWordsIndian } from '../../../utils/formatters';

interface TemplateProps {
  data: InvoiceFormData;
  calculations: InvoiceCalculations;
}

const formatNum = (val: number) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const extractStateNameAndCode = (state?: string, gstin?: string): string => {
  const cleanState = (state || '').trim();
  const gstinCode = (gstin || '').trim().slice(0, 2);
  const parenMatch = cleanState.match(/^(.*?)\s*\((\d{2})\)$/);
  if (parenMatch) {
    return `${parenMatch[1].trim()}, Code : ${parenMatch[2]}`;
  }
  if (cleanState && /^\d{2}$/.test(gstinCode)) {
    return `${cleanState}, Code : ${gstinCode}`;
  }
  return cleanState || (/^\d{2}$/.test(gstinCode) ? `Code : ${gstinCode}` : '—');
};

const formatInrWordsWithPaise = (amount: number): string => {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);
  const stripWrap = (text: string) =>
    text.replace(/^INR\s+/i, '').replace(/\s+Only$/i, '').trim();
  const rupeeWords = stripWrap(numberToWordsIndian(rupees));
  if (paise > 0) {
    return `INR ${rupeeWords} and ${stripWrap(numberToWordsIndian(paise))} paise Only`;
  }
  return `INR ${rupeeWords} Only`;
};

export const ClassicTemplate: React.FC<TemplateProps> = ({ data, calculations }) => {
  const { business, customer, metadata, items } = data;
  const isInterstate = metadata.isInterstate;

  const totalQty = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
  const primaryUnit = (items[0]?.unit || 'nos').toLowerCase();

  const payableWords = numberToWordsIndian(Math.round(calculations.grandTotal));
  const totalTaxAmount = isInterstate
    ? calculations.totalIgst
    : calculations.totalCgst + calculations.totalSgst;
  const taxWords = formatInrWordsWithPaise(totalTaxAmount);

  const sellerAddress = [business.address, business.city, business.pincode]
    .filter(Boolean)
    .join(', ');
  const sellerStateText = extractStateNameAndCode(business.state, business.gstin);

  const shipAddress = [
    customer.shippingAddress || customer.billingAddress,
    customer.city,
    customer.pincode,
  ]
    .filter(Boolean)
    .join(', ');
  const billAddress = [
    customer.billingAddress || customer.shippingAddress,
    customer.city,
    customer.pincode,
  ]
    .filter(Boolean)
    .join(', ');
  const custStateText = extractStateNameAndCode(
    customer.state || customer.placeOfSupply,
    customer.gstin,
  );
  const placeOfSupplyText = (customer.placeOfSupply || customer.state || '—')
    .replace(/\s*\(\d{2}\)$/, '')
    .trim();

  // Group items by HSN/SAC for the tax summary table
  const hsnGroups = Object.values(
    items.reduce<
      Record<
        string,
        {
          hsn: string;
          taxableValue: number;
          cgstRate: number;
          cgstAmt: number;
          sgstRate: number;
          sgstAmt: number;
          igstRate: number;
          igstAmt: number;
          totalTax: number;
        }
      >
    >((acc, item) => {
      const hsnKey = (item.hsn || '—').trim() || '—';
      const rate = Number(item.gstRate) || 0;
      const halfRate = rate / 2;
      if (!acc[hsnKey]) {
        acc[hsnKey] = {
          hsn: hsnKey,
          taxableValue: 0,
          cgstRate: halfRate,
          cgstAmt: 0,
          sgstRate: halfRate,
          sgstAmt: 0,
          igstRate: rate,
          igstAmt: 0,
          totalTax: 0,
        };
      }
      acc[hsnKey].taxableValue += Number(item.amount) || 0;
      acc[hsnKey].cgstAmt += Number(item.cgst) || 0;
      acc[hsnKey].sgstAmt += Number(item.sgst) || 0;
      acc[hsnKey].igstAmt += Number(item.igst) || 0;
      acc[hsnKey].totalTax +=
        (Number(item.cgst) || 0) + (Number(item.sgst) || 0) + (Number(item.igst) || 0);
      return acc;
    }, {}),
  );

  return (
    <div className="invoice-document bg-white text-neutral-900 text-[10px] leading-snug p-5 sm:p-6 font-sans border border-neutral-300 shadow-xs w-full max-w-4xl mx-auto print:max-w-none print:w-full print:p-0 print:border-none print:shadow-none">
      {/* Centered Tally Title */}
      <div className="text-center pb-1.5">
        <div className="text-[13px] font-bold text-neutral-950">Tax Invoice</div>
      </div>

      {/* Main Outer Box */}
      <div className="border border-neutral-800 text-[10px]">
        {/* Header Split: Left = Seller/Consignee/Buyer, Right = Invoice & Dispatch Metadata */}
        <div className="grid grid-cols-12 divide-x divide-neutral-800">
          {/* Left Column (50%) */}
          <div className="col-span-6 divide-y divide-neutral-800">
            {/* User / Business Credentials */}
            <div className="px-2 py-1.5 space-y-0.5">
              <div className="flex items-start gap-2 !items-center">
                {business.showLogoOnDocuments !== false && business.logoUrl && (
                  <img
                    src={business.logoUrl}
                    alt={business.name || 'Company Logo'}
                    style={{ maxHeight: `${business.logoSize ?? 40}px` }}
                    className="w-auto object-contain shrink-0"
                  />
                )}
                <div className="font-bold text-[11px] text-neutral-950 uppercase ">
                  {business.name || 'ORGANIZATION NAME'}
                </div>
              </div>
              {sellerAddress && (
                <div className="text-neutral-900 uppercase whitespace-pre-line break-words">
                  {sellerAddress}
                </div>
              )}
              <div>GSTIN/UIN: {business.gstin || '—'}</div>
              <div>State Name : {sellerStateText}</div>
              {(business.phone || business.email) && (
                <div className="text-[9.5px] text-neutral-700">
                  {[business.phone ? `Ph: ${business.phone}` : '', business.email || '']
                    .filter(Boolean)
                    .join(' • ')}
                </div>
              )}
            </div>

            {/* Consignee (Ship to) */}
            <div className="px-2 py-1.5 space-y-0.5">
              <div className="text-neutral-700">Consignee (Ship to)</div>
              <div className="font-bold text-neutral-950">
                {customer.name || '—'}
              </div>
              {shipAddress && (
                <div className="text-neutral-900 whitespace-pre-line break-words">
                  {shipAddress}
                </div>
              )}
              <div className="grid grid-cols-12">
                <span className="col-span-4">GSTIN/UIN</span>
                <span className="col-span-8">: {customer.gstin || 'UNREGISTERED'}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-4">State Name</span>
                <span className="col-span-8">: {custStateText}</span>
              </div>
            </div>

            {/* Buyer (Bill to) */}
            <div className="px-2 py-1.5 space-y-0.5">
              <div className="text-neutral-700">Buyer (Bill to)</div>
              <div className="font-bold text-neutral-950">
                {customer.name || '—'}
              </div>
              {billAddress && (
                <div className="text-neutral-900 whitespace-pre-line break-words">
                  {billAddress}
                </div>
              )}
              <div className="grid grid-cols-12">
                <span className="col-span-4">GSTIN/UIN</span>
                <span className="col-span-8">: {customer.gstin || 'UNREGISTERED'}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-4">State Name</span>
                <span className="col-span-8">: {custStateText}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-4">Place of Supply</span>
                <span className="col-span-8">: {placeOfSupplyText}</span>
              </div>
            </div>
          </div>

          {/* Right Column (50%) - Tally Metadata Grid */}
          <div className="col-span-6 flex flex-col divide-y divide-neutral-800">
            <div className="grid grid-cols-2 divide-x divide-neutral-800">
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Invoice No.</div>
                <div className="font-bold text-neutral-950 font-mono">
                  {metadata.invoiceNumber || 'DRAFT'}
                </div>
              </div>
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Dated</div>
                <div className="font-bold text-neutral-950">
                  {formatDate(metadata.invoiceDate)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-neutral-800">
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Delivery Note</div>
                <div className="font-medium text-neutral-950">{metadata.doNumber || ''}</div>
              </div>
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Mode/Terms of Payment</div>
                <div className="font-medium text-neutral-950">
                  {metadata.paymentTerms || ''}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-neutral-800">
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Reference No. &amp; Date.</div>
                <div className="font-medium text-neutral-950">
                  {metadata.ewayBillNo
                    ? `${metadata.ewayBillNo}${metadata.ewayBillDate ? ` (${formatDate(metadata.ewayBillDate)})` : ''}`
                    : ''}
                </div>
              </div>
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Other References</div>
                <div className="font-medium text-neutral-950">
                  {metadata.dueDate ? `Due: ${formatDate(metadata.dueDate)}` : ''}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-neutral-800">
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Buyer&apos;s Order No.</div>
                <div className="font-medium text-neutral-950">{metadata.poNumber || ''}</div>
              </div>
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Dated</div>
                <div className="font-medium text-neutral-950"></div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-neutral-800">
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Dispatch Doc No.</div>
                <div className="font-medium text-neutral-950">{metadata.lrNumber || ''}</div>
              </div>
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Delivery Note Date</div>
                <div className="font-medium text-neutral-950"></div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-neutral-800">
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Dispatched through</div>
                <div className="font-medium text-neutral-950">
                  {metadata.transporterName || ''}
                </div>
              </div>
              <div className="px-2 py-1 min-h-[34px]">
                <div className="text-[9.5px] text-neutral-700">Destination</div>
                <div className="font-medium text-neutral-950">
                  {customer.city || placeOfSupplyText || ''}
                </div>
              </div>
            </div>

            <div className="px-2 py-1 flex-1 min-h-[42px]">
              <div className="text-[9.5px] text-neutral-700">Terms of Delivery</div>
              <div className="font-medium text-neutral-950">
                {metadata.vehicleNumber ? `Vehicle No: ${metadata.vehicleNumber}` : ''}
              </div>
            </div>
          </div>
        </div>

        {/* Line Items Table (Tally Style) */}
        <div className="border-t border-neutral-800">
          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr className="border-b border-neutral-800 text-neutral-900">
                <th className="border-r border-neutral-800 px-1 py-1 text-center font-normal w-7">
                  Sl
                  <br />
                  No.
                </th>
                <th className="border-r border-neutral-800 px-1.5 py-1 text-center font-normal">
                  Description of Goods
                </th>
                <th className="border-r border-neutral-800 px-1 py-1 text-center font-normal w-14">
                  HSN/SAC
                </th>
                <th className="border-r border-neutral-800 px-1 py-1 text-center font-normal w-16">
                  Quantity
                </th>
                <th className="border-r border-neutral-800 px-1 py-1 text-center font-normal w-16">
                  Rate
                </th>
                <th className="border-r border-neutral-800 px-1 py-1 text-center font-normal w-11">
                  per
                </th>
                <th className="border-r border-neutral-800 px-1 py-1 text-center font-normal w-14">
                  Disc.
                </th>
                <th className="px-1.5 py-1 text-center font-normal w-20">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const unitLabel = (item.unit || 'nos').toLowerCase();
                const { title, description } = getLineItemDisplay(item, '—');

                return (
                  <tr key={item.id} className="align-top">
                    <td className="border-r border-neutral-800 px-1 pt-1.5 pb-1 text-center">
                      {idx + 1}
                    </td>
                    <td className="border-r border-neutral-800 px-1.5 pt-1.5 pb-1 text-neutral-950">
                      <div className="font-bold">{title}</div>
                      {description && (
                        <div className="font-normal text-[9.5px] text-neutral-700 leading-tight mt-0.5">
                          {description}
                        </div>
                      )}
                    </td>
                    <td className="border-r border-neutral-800 px-1 pt-1.5 pb-1 text-center">
                      {item.hsn || '—'}
                    </td>
                    <td className="border-r border-neutral-800 px-1 pt-1.5 pb-1 text-right font-bold">
                      {formatNum(item.quantity)} {unitLabel}
                    </td>
                    <td className="border-r border-neutral-800 px-1 pt-1.5 pb-1 text-right">
                      {formatNum(item.rate)}
                    </td>
                    <td className="border-r border-neutral-800 px-1 pt-1.5 pb-1 text-center">
                      {unitLabel}
                    </td>
                    <td className="border-r border-neutral-800 px-1 pt-1.5 pb-1 text-right">
                      {(Number(item.discountPct) || 0) > 0
                        ? `${formatNum(((Number(item.quantity) || 0) * (Number(item.rate) || 0) * (Number(item.discountPct) || 0)) / 100)} (${Number(item.discountPct)}%)`
                        : '0.00'}
                    </td>
                    <td className="px-1.5 pt-1.5 pb-1 text-right font-bold">
                      {formatNum(item.amount)}
                    </td>
                  </tr>
                );
              })}

              {/* Tax rows inside the table (CGST/SGST or IGST) */}
              {!isInterstate ? (
                <>
                  <tr>
                    <td className="border-r border-neutral-800 px-1.5 pt-3"></td>
                    <td className="border-r border-neutral-800 px-2 pt-3 text-right font-bold italic">
                      CGST
                    </td>
                    <td className="border-r border-neutral-800 px-1.5 pt-3"></td>
                    <td className="border-r border-neutral-800 px-1.5 pt-3"></td>
                    <td className="border-r border-neutral-800 px-1.5 pt-3"></td>
                    <td className="border-r border-neutral-800 px-1.5 pt-3"></td>
                    <td className="border-r border-neutral-800 px-1.5 pt-3"></td>
                    <td className="px-2 pt-3 text-right font-bold">
                      {formatNum(calculations.totalCgst)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-2 py-0.5 text-right font-bold italic">
                      SGST
                    </td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="px-2 py-0.5 text-right font-bold">
                      {formatNum(calculations.totalSgst)}
                    </td>
                  </tr>
                </>
              ) : (
                <tr>
                  <td className="border-r border-neutral-800 px-1.5 pt-3 pb-0.5"></td>
                  <td className="border-r border-neutral-800 px-2 pt-3 pb-0.5 text-right font-bold italic">
                    IGST
                  </td>
                  <td className="border-r border-neutral-800 px-1.5 pt-3 pb-0.5"></td>
                  <td className="border-r border-neutral-800 px-1.5 pt-3 pb-0.5"></td>
                  <td className="border-r border-neutral-800 px-1.5 pt-3 pb-0.5"></td>
                  <td className="border-r border-neutral-800 px-1.5 pt-3 pb-0.5"></td>
                  <td className="border-r border-neutral-800 px-1.5 pt-3 pb-0.5"></td>
                  <td className="px-2 pt-3 pb-0.5 text-right font-bold">
                    {formatNum(calculations.totalIgst)}
                  </td>
                </tr>
              )}

              {/* Bill-level Discount row if non-zero */}
              {calculations.additionalDiscount > 0 && (
                <tr>
                  <td className="border-r border-neutral-800 px-1 py-0.5"></td>
                  <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right font-bold italic">
                    Less : Discount
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-0.5"></td>
                  <td className="border-r border-neutral-800 px-1 py-0.5"></td>
                  <td className="border-r border-neutral-800 px-1 py-0.5"></td>
                  <td className="border-r border-neutral-800 px-1 py-0.5"></td>
                  <td className="border-r border-neutral-800 px-1 py-0.5 text-right font-bold text-red-700">
                    (-){formatNum(calculations.additionalDiscount)}
                  </td>
                  <td className="px-1.5 py-0.5"></td>
                </tr>
              )}

              {/* Round Off row if non-zero */}
              {Math.abs(calculations.roundOff) > 0 && (
                <tr>
                  <td className="border-r border-neutral-800 px-1.5 pb-2"></td>
                  <td className="border-r border-neutral-800 px-2 pb-2">
                    <div className="flex justify-between">
                      <span className="italic">
                        {calculations.roundOff < 0 ? 'Less :' : 'Add :'}
                      </span>
                      <span className="font-bold italic">RO</span>
                    </div>
                  </td>
                  <td className="border-r border-neutral-800 px-1.5 pb-2"></td>
                  <td className="border-r border-neutral-800 px-1.5 pb-2"></td>
                  <td className="border-r border-neutral-800 px-1.5 pb-2"></td>
                  <td className="border-r border-neutral-800 px-1.5 pb-2"></td>
                  <td className="border-r border-neutral-800 px-1.5 pb-2"></td>
                  <td className="px-2 pb-2 text-right font-bold">
                    {calculations.roundOff < 0
                      ? `(-)${Math.abs(calculations.roundOff).toFixed(2)}`
                      : Math.abs(calculations.roundOff).toFixed(2)}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-neutral-800 text-neutral-950">
                <td className="border-r border-neutral-800 px-1.5 py-1"></td>
                <td className="border-r border-neutral-800 px-2 py-1 text-right">
                  Total
                </td>
                <td className="border-r border-neutral-800 px-1.5 py-1"></td>
                <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-bold whitespace-nowrap">
                  {formatNum(totalQty)} {primaryUnit}
                </td>
                <td className="border-r border-neutral-800 px-1.5 py-1"></td>
                <td className="border-r border-neutral-800 px-1.5 py-1"></td>
                <td className="border-r border-neutral-800 px-1 py-1 text-right font-bold whitespace-nowrap">
                  {formatNum(calculations.itemDiscounts + calculations.additionalDiscount)}
                </td>
                <td className="px-2 py-1 text-right font-bold text-[11px] whitespace-nowrap">
                  ₹ {formatNum(calculations.grandTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Amount Chargeable (in words) */}
        <div className="border-t border-neutral-800 px-2 py-1">
          <div className="flex items-center justify-between text-[9.5px]">
            <span>Amount Chargeable (in words)</span>
            <span className="italic">E. &amp; O.E</span>
          </div>
          <div className="font-bold text-[10.5px] text-neutral-950">{payableWords}</div>
        </div>

        {/* HSN/SAC Tax Summary Table */}
        <div className="border-t border-neutral-800">
          <table className="w-full border-collapse text-[9px]">
            <thead>
              <tr className="border-b border-neutral-800">
                <th rowSpan={2} className="border-r border-neutral-800 px-2 py-1 text-center font-normal">
                  HSN/SAC
                </th>
                <th rowSpan={2} className="border-r border-neutral-800 px-2 py-1 text-right font-normal">
                  Taxable
                  <br />
                  Value
                </th>
                {isInterstate ? (
                  <th colSpan={2} className="border-r border-b border-neutral-800 px-2 py-0.5 text-center font-normal">
                    Integrated Tax
                  </th>
                ) : (
                  <>
                    <th colSpan={2} className="border-r border-b border-neutral-800 px-2 py-0.5 text-center font-normal">
                      CGST
                    </th>
                    <th colSpan={2} className="border-r border-b border-neutral-800 px-2 py-0.5 text-center font-normal">
                      SGST/UTGST
                    </th>
                  </>
                )}
                <th rowSpan={2} className="px-2 py-1 text-right font-normal">
                  Total
                  <br />
                  Tax Amount
                </th>
              </tr>
              <tr className="border-b border-neutral-800">
                {isInterstate ? (
                  <>
                    <th className="border-r border-neutral-800 px-1.5 py-0.5 text-center font-normal">
                      Rate
                    </th>
                    <th className="border-r border-neutral-800 px-1.5 py-0.5 text-right font-normal">
                      Amount
                    </th>
                  </>
                ) : (
                  <>
                    <th className="border-r border-neutral-800 px-1.5 py-0.5 text-center font-normal">
                      Rate
                    </th>
                    <th className="border-r border-neutral-800 px-1.5 py-0.5 text-right font-normal">
                      Amount
                    </th>
                    <th className="border-r border-neutral-800 px-1.5 py-0.5 text-center font-normal">
                      Rate
                    </th>
                    <th className="border-r border-neutral-800 px-1.5 py-0.5 text-right font-normal">
                      Amount
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {hsnGroups.map((grp) => (
                <tr key={grp.hsn} className="border-b border-neutral-300">
                  <td className="border-r border-neutral-800 px-2 py-0.5">{grp.hsn}</td>
                  <td className="border-r border-neutral-800 px-2 py-0.5 text-right">
                    {formatNum(grp.taxableValue)}
                  </td>
                  {isInterstate ? (
                    <>
                      <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                        {grp.igstRate}%
                      </td>
                      <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                        {formatNum(grp.igstAmt)}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                        {grp.cgstRate}%
                      </td>
                      <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                        {formatNum(grp.cgstAmt)}
                      </td>
                      <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                        {grp.sgstRate}%
                      </td>
                      <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                        {formatNum(grp.sgstAmt)}
                      </td>
                    </>
                  )}
                  <td className="px-2 py-0.5 text-right">{formatNum(grp.totalTax)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-neutral-800 font-bold text-neutral-950">
                <td className="border-r border-neutral-800 px-2 py-0.5 text-right">Total</td>
                <td className="border-r border-neutral-800 px-2 py-0.5 text-right">
                  {formatNum(calculations.taxableAmount)}
                </td>
                {isInterstate ? (
                  <>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                      {formatNum(calculations.totalIgst)}
                    </td>
                  </>
                ) : (
                  <>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                      {formatNum(calculations.totalCgst)}
                    </td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5"></td>
                    <td className="border-r border-neutral-800 px-1.5 py-0.5 text-right">
                      {formatNum(calculations.totalSgst)}
                    </td>
                  </>
                )}
                <td className="px-2 py-0.5 text-right">{formatNum(totalTaxAmount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Tax Amount (in words) */}
        <div className="border-t border-neutral-800 px-2 py-1 text-[10px] flex flex-wrap justify-between gap-2">
          <div>
            <span className="text-neutral-800">Tax Amount (in words) : </span>
            <span className="font-bold text-neutral-950">{taxWords}</span>
          </div>
          <div>
            <span className="text-neutral-800">Tax payable on Reverse Charge : </span>
            <span className="font-bold text-neutral-950">
              {metadata.reverseCharge ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        {/* Declaration & Company's Bank Details */}
        <div className="border-t border-neutral-800 grid grid-cols-12 divide-x divide-neutral-800 text-[9.5px]">
          <div className="col-span-6 p-2 flex flex-col justify-between gap-2">
            {data.notes?.trim() && (
              <div>
                <div className="underline text-neutral-800 mb-0.5">Customer Notes / Remarks</div>
                <div className="text-neutral-900 whitespace-pre-line">{data.notes}</div>
              </div>
            )}
            <div>
              <div className="underline text-neutral-800 mb-0.5">Declaration</div>
              <div className="text-neutral-900">
                We declare that this invoice shows the actual price of the goods described and that
                all particulars are true and correct.
              </div>
            </div>
          </div>
          <div className="col-span-6 p-2 space-y-0.5">
            <div className="text-neutral-800">Company&apos;s Bank Details</div>
            <div className="grid grid-cols-12">
              <span className="col-span-5 text-neutral-700 ">A/c Holder&apos;s Name</span>
              <span className="col-span-7 font-bold uppercase">: {business.name || '—'}</span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-5 text-neutral-700">Bank Name</span>
              <span className="col-span-7 font-bold">: {business.bankName || '—'}</span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-5 text-neutral-700">A/c No.</span>
              <span className="col-span-7 font-bold">: {business.accountNumber || '—'}</span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-5 text-neutral-700">Branch &amp; IFS Code</span>
              <span className="col-span-7 font-bold">
                : {[business.branch, business.ifscCode].filter(Boolean).join(' & ') || '—'}
              </span>
            </div>
            {business.upiId && (
              <div className="grid grid-cols-12">
                <span className="col-span-5 text-neutral-700">UPI ID</span>
                <span className="col-span-7 font-bold">: {business.upiId}</span>
              </div>
            )}
          </div>
        </div>

        {/* Signature Row */}
        <div className="border-t border-neutral-800 grid grid-cols-2 divide-x divide-neutral-800 text-[9.5px]">
          <div className="p-2 min-h-[58px] flex flex-col justify-start">
            <div>Customer&apos;s Seal and Signature</div>
          </div>
          <div className="p-2 min-h-[58px] flex flex-col justify-between items-end text-right">
            <div className="font-bold text-neutral-950 uppercase">
              for {business.name || 'ORGANIZATION NAME'}
            </div>
            <div>Authorised Signatory</div>
          </div>
        </div>
      </div>

      {/* Computer Generated Footer */}
      <div className="text-center text-[9.5px] text-neutral-800 pt-1.5">
        This is a Computer Generated Invoice
      </div>
    </div>
  );
};
