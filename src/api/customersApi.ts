import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';
import type {
  Customer,
  CreateCustomerDto,
  UpdateCustomerDto,
  CustomerListResponse,
  DeleteCustomerResponse,
  GstinLookupResponse,
} from './customersTypes';

export const customersApi = {
  async create(payload: CreateCustomerDto): Promise<Customer> {
    const response = await apiClient.post('/customers', payload);
    return unwrapApiResponse<Customer>(response.data);
  },
  async list(params?: { page?: number; limit?: number; search?: string }): Promise<CustomerListResponse> {
    if (params?.page !== undefined || params?.limit !== undefined) {
      const response = await apiClient.get('/customers', { params });
      return unwrapApiResponse<CustomerListResponse>(response.data);
    }
    const all: Customer[] = [];
    let page = 1;
    let total = 0;
    const limit = 100;
    do {
      const response = await apiClient.get('/customers', {
        params: { ...params, page, limit },
      });
      const res = unwrapApiResponse<CustomerListResponse>(response.data);
      total = res.total;
      all.push(...res.data);
      if (res.data.length < limit) break;
      page++;
    } while (all.length < total);
    return { data: all, total, page: 1, limit: all.length || limit };
  },
  async get(id: string): Promise<Customer> {
    const response = await apiClient.get(`/customers/${id}`);
    return unwrapApiResponse<Customer>(response.data);
  },
  async update(id: string, payload: UpdateCustomerDto): Promise<Customer> {
    const response = await apiClient.patch(`/customers/${id}`, payload);
    return unwrapApiResponse<Customer>(response.data);
  },
  async remove(id: string): Promise<DeleteCustomerResponse> {
    const response = await apiClient.delete(`/customers/${id}`);
    return unwrapApiResponse<DeleteCustomerResponse>(response.data);
  },
  async lookupByGstin(gstin: string): Promise<GstinLookupResponse> {
    const response = await apiClient.get(
      `/customers/gstin-lookup/${encodeURIComponent(gstin.trim().toUpperCase())}`,
    );
    return unwrapApiResponse<GstinLookupResponse>(response.data);
  },
};
