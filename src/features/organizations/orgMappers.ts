import type { CreateOrganizationRequest, OrganizationResponse } from '../../api/types';
import type { BusinessType, Organization } from '../../types';

const KNOWN_BUSINESS_TYPES: BusinessType[] = [
  'Private Limited',
  'Proprietorship',
  'Partnership',
  'LLP',
  'Public Limited',
  'Individual',
  'Trust',
  'Society',
  'Other',
];

const DEFAULT_FINANCIAL_YEAR = '2026–27';

export const slugifyOrganizationName = (name: string): string => {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `org-${Date.now()}`;
};

export const toBusinessType = (businessType?: string | null): BusinessType => {
  const match = KNOWN_BUSINESS_TYPES.find(
    (type) => type.toLowerCase() === (businessType || '').toLowerCase(),
  );
  return match || 'Other';
};

export const toUiOrganization = (org: OrganizationResponse): Organization => ({
  id: org.id,
  name: org.name,
  tradeName: org.trade_name || '',
  businessType: toBusinessType(org.business_type),
  gstin: org.gstin || '',
  pan: org.pan || '',
  financialYear: DEFAULT_FINANCIAL_YEAR,
  address: org.address || '',
  city: org.city || '',
  state: org.state || '',
  stateCode: org.state_code || '',
  pincode: org.pincode || '',
  gstStatus: org.gst_status || '',
  taxpayerType: org.taxpayer_type || '',
  businessConstitution: org.business_constitution || '',
  gstRegistrationDate: org.gst_registration_date || '',
  brandManagementEnabled: Boolean(org.brand_management_enabled),
  allowNegativeStock: Boolean(org.allow_negative_stock),
  creditNotesEnabled: org.credit_notes_enabled !== false,
  debitNotesEnabled: org.debit_notes_enabled !== false,
  bankName: org.bank_name || '',
  accountNumber: org.account_number || '',
  ifscCode: org.ifsc_code || '',
  branch: org.branch || '',
  upiId: org.upi_id || '',
  email: org.email || '',
  phone: org.phone || '',
  logoUrl: org.branding?.logoUrl || org.logo_url || undefined,
  showLogoOnDocuments: org.branding ? org.branding.showLogoOnDocuments : true,
  logoSize: org.branding?.logoSize ?? org.logo_size ?? 40,
  createdAt: org.created_at,
  userRole: 'Owner',
});

export interface CreateOrganizationFormValues {
  name: string;
  tradeName?: string;
  businessType?: string;
  gstin?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  gstStatus?: string;
  taxpayerType?: string;
  businessConstitution?: string;
  gstRegistrationDate?: string;
  email?: string;
  phone?: string;
}

export const toCreateOrganizationRequest = (
  form: CreateOrganizationFormValues,
): CreateOrganizationRequest => ({
  name: form.name.trim(),
  slug: slugifyOrganizationName(form.name),
  business_type: form.businessType || undefined,
  gstin: form.gstin?.trim() || undefined,
  trade_name: form.tradeName?.trim() || undefined,
  pan: form.pan?.trim() || undefined,
  address: form.address?.trim() || undefined,
  city: form.city?.trim() || undefined,
  state: form.state?.trim() || undefined,
  state_code: form.stateCode?.trim() || undefined,
  pincode: form.pincode?.trim() || undefined,
  gst_status: form.gstStatus?.trim() || undefined,
  taxpayer_type: form.taxpayerType?.trim() || undefined,
  business_constitution: form.businessConstitution?.trim() || undefined,
  gst_registration_date: form.gstRegistrationDate?.trim() || undefined,
  email: form.email?.trim() || undefined,
  phone: form.phone?.trim() || undefined,
});
