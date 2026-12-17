import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';
import type { Product } from './productsTypes';

export type InventoryMovementType =
  | 'OPENING'
  | 'STOCK_IN'
  | 'STOCK_OUT'
  | 'ADJUSTMENT'
  | 'SALE_INVOICE'
  | 'SALE_RETURN'
  | 'PURCHASE_BILL'
  | 'PURCHASE_RETURN';

export interface InventoryMovement {
  id: string;
  organizationId: string;
  productId: string;
  product?: Product | null;
  movementType: InventoryMovementType;
  quantityChange: number;
  balanceAfter: number;
  referenceType?: string | null;
  referenceId?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface MovementListResponse {
  data: InventoryMovement[];
  total: number;
  page: number;
  limit: number;
}

export interface StockTransactionPayload {
  productId: string;
  quantity: number;
  notes?: string;
  idempotencyKey?: string;
}

export interface StockAdjustmentPayload {
  productId: string;
  targetStock?: number;
  quantityChange?: number;
  notes?: string;
  idempotencyKey?: string;
}

export const inventoryApi = {
  async stockIn(payload: StockTransactionPayload): Promise<InventoryMovement> {
    const response = await apiClient.post('/inventory/stock-in', payload);
    return unwrapApiResponse<InventoryMovement>(response.data);
  },
  async stockOut(payload: StockTransactionPayload): Promise<InventoryMovement> {
    const response = await apiClient.post('/inventory/stock-out', payload);
    return unwrapApiResponse<InventoryMovement>(response.data);
  },
  async adjust(payload: StockAdjustmentPayload): Promise<InventoryMovement> {
    const response = await apiClient.post('/inventory/adjust', payload);
    return unwrapApiResponse<InventoryMovement>(response.data);
  },
  async getMovements(params?: {
    productId?: string;
    movementType?: string;
    page?: number;
    limit?: number;
  }): Promise<MovementListResponse> {
    const response = await apiClient.get('/inventory/movements', { params });
    return unwrapApiResponse<MovementListResponse>(response.data);
  },
  async getLowStock(): Promise<Product[]> {
    const response = await apiClient.get('/inventory/low-stock');
    return unwrapApiResponse<Product[]>(response.data);
  },
};
