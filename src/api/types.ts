export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

export interface ApiError {
  code: string;
  message: string;
  statusCode?: number;
  providerCode?: string;
  providerStatus?: number;
  providerErrorId?: string;
  providerMessage?: string;
  path?: string;
  timestamp?: string;
  requestId?: string;
  validationMessages?: string[];
}

export interface AuthMembership {
  organization_id: string;
  organization_name: string;
  role_name: string;
}

export interface AuthUserResponse {
  id: string;
  email?: string;
  profile: Record<string, unknown> | null;
  memberships: AuthMembership[];
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface SignupRequest extends AuthCredentials {
  name: string;
}

export interface SupabaseSessionSummary {
  userId: string;
  expiresAt: number | null;
}

export interface SignupResult {
  session: SupabaseSessionSummary | null;
  user: AuthUserResponse | null;
  requiresEmailConfirmation: boolean;
}

export interface UserProfile {
  id?: string;
  user_id?: string;
  display_name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  avatar_url?: string;
  platform_role?: string;
  created_at?: string;
  updated_at?: string;
}

export interface UpdateUserProfileRequest {
  display_name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  avatar_url?: string;
}

export interface VerifyRlsResponse {
  requestedTenantId: string;
  returnedOrgs: unknown[];
}

export interface OrganizationResponse {
  id: string;
  name: string;
  slug: string;
  business_type?: string | null;
  gstin?: string | null;
  trade_name?: string | null;
  pan?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  state_code?: string | null;
  pincode?: string | null;
  gst_status?: string | null;
  taxpayer_type?: string | null;
  business_constitution?: string | null;
  gst_registration_date?: string | null;
  brand_management_enabled?: boolean;
  allow_negative_stock?: boolean;
  credit_notes_enabled?: boolean;
  debit_notes_enabled?: boolean;
  bank_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  branch?: string | null;
  upi_id?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  logo_url?: string | null;
  logo_size?: number | null;
  branding?: {
    logoUrl: string | null;
    showLogoOnDocuments: boolean;
    logoSize?: number;
    updatedAt?: string | null;
  };
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationBrandingResponse {
  id: string | null;
  tenantId: string;
  businessId: string;
  logoUrl: string | null;
  showLogoOnDocuments: boolean;
  logoSize?: number;
  hasLogo: boolean;
  updatedAt: string | null;
}

export interface CreateOrganizationRequest {
  name: string;
  slug: string;
  business_type?: string;
  gstin?: string;
  trade_name?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  state_code?: string;
  pincode?: string;
  gst_status?: string;
  taxpayer_type?: string;
  business_constitution?: string;
  gst_registration_date?: string;
  brand_management_enabled?: boolean;
  allow_negative_stock?: boolean;
  credit_notes_enabled?: boolean;
  debit_notes_enabled?: boolean;
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;
  branch?: string;
  upi_id?: string;
  email?: string;
  phone?: string;
  website?: string;
  logo_url?: string;
}

export interface UpdateOrganizationRequest {
  name?: string;
  slug?: string;
  business_type?: string;
  gstin?: string;
  trade_name?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  state_code?: string;
  pincode?: string;
  gst_status?: string;
  taxpayer_type?: string;
  business_constitution?: string;
  gst_registration_date?: string;
  brand_management_enabled?: boolean;
  allow_negative_stock?: boolean;
  credit_notes_enabled?: boolean;
  debit_notes_enabled?: boolean;
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;
  branch?: string;
  upi_id?: string;
  email?: string;
  phone?: string;
  website?: string;
  logo_url?: string;
}