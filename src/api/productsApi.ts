import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';
import type {
  Product,
  CreateProductDto,
  UpdateProductDto,
  ProductListResponse,
  DeleteProductResponse,
  ProductHistoryResponse,
} from './productsTypes';

export const productsApi = {
  async create(payload: CreateProductDto): Promise<Product> {
    const response = await apiClient.post('/products', payload);
    return unwrapApiResponse<Product>(response.data);
  },
  async list(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    brandId?: string;
    lowStockOnly?: boolean;
  }): Promise<ProductListResponse> {
    if (params?.page !== undefined || params?.limit !== undefined) {
      const response = await apiClient.get('/products', { params });
      return unwrapApiResponse<ProductListResponse>(response.data);
    }
    const all: Product[] = [];
    let page = 1;
    let total = 0;
    const limit = 500;
    do {
      const response = await apiClient.get('/products', {
        params: { ...params, page, limit },
      });
      const res = unwrapApiResponse<ProductListResponse>(response.data);
      total = res.total;
      all.push(...res.data);
      if (res.data.length < limit) break;
      page++;
    } while (all.length < total);
    return { data: all, total, page: 1, limit: all.length || limit };
  },
  async search(q: string, limit = 50, brandName?: string): Promise<ProductListResponse> {
    const response = await apiClient.get('/products/search', {
      params: { q, limit, ...(brandName ? { brandName } : {}) },
    });
    return unwrapApiResponse<ProductListResponse>(response.data);
  },
  async activateMaster(masterProductId: string): Promise<Product> {
    const response = await apiClient.post('/products/activate', {
      masterProductId,
    });
    return unwrapApiResponse<Product>(response.data);
  },
  async getPriceInfo(
    id: string,
    priceSource?: string,
    gstRate?: number,
  ): Promise<{
    productId: string;
    hsn?: string | null;
    priceSource: string;
    rawPrice: number;
    exclusiveRate: number;
    priceIncludesGst: boolean;
    applicableGstRate: number;
    taxConfig?: {
      id: string;
      name: string;
      hsnCode?: string | null;
      productCategory?: string | null;
      rate: number;
      cgstRate: number;
      sgstRate: number;
      igstRate: number;
    } | null;
    rcp: number | null;
    mrp: number | null;
    dealerPrice: number | null;
    salePrice: number;
  }> {
    const response = await apiClient.get(`/products/${id}/price`, {
      params: { priceSource, gstRate },
    });
    return unwrapApiResponse(response.data);
  },
  async get(id: string): Promise<Product> {
    const response = await apiClient.get(`/products/${id}`);
    return unwrapApiResponse<Product>(response.data);
  },
  async update(id: string, payload: UpdateProductDto): Promise<Product> {
    const response = await apiClient.patch(`/products/${id}`, payload);
    return unwrapApiResponse<Product>(response.data);
  },
  async delete(id: string): Promise<DeleteProductResponse> {
    const response = await apiClient.delete(`/products/${id}`);
    return unwrapApiResponse<DeleteProductResponse>(response.data);
  },
  async getHistoryByCode(code: string): Promise<ProductHistoryResponse> {
    const response = await apiClient.get('/products/history/by-code', {
      params: { code },
    });
    return unwrapApiResponse<ProductHistoryResponse>(response.data);
  },
};
