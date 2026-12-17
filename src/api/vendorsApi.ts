import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';
import type { GstinLookupResponse } from './customersTypes';
import type {
  Vendor,
  CreateVendorDto,
  UpdateVendorDto,
  VendorListResponse,
  DeleteVendorResponse,
} from './vendorsTypes';

export const vendorsApi = {
  async create(payload: CreateVendorDto): Promise<Vendor> {
    const response = await apiClient.post('/vendors', payload);
    return unwrapApiResponse<Vendor>(response.data);
  },
  async list(params?: { page?: number; limit?: number; search?: string }): Promise<VendorListResponse> {
    if (params?.page !== undefined || params?.limit !== undefined) {
      const response = await apiClient.get('/vendors', { params });
      return unwrapApiResponse<VendorListResponse>(response.data);
    }
    const all: Vendor[] = [];
    let page = 1;
    let total = 0;
    const limit = 100;
    do {
      const response = await apiClient.get('/vendors', {
        params: { ...params, page, limit },
      });
      const res = unwrapApiResponse<VendorListResponse>(response.data);
      total = res.total;
      all.push(...res.data);
      if (res.data.length < limit) break;
      page++;
    } while (all.length < total);
    return { data: all, total, page: 1, limit: all.length || limit };
  },
  async lookupByGstin(gstin: string): Promise<GstinLookupResponse> {
    const response = await apiClient.get(
      `/vendors/gstin-lookup/${encodeURIComponent(gstin)}`,
    );
    return unwrapApiResponse<GstinLookupResponse>(response.data);
  },
  async get(id: string): Promise<Vendor> {
    const response = await apiClient.get(`/vendors/${id}`);
    return unwrapApiResponse<Vendor>(response.data);
  },
  async update(id: string, payload: UpdateVendorDto): Promise<Vendor> {
    const response = await apiClient.patch(`/vendors/${id}`, payload);
    return unwrapApiResponse<Vendor>(response.data);
  },
  async remove(id: string): Promise<DeleteVendorResponse> {
    const response = await apiClient.delete(`/vendors/${id}`);
    return unwrapApiResponse<DeleteVendorResponse>(response.data);
  },
};
