import React from 'react';
import { InvoiceFormData, InvoiceCalculations } from '../types';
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

export const ClassicTemplate: React.FC<TemplateProps> = ({ data, calculations }) => {
  const { business, customer, metadata, items } = data;
  const isInterstate = metadata.isInterstate;

  const totalQty = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
  const totalGross = items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.rate) || 0),
    0,
  );

  const invoiceWords = numberToWordsIndian(Math.round(calculations.rawTotal));
  const roundOffAbs = Math.abs(calculations.roundOff);
  const roundOffWords =
    roundOffAbs > 0 ? numberToWordsIndian(roundOffAbs) : 'Zero';
  const payableWords = numberToWordsIndian(Math.round(calculations.grandTotal));

  return (
    <div className="invoice-document bg-white text-neutral-900 text-[10px] leading-snug p-5 sm:p-6 font-sans border border-neutral-300 shadow-xs w-full max-w-4xl mx-auto print:max-w-none print:w-full print:p-0 print:border-none print:shadow-none">
      {/* Top Banner */}
      <div className="grid grid-cols-12 items-center border-b border-neutral-800 pb-2 mb-1.5">
        <div className="col-span-3 text-[10px] font-semibold text-neutral-700">
          Original for Recipient
        </div>
        <div className="col-span-6 text-center">
          <div className="text-sm font-bold uppercase tracking-wider text-neutral-950">
            TAX INVOICE
          </div>
          <div className="text-[10px] text-neutral-700">
            Tax Invoice under Rule 46 of CGST Rules 2017
          </div>
        </div>
        <div className="col-span-3 flex justify-end">
          <img
            src="/logo.png"
            alt="Logo"
            className="h-9 w-auto object-contain shrink-0"
          />
        </div>
      </div>

      {/* Supplier Bar */}
      <div className="border border-neutral-800 text-[10px]">
        <div className="px-2.5 py-1.5 border-b border-neutral-800 bg-neutral-50">
          <span className="font-bold uppercase text-neutral-950">
            {business.name || 'ORGANIZATION NAME'}
          </span>
          {(business.address || business.city || business.state || business.pincode) && (
            <span className="text-neutral-800">
              {' '}
              —{' '}
              {[business.address, business.city, business.state, business.pincode]
                .filter(Boolean)
                .join(', ')}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 divide-x divide-neutral-800">
          <div className="px-2.5 py-1">
            <span className="font-semibold">GSTIN No.: </span>
            <span className="font-mono">{business.gstin || '—'}</span>
          </div>
          <div className="px-2.5 py-1">
            <span className="font-semibold">PAN No.: </span>
            <span className="font-mono">{business.pan || '—'}</span>
          </div>
          <div className="px-2.5 py-1">
            <span className="font-semibold">CIN No.: </span>
            <span className="font-mono">{business.cin || '—'}</span>
          </div>
          <div className="px-2.5 py-1">
            <span className="font-semibold">State Code: </span>
            <span className="font-mono uppercase">{business.state || '—'}</span>
          </div>
        </div>
      </div>

      {/* Order / Dispatch & Invoice Metadata Grid */}
      <div className="border-x border-b border-neutral-800 grid grid-cols-2 divide-x divide-neutral-800 text-[10px]">
        <div className="px-2.5 py-1.5 space-y-0.5">
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">PO/SO Number</span>
            <span className="col-span-7 font-mono">: {metadata.poNumber || '—'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">DO Number</span>
            <span className="col-span-7 font-mono">: {metadata.doNumber || '—'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">Transporter Name</span>
            <span className="col-span-7">: {metadata.transporterName || '—'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">Vehicle Number</span>
            <span className="col-span-7 font-mono">: {metadata.vehicleNumber || '—'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">Payment Terms</span>
            <span className="col-span-7">: {metadata.paymentTerms || 'Net 30 Days'}</span>
          </div>
        </div>

        <div className="px-2.5 py-1.5 space-y-0.5">
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">Invoice Number</span>
            <span className="col-span-7 font-mono font-bold">
              : {metadata.invoiceNumber || 'DRAFT'}
            </span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">Invoice Date</span>
            <span className="col-span-7 font-mono">: {formatDate(metadata.invoiceDate)}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">Due Date</span>
            <span className="col-span-7 font-mono">: {formatDate(metadata.dueDate)}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">LR / RR / GC No.</span>
            <span className="col-span-7 font-mono">: {metadata.lrNumber || '—'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5 text-neutral-700">E-Way Bill No. / Date</span>
            <span className="col-span-7 font-mono">
              : {metadata.ewayBillNo || '—'}
              {metadata.ewayBillDate ? ` (${formatDate(metadata.ewayBillDate)})` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Receiver (Billed To) & Receiver (Place of Supply) */}
      <div className="border-x border-b border-neutral-800 grid grid-cols-2 divide-x divide-neutral-800 text-[10px]">
        <div className="px-2.5 py-1.5 space-y-0.5">
          <div className="font-bold text-neutral-950 mb-0.5">
            Details of Receiver (Billed to)
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">Name</span>
            <span className="col-span-8 font-semibold uppercase">
              : {customer.name || '—'}
            </span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">Address</span>
            <span className="col-span-8">
              :{' '}
              {[customer.billingAddress, customer.city, customer.pincode]
                .filter(Boolean)
                .join(', ') || '—'}
            </span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">State &amp; Code</span>
            <span className="col-span-8 uppercase">: {customer.state || '—'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">GSTIN</span>
            <span className="col-span-8 font-mono">: {customer.gstin || 'UNREGISTERED'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">PAN No.</span>
            <span className="col-span-8 font-mono">: {customer.pan || '—'}</span>
          </div>
        </div>

        <div className="px-2.5 py-1.5 space-y-0.5">
          <div className="font-bold text-neutral-950 mb-0.5">
            Details of the Receiver (Place of Supply)
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">Name</span>
            <span className="col-span-8 font-semibold uppercase">
              : {customer.name || '—'}
            </span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">Address</span>
            <span className="col-span-8">
              :{' '}
              {[
                customer.shippingAddress || customer.billingAddress,
                customer.city,
                customer.pincode,
              ]
                .filter(Boolean)
                .join(', ') || '—'}
            </span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">State &amp; Code</span>
            <span className="col-span-8 uppercase">
              : {customer.placeOfSupply || customer.state || '—'}
            </span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">GSTIN</span>
            <span className="col-span-8 font-mono">: {customer.gstin || 'UNREGISTERED'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-4 text-neutral-700">PAN No.</span>
            <span className="col-span-8 font-mono">: {customer.pan || '—'}</span>
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="border-x border-b border-neutral-800 overflow-x-auto">
        <table className="w-full border-collapse text-[9px] leading-tight">
          <thead>
            <tr className="bg-neutral-100 border-b border-neutral-800 font-bold text-neutral-900">
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-center w-6">
                Sr.
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1.5 py-1 text-left min-w-[145px]">
                Material &amp; Description
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-center whitespace-nowrap">
                HSN
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-right whitespace-nowrap">
                Qty
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-center whitespace-nowrap">
                Unit
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-right">
                Unit Price
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-right">
                Total
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-right">
                Disc.
              </th>
              <th rowSpan={2} className="border-r border-neutral-800 px-1 py-1 text-right">
                Taxable Value
              </th>
              {isInterstate ? (
                <th colSpan={2} className="border-r border-b border-neutral-800 px-1 py-0.5 text-center">
                  IGST
                </th>
              ) : (
                <>
                  <th colSpan={2} className="border-r border-b border-neutral-800 px-1 py-0.5 text-center">
                    CGST
                  </th>
                  <th colSpan={2} className="border-r border-b border-neutral-800 px-1 py-0.5 text-center">
                    SGST
                  </th>
                </>
              )}
              <th colSpan={2} className="border-b border-neutral-800 px-1 py-0.5 text-center">
                TOTAL
              </th>
            </tr>
            <tr className="bg-neutral-100 border-b border-neutral-800 font-semibold text-neutral-800">
              {isInterstate ? (
                <>
                  <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Rate%</th>
                  <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Amt.</th>
                </>
              ) : (
                <>
                  <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Rate%</th>
                  <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Amt.</th>
                  <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Rate%</th>
                  <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Amt.</th>
                </>
              )}
              <th className="border-r border-neutral-800 px-1 py-0.5 text-right whitespace-nowrap">Rate%</th>
              <th className="px-1 py-0.5 text-right whitespace-nowrap">Amt.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-300">
            {items.map((item, idx) => {
              const gross = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
              const discAmt = gross * ((Number(item.discountPct) || 0) / 100);
              const halfRate = (Number(item.gstRate) || 0) / 2;

              return (
                <tr key={item.id} className="align-top">
                  <td className="border-r border-neutral-800 px-1 py-1 text-center font-mono">
                    {idx + 1}
                  </td>
                  <td className="border-r border-neutral-800 px-1.5 py-1 font-medium text-neutral-950 min-w-[145px]">
                    {item.productName && item.description && item.description !== item.productName
                      ? `${item.productName} (${item.description})`
                      : item.description || item.productName || '—'}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-center font-mono whitespace-nowrap">
                    {item.hsn || '—'}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono whitespace-nowrap">
                    {formatNum(item.quantity)}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-center font-mono whitespace-nowrap">
                    {item.unit || 'PCS'}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono whitespace-nowrap">
                    {formatNum(item.rate)}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono whitespace-nowrap">
                    {formatNum(gross)}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono whitespace-nowrap">
                    {formatNum(discAmt)}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono whitespace-nowrap">
                    {formatNum(item.amount)}
                  </td>
                  {isInterstate ? (
                    <>
                      <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                        {formatNum(item.gstRate)}
                      </td>
                      <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                        {formatNum(item.igst)}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                        {formatNum(halfRate)}
                      </td>
                      <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                        {formatNum(item.cgst)}
                      </td>
                      <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                        {formatNum(halfRate)}
                      </td>
                      <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                        {formatNum(item.sgst)}
                      </td>
                    </>
                  )}
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                    {formatNum(item.gstRate)}
                  </td>
                  <td className="px-1.5 py-1 text-right font-mono font-semibold text-neutral-950">
                    {formatNum(item.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-neutral-800 bg-neutral-50 font-bold text-neutral-950">
              <td colSpan={3} className="border-r border-neutral-800 px-2 py-1">
                Total
              </td>
              <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono">
                {formatNum(totalQty)}
              </td>
              <td className="border-r border-neutral-800 px-1.5 py-1"></td>
              <td className="border-r border-neutral-800 px-1.5 py-1"></td>
              <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono">
                {formatNum(totalGross)}
              </td>
              <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono">
                {formatNum(calculations.itemDiscounts)}
              </td>
              <td className="border-r border-neutral-800 px-1.5 py-1 text-right font-mono">
                {formatNum(calculations.taxableAmount)}
              </td>
              {isInterstate ? (
                <>
                  <td className="border-r border-neutral-800 px-1 py-1"></td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                    {formatNum(calculations.totalIgst)}
                  </td>
                </>
              ) : (
                <>
                  <td className="border-r border-neutral-800 px-1 py-1"></td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                    {formatNum(calculations.totalCgst)}
                  </td>
                  <td className="border-r border-neutral-800 px-1 py-1"></td>
                  <td className="border-r border-neutral-800 px-1 py-1 text-right font-mono">
                    {formatNum(calculations.totalSgst)}
                  </td>
                </>
              )}
              <td className="border-r border-neutral-800 px-1 py-1"></td>
              <td className="px-1.5 py-1 text-right font-mono">
                {formatNum(calculations.rawTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Invoice Value & Amount Payable (In Figure & In Words) */}
      <div className="border-x border-b border-neutral-800 text-[10px]">
        <div className="grid grid-cols-12 bg-neutral-100 border-b border-neutral-800 font-bold text-neutral-900">
          <div className="col-span-3 border-r border-neutral-800 px-2 py-1"></div>
          <div className="col-span-2 border-r border-neutral-800 px-2 py-1 text-right">
            In Figure (INR)
          </div>
          <div className="col-span-7 px-2 py-1 text-center">In Words</div>
        </div>
        <div className="grid grid-cols-12 border-b border-neutral-300">
          <div className="col-span-3 border-r border-neutral-800 px-2 py-1 font-semibold">
            Total Invoice Value
          </div>
          <div className="col-span-2 border-r border-neutral-800 px-2 py-1 text-right font-mono font-semibold">
            {formatNum(calculations.rawTotal)}
          </div>
          <div className="col-span-7 px-2 py-1">{invoiceWords}</div>
        </div>
        {calculations.additionalDiscount > 0 && (
          <div className="grid grid-cols-12 border-b border-neutral-300 text-emerald-800">
            <div className="col-span-3 border-r border-neutral-800 px-2 py-1">
              Bill Discount
            </div>
            <div className="col-span-2 border-r border-neutral-800 px-2 py-1 text-right font-mono">
              -{formatNum(calculations.additionalDiscount)}
            </div>
            <div className="col-span-7 px-2 py-1">Optional bill-level discount applied</div>
          </div>
        )}
        <div className="grid grid-cols-12 border-b border-neutral-300">
          <div className="col-span-3 border-r border-neutral-800 px-2 py-1">
            Rounded off
          </div>
          <div className="col-span-2 border-r border-neutral-800 px-2 py-1 text-right font-mono">
            {calculations.roundOff.toFixed(2)}
          </div>
          <div className="col-span-7 px-2 py-1">{roundOffWords}</div>
        </div>
        <div className="grid grid-cols-12 bg-neutral-50 font-bold text-neutral-950">
          <div className="col-span-3 border-r border-neutral-800 px-2 py-1.5">
            Amount Payable
          </div>
          <div className="col-span-2 border-r border-neutral-800 px-2 py-1.5 text-right font-mono">
            {formatNum(calculations.grandTotal)}
          </div>
          <div className="col-span-7 px-2 py-1.5">{payableWords}</div>
        </div>
      </div>

      {/* Reverse Charge & Bank Remittance */}
      <div className="border-x border-b border-neutral-800 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] bg-neutral-50">
        <div>
          <span className="font-semibold">Amount of Tax subject to Reverse charges: </span>
          <span className="font-mono font-bold">
            [{metadata.reverseCharge ? 'YES' : 'NO'}]
          </span>
        </div>
        {(business.bankName || business.accountNumber || business.ifscCode) && (
          <div className="font-mono text-[9.5px] text-neutral-800">
            Bank: <strong>{business.bankName}</strong> · A/C:{' '}
            <strong>{business.accountNumber}</strong> · IFSC:{' '}
            <strong>{business.ifscCode}</strong>
            {business.upiId ? ` · UPI: ${business.upiId}` : ''}
          </div>
        )}
      </div>

      {/* Receiver Sign-off & Authorised Signatory */}
      <div className="border-x border-b border-neutral-800 grid grid-cols-2 divide-x divide-neutral-800 text-[10px]">
        <div className="p-2.5 flex flex-col justify-between min-h-[95px]">
          <div>
            <div className="font-semibold">
              Received the above mentioned goods in good condition
            </div>
            <div className="text-neutral-600 mt-1">Date &amp; Time :</div>
          </div>
          <div className="pt-4 font-semibold text-neutral-700">
            Customer Signature &amp; Stamp
          </div>
        </div>
        <div className="p-2.5 flex flex-col justify-between items-end min-h-[95px] text-right">
          <div className="font-bold uppercase text-neutral-950">
            For {business.name || 'ORGANIZATION NAME'}
          </div>
          <div className="pt-4">
            <div className="font-semibold text-neutral-900">
              {data.authorizedSignatory || 'Authorised Signatory'}
            </div>
            <div className="text-[9px] text-neutral-500">(Authorised Signatory)</div>
          </div>
        </div>
      </div>

      {/* Declaration & Footer */}
      <div className="border-x border-b border-neutral-800 px-2.5 py-1.5 text-[9px] text-neutral-700 space-y-0.5">
        <div className="flex justify-between gap-2">
          <span>
            <strong>Declaration:</strong> We hereby certify that the invoice shows the actual price of
            the goods/services described and that all particulars are true and correct.
          </span>
          <span className="font-bold shrink-0">E.&amp;O.E.</span>
        </div>
        {data.notes && <div>Notes: {data.notes}</div>}
        <div className="pt-1 border-t border-neutral-300 flex flex-wrap justify-between gap-2 text-neutral-600 font-mono">
          <span>
            {[business.address, business.city, business.state, business.pincode]
              .filter(Boolean)
              .join(', ')}
          </span>
          <span>
            {business.phone ? `Ph: ${business.phone}` : ''}{' '}
            {business.email ? `• Email: ${business.email}` : ''}
          </span>
        </div>
      </div>
    </div>
  );
};
