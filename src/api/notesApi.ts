import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';

export interface NoteLineItem {
  id?: string;
  productId?: string | null;
  description: string;
  hsn?: string | null;
  unit?: string | null;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxableAmount?: number;
  taxAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  lineTotal?: number;
}

export interface CreditNote {
  id: string;
  organizationId: string;
  customerId: string;
  originalInvoiceId?: string | null;
  originalInvoiceNumber?: string | null;
  noteNumber: string;
  noteDate: string;
  reason: string;
  status: 'DRAFT' | 'FINALIZED' | 'CANCELLED' | string;
  customerNameSnapshot: string;
  customerGstinSnapshot?: string | null;
  taxableAmount: number;
  taxTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  restoreStock: boolean;
  notes?: string | null;
  items: NoteLineItem[];
  createdAt: string;
}

export interface DebitNote {
  id: string;
  organizationId: string;
  vendorId: string;
  originalBillId?: string | null;
  originalBillNumber?: string | null;
  noteNumber: string;
  noteDate: string;
  reason: string;
  status: 'DRAFT' | 'FINALIZED' | 'CANCELLED' | string;
  vendorNameSnapshot: string;
  vendorGstinSnapshot?: string | null;
  taxableAmount: number;
  taxTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  adjustStock: boolean;
  notes?: string | null;
  items: NoteLineItem[];
  createdAt: string;
}

export interface CreateCreditNotePayload {
  customerId: string;
  originalInvoiceId?: string;
  originalInvoiceNumber?: string;
  noteDate: string;
  reason: string;
  restoreStock?: boolean;
  notes?: string;
  items: Array<{
    productId?: string;
    description: string;
    hsn?: string;
    unit?: string;
    quantity: number;
    unitPrice: number;
    taxRate?: number;
  }>;
}

export interface CreateDebitNotePayload {
  vendorId: string;
  originalBillId?: string;
  originalBillNumber?: string;
  noteDate: string;
  reason: string;
  adjustStock?: boolean;
  notes?: string;
  items: Array<{
    productId?: string;
    description: string;
    hsn?: string;
    unit?: string;
    quantity: number;
    unitPrice: number;
    taxRate?: number;
  }>;
}

export const notesApi = {
  async listCreditNotes(): Promise<CreditNote[]> {
    const res = await apiClient.get('/credit-notes');
    return unwrapApiResponse<CreditNote[]>(res.data);
  },
  async createCreditNote(payload: CreateCreditNotePayload): Promise<CreditNote> {
    const res = await apiClient.post('/credit-notes', payload);
    return unwrapApiResponse<CreditNote>(res.data);
  },
  async finalizeCreditNote(id: string): Promise<CreditNote> {
    const res = await apiClient.post(`/credit-notes/${id}/finalize`);
    return unwrapApiResponse<CreditNote>(res.data);
  },
  async deleteCreditNote(id: string): Promise<void> {
    await apiClient.delete(`/credit-notes/${id}`);
  },

  async listDebitNotes(): Promise<DebitNote[]> {
    const res = await apiClient.get('/debit-notes');
    return unwrapApiResponse<DebitNote[]>(res.data);
  },
  async createDebitNote(payload: CreateDebitNotePayload): Promise<DebitNote> {
    const res = await apiClient.post('/debit-notes', payload);
    return unwrapApiResponse<DebitNote>(res.data);
  },
  async finalizeDebitNote(id: string): Promise<DebitNote> {
    const res = await apiClient.post(`/debit-notes/${id}/finalize`);
    return unwrapApiResponse<DebitNote>(res.data);
  },
  async deleteDebitNote(id: string): Promise<void> {
    await apiClient.delete(`/debit-notes/${id}`);
  },
};
