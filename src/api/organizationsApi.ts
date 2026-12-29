import { apiClient } from '../lib/axiosInstance';
import { toApiError } from '../lib/apiError';
import { unwrapApiResponse } from './response';
import type { GstinLookupResponse } from './customersTypes';
import type {
  CreateOrganizationRequest,
  OrganizationBrandingResponse,
  OrganizationResponse,
  UpdateOrganizationRequest,
} from './types';

export const organizationsApi = {
  async lookupByGstin(gstin: string): Promise<GstinLookupResponse> {
    try {
      const response = await apiClient.get(
        `/organizations/gstin-lookup/${encodeURIComponent(gstin)}`,
      );
      return unwrapApiResponse<GstinLookupResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async list(): Promise<OrganizationResponse[]> {
    try {
      const response = await apiClient.get('/organizations');
      return unwrapApiResponse<OrganizationResponse[]>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async create(payload: CreateOrganizationRequest): Promise<OrganizationResponse> {
    try {
      const response = await apiClient.post('/organizations', payload);
      return unwrapApiResponse<OrganizationResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async getCurrent(): Promise<OrganizationResponse> {
    try {
      const response = await apiClient.get('/organizations/current');
      return unwrapApiResponse<OrganizationResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async updateCurrent(payload: UpdateOrganizationRequest): Promise<OrganizationResponse> {
    try {
      const response = await apiClient.patch('/organizations/current', payload);
      return unwrapApiResponse<OrganizationResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async getBranding(): Promise<OrganizationBrandingResponse> {
    try {
      const response = await apiClient.get('/organizations/current/branding');
      return unwrapApiResponse<OrganizationBrandingResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async uploadBrandingLogo(
    file: File,
    onUploadProgress?: (pct: number) => void,
  ): Promise<OrganizationBrandingResponse> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await apiClient.post(
        '/organizations/current/branding/logo',
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (evt) => {
            if (onUploadProgress && evt.total) {
              onUploadProgress(Math.round((evt.loaded / evt.total) * 100));
            }
          },
        },
      );
      return unwrapApiResponse<OrganizationBrandingResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async updateBranding(payload: {
    showLogoOnDocuments?: boolean;
    logoSize?: number;
  }): Promise<OrganizationBrandingResponse> {
    try {
      const response = await apiClient.patch('/organizations/current/branding', payload);
      return unwrapApiResponse<OrganizationBrandingResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },

  async deleteBrandingLogo(): Promise<OrganizationBrandingResponse> {
    try {
      const response = await apiClient.delete('/organizations/current/branding/logo');
      return unwrapApiResponse<OrganizationBrandingResponse>(response.data);
    } catch (error) {
      throw toApiError(error);
    }
  },
};
