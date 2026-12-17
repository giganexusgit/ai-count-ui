export interface Customer {
  id: string;
  organizationId: string;
  name: string;
  tradeName?: string;
  gstin?: string;
  pan?: string;
  contactPerson?: string;
  email?: string | null;
  phone?: string | null;
  address: string;
  city: string;
  state: string;
  creditLimit?: number;
  outstandingBalance: number;
  totalSales: number;
  paymentTermsDays: number;
  lastTransactionDate?: string; // ISO string
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CreateCustomerDto {
  name: string;
  tradeName?: string;
  gstin?: string;
  pan?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address: string;
  city: string;
  state: string;
  creditLimit?: number;
  paymentTermsDays: number;
}

export type UpdateCustomerDto = Partial<CreateCustomerDto>;

export interface CustomerListResponse {
  data: Customer[];
  total: number;
  page: number;
  limit: number;
}

export interface DeleteCustomerResponse {
  success: boolean;
}

export interface GstinLookupResponse {
  gstin: string;
  legalName: string;
  tradeName: string;
  pan: string;
  status: string;
  taxpayerType: string;
  businessConstitution: string;
  registrationDate: string;
  cancellationDate: string;
  stateCode: string;
  state: string;
  address: string;
  city: string;
  pincode: string;
  blockStatus: string;
}
