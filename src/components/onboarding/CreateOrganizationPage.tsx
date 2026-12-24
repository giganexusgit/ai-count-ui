import React, { useState } from 'react';
import {
  Building2,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Search,
  Sparkles,
  X,
  LogOut,
} from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { useAppDispatch } from '../../app/hooks';
import { logout } from '../../features/auth/authSlice';
import { organizationsApi } from '../../api/organizationsApi';
import { toApiError } from '../../lib/apiError';
import { BusinessType } from '../../types';
import { validateGSTIN } from '../../utils/formatters';

interface CreateOrganizationPageProps {
  navigate: (route: string) => void;
}

const BUSINESS_TYPES: BusinessType[] = [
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

const mapConstitutionToBusinessType = (constitution: string): BusinessType | null => {
  const c = constitution.toLowerCase();
  if (!c) return null;
  if (c.includes('private limited')) return 'Private Limited';
  if (c.includes('public limited')) return 'Public Limited';
  if (c.includes('limited liability partnership') || c.includes('llp')) return 'LLP';
  if (c.includes('proprietor')) return 'Proprietorship';
  if (c.includes('partnership')) return 'Partnership';
  if (c.includes('trust')) return 'Trust';
  if (c.includes('society')) return 'Society';
  if (c.includes('individual')) return 'Individual';
  return 'Other';
};

export const CreateOrganizationPage: React.FC<CreateOrganizationPageProps> = ({ navigate }) => {
  const dispatch = useAppDispatch();
  const { createOrganization, currentUser, organizations } = useAccounting();

  // GSTIN lookup & minimal identity fields
  const [gstin, setGstin] = useState('');
  const [name, setName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('Private Limited');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState('');

  // Auto-filled / optional details
  const [pan, setPan] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [stateCode, setStateCode] = useState('');
  const [pincode, setPincode] = useState('');
  const [gstStatus, setGstStatus] = useState('');
  const [taxpayerType, setTaxpayerType] = useState('');
  const [businessConstitution, setBusinessConstitution] = useState('');
  const [gstRegistrationDate, setGstRegistrationDate] = useState('');
  const [showAdditional, setShowAdditional] = useState(false);

  const [fetchingGst, setFetchingGst] = useState(false);
  const [gstFetchNotice, setGstFetchNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const gstinValidation = validateGSTIN(gstin);

  const handleGstinChange = (raw: string) => {
    const val = raw.toUpperCase().replace(/\s/g, '');
    setGstin(val);
    setGstFetchNotice('');
    if (val.length >= 12) {
      setPan(val.substring(2, 12));
    }
  };

  const handleFetchGstin = async () => {
    if (fetchingGst) return;
    const cleanGstin = gstin.trim().toUpperCase();
    const validation = validateGSTIN(cleanGstin);
    if (!validation.isValid) {
      setError(validation.message);
      return;
    }

    setFetchingGst(true);
    setError('');
    setGstFetchNotice('');
    try {
      const result = await organizationsApi.lookupByGstin(cleanGstin);
      const mappedType = mapConstitutionToBusinessType(result.businessConstitution || '');
      const stateValue =
        result.state && result.stateCode
          ? `${result.state} (${result.stateCode})`
          : result.state || result.stateCode;

      if (result.legalName) setName(result.legalName);
      if (result.tradeName) setTradeName(result.tradeName);
      if (mappedType) setBusinessType(mappedType);
      if (result.gstin) setGstin(result.gstin);
      if (result.pan) setPan(result.pan);
      if (result.address) setAddress(result.address);
      if (result.city) setCity(result.city);
      if (stateValue) setState(stateValue);
      if (result.stateCode) setStateCode(result.stateCode);
      if (result.pincode) setPincode(result.pincode);
      if (result.status) setGstStatus(result.status);
      if (result.taxpayerType) setTaxpayerType(result.taxpayerType);
      if (result.businessConstitution) setBusinessConstitution(result.businessConstitution);
      if (result.registrationDate) setGstRegistrationDate(result.registrationDate);

      const summary = [
        result.legalName,
        result.businessConstitution,
        result.state,
        result.status ? `Status: ${result.status}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      setGstFetchNotice(
        summary
          ? `Business details fetched (${summary}).`
          : 'Business details fetched from GST portal.',
      );
      setShowAdditional(true);
    } catch (err) {
      setError(toApiError(err).message || 'Unable to fetch business details from GSTIN.');
    } finally {
      setFetchingGst(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Please provide the legal business entity name.');
      return;
    }
    if (gstin.trim() && !gstinValidation.isValid) {
      setError('Invalid GSTIN format. Enter a valid 15-character GSTIN or leave it blank.');
      return;
    }

    setLoading(true);
    try {
      await createOrganization({
        name: name.toUpperCase().trim(),
        tradeName: tradeName.trim() || undefined,
        businessType,
        financialYear: '2026–27',
        gstin: gstin.trim() ? gstin.toUpperCase().trim() : undefined,
        pan: pan.trim() ? pan.toUpperCase().trim() : undefined,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        stateCode: stateCode.trim() || undefined,
        pincode: pincode.trim() || undefined,
        gstStatus: gstStatus.trim() || undefined,
        taxpayerType: taxpayerType.trim() || undefined,
        businessConstitution: businessConstitution.trim() || undefined,
        gstRegistrationDate: gstRegistrationDate.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      navigate('/dashboard');
    } catch (err: any) {
      const apiMessage = err?.message || err?.providerMessage;
      setError(apiMessage || 'An error occurred while creating your business workspace.');
      setLoading(false);
    }
  };

  const hasExistingOrgs = organizations && organizations.length > 0;

  return (
    <div className="min-h-screen bg-neutral-100 flex flex-col justify-between py-8 px-4 sm:px-6 font-sans">
      {/* Header Bar */}
      <div className="max-w-2xl mx-auto w-full flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="AICounts"
            className="h-10 w-auto object-contain shrink-0"
          />
          <div className="border-l border-neutral-300 pl-3">
            <div className="text-[11px] font-bold tracking-wider text-neutral-900 uppercase font-mono">
              Enterprise Multi-Tenant
            </div>
            <div className="text-[10px] text-neutral-500 font-mono">
              Business Registration &amp; Setup
            </div>
          </div>
        </div>

        {hasExistingOrgs ? (
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="text-xs text-neutral-600 hover:text-neutral-950 font-medium px-3 py-1.5 border border-neutral-300 rounded-xs bg-white hover:bg-neutral-50 transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <X size={13} />
            <span>Cancel &amp; Return to Workspace</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              void dispatch(logout());
              navigate('/login');
            }}
            className="text-xs text-neutral-600 hover:text-neutral-950 font-medium px-3 py-1.5 border border-neutral-300 rounded-xs bg-white hover:bg-neutral-50 transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <LogOut size={13} />
            <span>Sign Out</span>
          </button>
        )}
      </div>

      {/* Main Card */}
      <div className="max-w-2xl mx-auto w-full bg-white border border-neutral-300 p-6 sm:p-8 rounded-xs shadow-2xs">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="border-b border-neutral-200 pb-3">
            <h2 className="text-lg font-bold text-neutral-950 tracking-tight flex items-center gap-2">
              <Building2 size={20} className="text-neutral-800" />
              <span>Entity Identity &amp; Business Constitution</span>
            </h2>
            <p className="text-xs text-neutral-600 mt-1">
              Enter your GSTIN to auto-fill business details in seconds, or fill in the basic details below.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xs flex items-center gap-2.5">
              <AlertCircle size={16} className="text-red-600 shrink-0" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          {gstFetchNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-xs flex items-center gap-2.5">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span className="font-medium">{gstFetchNotice}</span>
            </div>
          )}

          {/* Quick GSTIN Auto-Fetch */}
          <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-xs space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="onboarding-gstin"
                className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5"
              >
                <Sparkles size={13} className="text-neutral-700" />
                <span>GSTIN Auto-Fetch (Optional)</span>
              </label>
              {gstin && (
                <span
                  className={`text-[11px] font-mono font-medium ${
                    gstinValidation.isValid ? 'text-emerald-700 font-bold' : 'text-amber-700'
                  }`}
                >
                  {gstinValidation.message}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="onboarding-gstin"
                type="text"
                maxLength={15}
                value={gstin}
                onChange={(e) => handleGstinChange(e.target.value)}
                placeholder="Enter 15-digit GSTIN (e.g. 27AABCT9981F1Z2)"
                className="flex-1 text-xs px-3.5 py-2.5 border border-neutral-300 rounded-xs font-mono uppercase font-semibold bg-white focus:outline-none focus:border-neutral-900"
              />
              <button
                type="button"
                id="btn-fetch-gstin"
                onClick={handleFetchGstin}
                disabled={fetchingGst || !gstin.trim()}
                className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-300 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xs transition-colors flex items-center justify-center gap-1.5 shrink-0"
              >
                {fetchingGst ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <Search size={14} />
                    <span>Fetch Details</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[10px] text-neutral-500">
              Leave blank if unregistered. Fetching automatically populates legal name, constitution, PAN, and registered address.
            </p>
          </div>

          {/* Core Minimal Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label
                htmlFor="new-business-legal-name"
                className="block text-xs font-semibold text-neutral-800 mb-1"
              >
                Legal Entity / Organization Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                id="new-business-legal-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. BHARAT PRECISION ENGINEERING PVT LTD"
                className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 font-mono uppercase font-medium bg-neutral-50/50 focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="new-business-constitution"
                className="block text-xs font-semibold text-neutral-800 mb-1"
              >
                Business Constitution Type <span className="text-red-500">*</span>
              </label>
              <select
                id="new-business-constitution"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-white"
              >
                {BUSINESS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-business-email"
                className="block text-xs font-semibold text-neutral-800 mb-1"
              >
                Official Accounts Email
              </label>
              <input
                id="new-business-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accounts@business.in"
                className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-neutral-50/50 focus:bg-white font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="new-business-phone"
                className="block text-xs font-semibold text-neutral-800 mb-1"
              >
                Contact Phone (Optional)
              </label>
              <input
                id="new-business-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98200 12345"
                className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-neutral-50/50 focus:bg-white font-mono"
              />
            </div>
          </div>

          {/* Collapsible Auto-filled / Optional Details */}
          <div className="border-t border-neutral-200 pt-3">
            <button
              type="button"
              onClick={() => setShowAdditional((prev) => !prev)}
              className="text-xs font-medium text-neutral-700 hover:text-neutral-950 flex items-center gap-1.5"
            >
              {showAdditional ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>
                {showAdditional
                  ? 'Hide Trade Name, PAN & Registered Address'
                  : 'Add / Review Trade Name, PAN & Registered Address (Optional)'}
              </span>
            </button>

            {showAdditional && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    Trade / Brand Name
                  </label>
                  <input
                    type="text"
                    value={tradeName}
                    onChange={(e) => setTradeName(e.target.value)}
                    placeholder="Trade name (if different)"
                    className="w-full text-xs px-3.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-neutral-50/50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    PAN
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={pan}
                    onChange={(e) => setPan(e.target.value.toUpperCase().replace(/\s/g, ''))}
                    placeholder="AAACN1234F"
                    className="w-full text-xs px-3.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 font-mono uppercase bg-neutral-50/50 focus:bg-white"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    Registered Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, Building / Area"
                    className="w-full text-xs px-3.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-neutral-50/50 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="w-full text-xs px-3.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-neutral-50/50 focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-800 mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      placeholder="State"
                      className="w-full text-xs px-3.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 bg-neutral-50/50 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-800 mb-1">
                      Pincode
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="400001"
                      className="w-full text-xs px-3.5 py-2 border border-neutral-300 rounded-xs focus:outline-none focus:border-neutral-900 font-mono bg-neutral-50/50 focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-neutral-200 flex justify-end">
            <button
              type="submit"
              id="btn-create-organization"
              disabled={loading}
              className="bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-400 text-white text-xs font-semibold px-6 py-2.5 rounded-xs transition-colors flex items-center gap-2 shadow-2xs"
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Creating Workspace...</span>
                </>
              ) : (
                <span>Create Business Workspace</span>
              )}
            </button>
          </div>
        </form>
      </div>

      <div className="max-w-2xl mx-auto w-full text-center mt-6 text-[11px] text-neutral-500">
        You can configure bank accounts, tax preferences, and additional details anytime from Settings.
      </div>
    </div>
  );
};
