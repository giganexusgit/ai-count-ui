import { apiClient } from '../lib/axiosInstance';
import { unwrapApiResponse } from './response';

export interface Brand {
  id: string;
  organizationId: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBrandDto {
  name: string;
  description?: string;
  isActive?: boolean;
}

export type UpdateBrandDto = Partial<CreateBrandDto>;

export const brandsApi = {
  async list(search?: string): Promise<Brand[]> {
    const response = await apiClient.get('/brands', {
      params: search ? { search } : undefined,
    });
    return unwrapApiResponse<Brand[]>(response.data);
  },
  async create(payload: CreateBrandDto): Promise<Brand> {
    const response = await apiClient.post('/brands', payload);
    return unwrapApiResponse<Brand>(response.data);
  },
  async update(id: string, payload: UpdateBrandDto): Promise<Brand> {
    const response = await apiClient.patch(`/brands/${id}`, payload);
    return unwrapApiResponse<Brand>(response.data);
  },
  async remove(id: string): Promise<{ success: boolean }> {
    const response = await apiClient.delete(`/brands/${id}`);
    return unwrapApiResponse<{ success: boolean }>(response.data);
  },
};
