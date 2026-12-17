import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';
import type {
  Product,
  CreateProductDto,
  UpdateProductDto,
  ProductListResponse,
  DeleteProductResponse,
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
    const limit = 100;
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
};
