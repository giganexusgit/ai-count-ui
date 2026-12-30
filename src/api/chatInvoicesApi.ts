import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';
import type { Invoice } from './invoicesTypes';

export interface ResolvedItemStatus {
  index: number;
  query: string;
  status: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
  matchedProductId?: string;
  matchedProductName?: string;
  matchedSku?: string;
  currentStock?: number;
  negativeStockWarning?: boolean;
  missingHsnWarning?: boolean;
  qtySource?: 'prompt' | 'existing' | 'default';
  rateValue?: number;
  rateSource?: 'prompt' | 'catalog' | 'existing' | 'missing';
  rateMissing?: boolean;
  gstRate?: number;
  gstSource?: 'prompt' | 'catalog' | 'hsn_suggested' | 'existing';
  gstNeedsConfirmation?: boolean;
  needsConfirmation?: boolean;
  candidates: Array<{
    id: string;
    name: string;
    sku: string | null;
    salePrice: number;
    gstRate: number;
    hsn: string | null;
    currentStock: number;
  }>;
}

export interface ChatInvoiceResolution {
  customerStatus: 'MATCHED' | 'CREATED' | 'AMBIGUOUS' | 'UNRESOLVED';
  customerNeedsConfirmation: boolean;
  customerCandidates: Array<{
    id: string;
    name: string;
    gstin?: string | null;
    state?: string | null;
  }>;
  customerId?: string;
  customerName?: string;
  customerGstin?: string;
  gstinVerified: boolean;
  gstinVerificationNote?: string;
  isInterstate: boolean;
  taxMode: 'IGST' | 'CGST_SGST';
  pendingConfirmationsCount: number;
  turnDiffs: string[];
  items: ResolvedItemStatus[];
}

export interface ChatInvoiceParseResponse {
  threadId: string;
  draftInvoice: Invoice;
  templateId: 'classic' | 'modern' | 'minimal' | 'corporate' | 'compact';
  billDiscount: number;
  billDiscountType: 'AMOUNT' | 'PERCENT';
  resolution: ChatInvoiceResolution;
  warnings: string[];
  assistantMessage: string;
}

export interface UpdateChatDraftPayload {
  customerId?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  invoiceDate?: string;
  dueDate?: string;
  notes?: string;
  additionalDiscount?: number;
  billDiscountType?: 'AMOUNT' | 'PERCENT';
  templateId?: string;
  items?: Array<{
    productId?: string;
    description: string;
    hsn?: string;
    unit?: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
    taxRate?: number;
  }>;
}

export const chatInvoicesApi = {
  async parse(payload: {
    threadId?: string;
    draftInvoiceId?: string;
    text: string;
  }): Promise<ChatInvoiceParseResponse> {
    const res = await apiClient.post('/chat-invoices/parse', payload);
    return unwrapApiResponse<ChatInvoiceParseResponse>(res.data);
  },

  async updateDraft(
    invoiceId: string,
    payload: UpdateChatDraftPayload,
  ): Promise<{
    draftInvoice: Invoice;
    templateId: string;
    billDiscount: number;
    billDiscountType: 'AMOUNT' | 'PERCENT';
    isInterstate: boolean;
    taxMode: 'IGST' | 'CGST_SGST';
  }> {
    const res = await apiClient.patch(`/chat-invoices/drafts/${invoiceId}`, payload);
    return unwrapApiResponse(res.data);
  },

  async finalizeDraft(invoiceId: string, idempotencyKey: string): Promise<Invoice> {
    const res = await apiClient.post(
      `/chat-invoices/drafts/${invoiceId}/finalize`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey } },
    );
    return unwrapApiResponse<Invoice>(res.data);
  },

  async downloadPdf(invoiceId: string, filename = 'invoice.pdf'): Promise<void> {
    const res = await apiClient.get(`/invoices/${invoiceId}/pdf`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
