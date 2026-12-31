export type InvoiceTemplateId = 'classic' | 'modern' | 'minimal' | 'corporate';

export interface InvoiceTemplateMeta {
  id: InvoiceTemplateId;
  number: string;
  name: string;
  tagline: string;
  badge: string;
  description: string;
  accentColor: string;
  recommendedFor: string;
}

export interface InvoiceItemForm {
  id: string;
  productId?: string;
  productName?: string;
  productCodeSnapshot?: string;
  materialCodeSnapshot?: string;
  tyreSizeSnapshot?: string;
  patternSnapshot?: string;
  brandSnapshot?: string;
  priceSource?: string;
  priceIncludesGst?: boolean;
  inclusiveBasePrice?: number;
  description: string;
  hsn: string;
  quantity: number;
  unit: string;
  rate: number;
  discountPct: number;
  gstRate: number; // 0, 5, 12, 18, 28
  amount: number; // Taxable line value after discount
  cgst: number;
  sgst: number;
  igst: number;
  total: number; // Line item inclusive of tax
}

export interface InvoiceBusinessDetails {
  name: string;
  tradeName?: string;
  gstin: string;
  pan: string;
  cin?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  email: string;
  phone: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
  upiId?: string;
  logoUrl?: string;
  showLogoOnDocuments?: boolean;
  logoSize?: number;
}

export interface InvoiceCustomerDetails {
  id?: string;
  name: string;
  tradeName?: string;
  gstin: string;
  pan?: string;
  billingAddress: string;
  shippingAddress?: string;
  city: string;
  state: string;
  pincode?: string;
  email?: string;
  phone?: string;
  contactPerson?: string;
  placeOfSupply: string;
}

export interface InvoiceMetadataDetails {
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  poNumber?: string;
  doNumber?: string;
  transporterName?: string;
  vehicleNumber?: string;
  lrNumber?: string;
  shipmentType?: string;
  ewayBillNo?: string;
  ewayBillDate?: string;
  paymentTerms: string;
  reverseCharge: boolean;
  isInterstate: boolean;
}

export interface InvoiceFormData {
  templateId: InvoiceTemplateId;
  business: InvoiceBusinessDetails;
  customer: InvoiceCustomerDetails;
  metadata: InvoiceMetadataDetails;
  items: InvoiceItemForm[];
  additionalDiscount: number;
  additionalDiscountType?: 'AMOUNT' | 'PERCENT';
  shippingCharges: number;
  notes: string;
  termsAndConditions: string;
  authorizedSignatory: string;
  signatoryTitle: string;
}

export interface InvoiceCalculations {
  subtotal: number;
  itemDiscounts: number;
  additionalDiscount: number;
  shippingCharges: number;
  taxableAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalTax: number;
  rawTotal: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
}

/**
 * Resolves the primary title (product name) and optional secondary description
 * for an invoice line item so templates can display both consistently.
 */
export function getLineItemDisplay(
  item: Pick<InvoiceItemForm, 'productName' | 'description'>,
  fallback = 'Untitled Item',
): { title: string; description: string | null } {
  const productName = item.productName?.trim() || '';
  const description = item.description?.trim() || '';

  if (productName && description && productName !== description) {
    return { title: productName, description };
  }
  return { title: productName || description || fallback, description: null };
}
