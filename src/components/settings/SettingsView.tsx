import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Save,
  AlertCircle,
  Upload,
  Trash2,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { fetchCurrentOrganization } from '../../features/organizations/organizationsSlice';
import { organizationsApi } from '../../api/organizationsApi';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';

interface SettingsViewProps {
  navigate: (route: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ navigate }) => {
  const { currentOrg, updateOrganization } = useAccounting();
  const dispatch = useAppDispatch();
  const { currentStatus, error: orgError } = useAppSelector((state) => state.organizations);

  const [activeTab, setActiveTab] = useState<'profile' | 'preferences' | 'coa' | 'integrations'>(() => {
    const p = window.location.pathname;
    return p === '/settings/preferences' || p === '/settings/modules' ? 'preferences' : 'profile';
  });

  // Org Profile State
  const [name, setName] = useState(currentOrg?.name || '');
  const [tradeName, setTradeName] = useState(currentOrg?.tradeName || '');
  const [gstin, setGstin] = useState(currentOrg?.gstin || '');
  const [pan, setPan] = useState(currentOrg?.pan || '');
  const [address, setAddress] = useState(currentOrg?.address || '');
  const [city, setCity] = useState(currentOrg?.city || '');
  const [state, setState] = useState(currentOrg?.state || '');
  const [pincode, setPincode] = useState(currentOrg?.pincode || '');
  const [phone, setPhone] = useState(currentOrg?.phone || '');
  const [email, setEmail] = useState(currentOrg?.email || '');
  const [brandManagementEnabled, setBrandManagementEnabled] = useState(
    Boolean(currentOrg?.brandManagementEnabled),
  );
  const [allowNegativeStock, setAllowNegativeStock] = useState(
    Boolean(currentOrg?.allowNegativeStock),
  );
  const [creditNotesEnabled, setCreditNotesEnabled] = useState(
    currentOrg?.creditNotesEnabled !== false,
  );
  const [debitNotesEnabled, setDebitNotesEnabled] = useState(
    currentOrg?.debitNotesEnabled !== false,
  );
  const [bankName, setBankName] = useState(currentOrg?.bankName || '');
  const [accountNumber, setAccountNumber] = useState(currentOrg?.accountNumber || '');
  const [ifscCode, setIfscCode] = useState(currentOrg?.ifscCode || '');
  const [branch, setBranch] = useState(currentOrg?.branch || '');
  const [upiId, setUpiId] = useState(currentOrg?.upiId || '');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Company Branding State
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [brandingLogoUrl, setBrandingLogoUrl] = useState<string | null>(
    currentOrg?.logoUrl || null,
  );
  const [showLogoOnDocuments, setShowLogoOnDocuments] = useState<boolean>(
    currentOrg?.showLogoOnDocuments ?? true,
  );
  const [logoSize, setLogoSize] = useState<number>(
    currentOrg?.logoSize ?? 40,
  );
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [brandingLoading, setBrandingLoading] = useState(false);
  const [brandingUploading, setBrandingUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [brandingSuccess, setBrandingSuccess] = useState('');
  const [brandingError, setBrandingError] = useState('');

  useEffect(() => {
    if (!currentOrg?.id) return;
    let active = true;
    setBrandingLoading(true);
    setPendingLogoFile(null);
    setPendingPreviewUrl(null);
    setBrandingError('');
    setBrandingSuccess('');
    void organizationsApi
      .getBranding()
      .then((res) => {
        if (!active) return;
        setBrandingLogoUrl(res.logoUrl || null);
        setShowLogoOnDocuments(res.showLogoOnDocuments);
        setLogoSize(res.logoSize ?? 40);
      })
      .catch(() => {
        if (!active) return;
        setBrandingLogoUrl(currentOrg.logoUrl || null);
        setShowLogoOnDocuments(currentOrg.showLogoOnDocuments ?? true);
        setLogoSize(currentOrg.logoSize ?? 40);
      })
      .finally(() => {
        if (active) setBrandingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentOrg?.id]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const handleSelectLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBrandingError('');
    setBrandingSuccess('');

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setBrandingError('Unsupported file format. Please choose a PNG, JPG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setBrandingError('File size exceeds the 2 MB limit.');
      return;
    }

    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingLogoFile(file);
    setPendingPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveBranding = async () => {
    if (brandingUploading) return;
    setBrandingUploading(true);
    setUploadProgress(0);
    setBrandingError('');
    setBrandingSuccess('');

    try {
      let latestUrl = brandingLogoUrl;
      if (pendingLogoFile) {
        const uploaded = await organizationsApi.uploadBrandingLogo(
          pendingLogoFile,
          (pct) => setUploadProgress(pct),
        );
        latestUrl = uploaded.logoUrl || null;
        setBrandingLogoUrl(latestUrl);
        if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
        setPendingLogoFile(null);
        setPendingPreviewUrl(null);
      }

      const updated = await organizationsApi.updateBranding({
        showLogoOnDocuments,
        logoSize,
      });
      setBrandingLogoUrl(updated.logoUrl || latestUrl || null);
      setShowLogoOnDocuments(updated.showLogoOnDocuments);
      setLogoSize(updated.logoSize ?? logoSize);
      await dispatch(fetchCurrentOrganization({ force: true })).unwrap();
      setBrandingSuccess('Company branding settings saved.');
    } catch (err) {
      setBrandingError(getApiErrorMessage(err, 'Failed to save company branding.'));
    } finally {
      setBrandingUploading(false);
      setUploadProgress(0);
    }
  };

  const handleRemoveLogo = async () => {
    if (brandingUploading) return;
    if (pendingLogoFile) {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
      setPendingLogoFile(null);
      setPendingPreviewUrl(null);
      return;
    }
    if (!window.confirm('Remove the company logo for this business?')) return;

    setBrandingUploading(true);
    setBrandingError('');
    setBrandingSuccess('');
    try {
      await organizationsApi.deleteBrandingLogo();
      setBrandingLogoUrl(null);
      await dispatch(fetchCurrentOrganization({ force: true })).unwrap();
      setBrandingSuccess('Company logo removed.');
    } catch (err) {
      setBrandingError(getApiErrorMessage(err, 'Failed to remove company logo.'));
    } finally {
      setBrandingUploading(false);
    }
  };
  const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Load the backend's authoritative copy of the current organization
  // whenever the profile tab is opened.
  useEffect(() => {
    if (activeTab === 'profile' && currentStatus === 'idle') {
      void dispatch(fetchCurrentOrganization());
    }
  }, [activeTab, currentStatus, dispatch]);

  useEffect(() => {
    if (currentOrg) {
      setName(currentOrg.name || '');
      setTradeName(currentOrg.tradeName || '');
      setGstin(currentOrg.gstin || '');
      setPan(currentOrg.pan || '');
      setAddress(currentOrg.address || '');
      setCity(currentOrg.city || '');
      setState(currentOrg.state || '');
      setPincode(currentOrg.pincode || '');
      setPhone(currentOrg.phone || '');
      setEmail(currentOrg.email || '');
      setBrandManagementEnabled(Boolean(currentOrg.brandManagementEnabled));
      setAllowNegativeStock(Boolean(currentOrg.allowNegativeStock));
      setCreditNotesEnabled(currentOrg.creditNotesEnabled !== false);
      setDebitNotesEnabled(currentOrg.debitNotesEnabled !== false);
      setBankName(currentOrg.bankName || '');
      setAccountNumber(currentOrg.accountNumber || '');
      setIfscCode(currentOrg.ifscCode || '');
      setBranch(currentOrg.branch || '');
      setUpiId(currentOrg.upiId || '');
    }
  }, [currentOrg]);

  // Sample standard Chart of Accounts

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentOrg && !isSubmittingProfile) {
      setIsSubmittingProfile(true);
      setProfileError(null);
      try {
        await updateOrganization(currentOrg.id, {
          name,
          tradeName,
          gstin,
          pan,
          address,
          city,
          state,
          pincode,
          phone,
          email,
          brandManagementEnabled,
          allowNegativeStock,
          bankName,
          accountNumber,
          ifscCode,
          branch,
          upiId,
        });
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2500);
      } catch (err: any) {
        setProfileError(err?.message || 'Unable to update the organization profile. Please try again.');
      } finally {
        setIsSubmittingProfile(false);
      }
    }
  };

  // Sample standard Chart of Accounts
  const chartOfAccounts = [
    { code: '1000', name: 'Current Assets', type: 'Asset', items: ['Cash on Hand', 'HDFC Bank #0060', 'ICICI Bank Operating', 'Trade Debtors (Receivables)', 'Input Tax Credit (GST Asset)'] },
    { code: '1500', name: 'Fixed Assets', type: 'Asset', items: ['Plant & Machinery', 'Computer Hardware & Office Tech', 'Furniture & Fixtures'] },
    { code: '2000', name: 'Current Liabilities', type: 'Liability', items: ['Trade Creditors (Payables)', 'Output GST Liability (CGST/SGST/IGST)', 'TDS Payable', 'Salaries Payable'] },
    { code: '3000', name: 'Shareholders Equity', type: 'Equity', items: ['Paid-up Capital', 'Retained Earnings / General Reserves'] },
    { code: '4000', name: 'Direct & Indirect Income', type: 'Income', items: ['Domestic Product Sales', 'Consulting & Engineering Fees', 'Interest on Fixed Deposits'] },
    { code: '5000', name: 'Operating Expenditures', type: 'Expense', items: ['Raw Material Purchases (COGS)', 'Salaries & Wages', 'Rent & Facilities', 'Electricity & Utilities', 'Professional & Legal Fees', 'Freight & Forwarding'] },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 p-6 rounded-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-950 tracking-tight">
            Organization Settings & Tenant Administration
          </h1>
          <p className="text-xs text-slate-500 font-mono mt-1">
            Configure {currentOrg?.name}, statutory identifiers, and chart of accounts
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-mono bg-neutral-100 text-neutral-700 px-2.5 py-1.5 rounded-xs border border-neutral-200">
            Tenant ID: {currentOrg?.id}
          </span>
          <button
            onClick={() => navigate('/new-business')}
            id="settings-add-business-btn"
            className="bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold px-3.5 py-1.5 rounded-xs transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <Plus size={13} />
            <span>Add New Business</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-xs p-4">
        <div className="flex items-center gap-1 border-b border-slate-200 pb-3 overflow-x-auto">
          {[
            { id: 'profile', label: 'Organization Profile' },
            { id: 'preferences', label: 'Preferences › Modules' },
            { id: 'coa', label: 'Chart of Accounts' },
            { id: 'integrations', label: 'Banking & GST APIs' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 text-xs font-mono rounded-xs transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white font-bold'
                  : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Organization Profile */}
        {activeTab === 'profile' && (
          <div className="pt-6 max-w-2xl space-y-8 text-xs">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            {savedSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-700" />
                <span>Organization master parameters updated successfully.</span>
              </div>
            )}

            {(profileError || (activeTab === 'profile' && currentStatus === 'failed' && orgError)) && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xs flex items-center gap-2">
                <AlertCircle size={16} className="text-red-600" />
                <span>{profileError || orgError?.message}</span>
              </div>
            )}

            {currentStatus === 'loading' && (
              <div className="p-3 bg-neutral-50 border border-neutral-200 text-neutral-600 rounded-xs flex items-center gap-2 font-mono text-xs">
                <div className="w-3 h-3 border-2 border-neutral-400 border-t-transparent rounded-full animate-spin" />
                <span>Loading organization details from the server...</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Legal Entity Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Trade / Brand Name
                </label>
                <input
                  type="text"
                  value={tradeName}
                  onChange={(e) => setTradeName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  GSTIN *
                </label>
                <input
                  type="text"
                  required
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  PAN *
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={pan}
                  onChange={(e) => setPan(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Registered Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">State</label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">PIN Code</label>
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Contact Number (Displayed on Invoices)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 8692936320"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Email ID (Displayed on Invoices)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. mdhajrat079@gmail.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Bank Details (Displayed on Tax Invoices)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC Bank"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Account Number</label>
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="e.g. 50200012345678"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    maxLength={11}
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0000060"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Branch</label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="e.g. Mumbai Main Branch"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">UPI ID (Optional)</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. business@hdfcbank"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Modules &amp; Inventory Preferences
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brandManagementEnabled}
                  onChange={(e) => setBrandManagementEnabled(e.target.checked)}
                  className="mt-0.5 rounded-xs border-slate-300"
                />
                <span>
                  <span className="block text-xs font-medium text-slate-900">
                    Enable Brand Management Module
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Allows managing brands and assigning optional brands to products. Disabling preserves existing data.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="mt-0.5 rounded-xs border-slate-300"
                />
                <span>
                  <span className="block text-xs font-medium text-slate-900">
                    Allow Negative Stock
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Permit stock-out or sales invoices even when current stock is below zero.
                  </span>
                </span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <button
                type="submit"
                disabled={isSubmittingProfile}
                className="bg-slate-950 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xs transition-colors flex items-center gap-2"
              >
                {isSubmittingProfile ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Updating Master Profile...</span>
                  </>
                ) : (
                  <>
                    <Save size={14} />
                    <span>Update Master Profile</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Company Branding Section */}
          <div className="border border-slate-200 rounded-xs p-5 bg-slate-50/60 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                  <ImageIcon size={15} />
                  <span>Company Branding</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Upload a logo for <strong>{currentOrg?.name || 'this business'}</strong> (PNG, JPG, JPEG, WebP • Max 2 MB).
                </p>
              </div>
              {brandingLoading && (
                <Loader2 size={14} className="animate-spin text-slate-400" />
              )}
            </div>

            {brandingSuccess && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-700 shrink-0" />
                  <span>{brandingSuccess}</span>
                </span>
                <button type="button" onClick={() => setBrandingSuccess('')} className="p-0.5">
                  <X size={13} />
                </button>
              </div>
            )}

            {brandingError && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle size={14} className="text-red-600 shrink-0" />
                  <span>{brandingError}</span>
                </span>
                <button type="button" onClick={() => setBrandingError('')} className="p-0.5">
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {/* Logo Preview Box (supports transparent PNGs & preserves aspect ratio) */}
              <div className="w-44 min-h-[112px] border border-dashed border-slate-300 rounded-xs bg-white flex items-center justify-center p-2 shrink-0 overflow-hidden">
                {pendingPreviewUrl || brandingLogoUrl ? (
                  <img
                    src={pendingPreviewUrl || brandingLogoUrl || ''}
                    alt={currentOrg?.name || 'Company Logo'}
                    style={{ maxHeight: `${logoSize}px` }}
                    className="w-auto max-w-full object-contain transition-all"
                  />
                ) : (
                  <div className="text-center px-2">
                    <div className="text-[11px] font-bold text-slate-700 uppercase leading-tight line-clamp-2">
                      {currentOrg?.name || 'No Logo'}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Fallback header
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  onChange={handleSelectLogoFile}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={brandingUploading}
                    onClick={() => logoInputRef.current?.click()}
                    className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 text-slate-800 rounded-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Upload size={13} />
                    <span>
                      {pendingLogoFile || brandingLogoUrl ? 'Change Logo' : 'Upload Company Logo'}
                    </span>
                  </button>

                  {(pendingLogoFile || brandingLogoUrl) && (
                    <button
                      type="button"
                      disabled={brandingUploading}
                      onClick={() => void handleRemoveLogo()}
                      className="px-3 py-1.5 bg-white border border-red-300 hover:bg-red-50 disabled:opacity-50 text-red-700 rounded-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Trash2 size={13} />
                      <span>{pendingLogoFile ? 'Discard Preview' : 'Remove Logo'}</span>
                    </button>
                  )}
                </div>

                {pendingLogoFile && (
                  <div className="text-[11px] font-mono text-amber-700">
                    Selected: {pendingLogoFile.name} ({Math.round(pendingLogoFile.size / 1024)} KB) — click &quot;Save Branding Settings&quot; to apply.
                  </div>
                )}

                {brandingUploading && uploadProgress > 0 && (
                  <div className="w-full max-w-xs space-y-1">
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-900 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      Uploading... {uploadProgress}%
                    </div>
                  </div>
                )}

                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-800 pt-1">
                  <input
                    type="checkbox"
                    checked={showLogoOnDocuments}
                    onChange={(e) => setShowLogoOnDocuments(e.target.checked)}
                    className="rounded-xs border-slate-300"
                  />
                  <span>Show company logo on invoices &amp; business documents</span>
                </label>

                {(pendingPreviewUrl || brandingLogoUrl) && (
                  <div className="pt-2 space-y-2 max-w-md">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        Logo Size on Invoices &amp; Documents:{' '}
                        <span className="font-mono font-semibold text-slate-950">{logoSize}px</span>
                      </span>
                      {logoSize !== 40 && (
                        <button
                          type="button"
                          onClick={() => setLogoSize(40)}
                          className="text-[11px] font-mono text-slate-500 hover:text-slate-900 underline"
                        >
                          Reset (40px)
                        </button>
                      )}
                    </div>
                    <input
                      type="range"
                      min={24}
                      max={100}
                      step={2}
                      value={logoSize}
                      onChange={(e) => setLogoSize(Number(e.target.value))}
                      aria-label="Logo size in pixels"
                      className="w-full accent-slate-950 cursor-pointer"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Small', value: 32 },
                        { label: 'Medium', value: 48 },
                        { label: 'Large', value: 64 },
                        { label: 'XL', value: 80 },
                      ].map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => setLogoSize(preset.value)}
                          className={`px-2 py-0.5 text-[11px] font-mono rounded-xs border transition-colors ${
                            logoSize === preset.value
                              ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {preset.label} ({preset.value}px)
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                disabled={brandingUploading}
                onClick={() => void handleSaveBranding()}
                className="bg-slate-950 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold px-4 py-2 rounded-xs transition-colors inline-flex items-center gap-2"
              >
                {brandingUploading ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Saving Branding...</span>
                  </>
                ) : (
                  <>
                    <Save size={13} />
                    <span>Save Branding Settings</span>
                  </>
                )}
              </button>
            </div>
          </div>
          </div>
        )}

        {/* Tab 2: Preferences > Modules */}
        {activeTab === 'preferences' && (
          <div className="pt-6 max-w-2xl space-y-5 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Modules &amp; Workspace Preferences</h3>
              <p className="text-slate-500 font-mono text-[11px]">
                Enable or disable accounting modules for {currentOrg?.name}
              </p>
            </div>
            {savedSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-700" />
                <span>Module preferences saved successfully.</span>
              </div>
            )}
            <div className="space-y-3">
              {[
                {
                  label: 'Credit Notes (Sales > Credit Notes)',
                  desc: 'Issue credit notes to reduce Accounts Receivable on sales returns, discounts, or overcharging.',
                  checked: creditNotesEnabled,
                  onChange: setCreditNotesEnabled,
                },
                {
                  label: 'Debit Notes (Purchases > Debit Notes)',
                  desc: 'Issue vendor debit notes for purchase returns, rate differences, and input GST adjustments.',
                  checked: debitNotesEnabled,
                  onChange: setDebitNotesEnabled,
                },
                {
                  label: 'Brand Management',
                  desc: 'Enable dedicated Brands tab and brand tagging on products.',
                  checked: brandManagementEnabled,
                  onChange: setBrandManagementEnabled,
                },
                {
                  label: 'Allow Negative Stock',
                  desc: 'Allow finalizing sales invoices even when current stock is zero or below quantity.',
                  checked: allowNegativeStock,
                  onChange: setAllowNegativeStock,
                },
              ].map((mod) => (
                <label
                  key={mod.label}
                  className="flex items-start justify-between gap-4 p-4 border border-slate-200 rounded-xs bg-slate-50/70 cursor-pointer hover:bg-slate-50"
                >
                  <div>
                    <div className="font-bold text-slate-900">{mod.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{mod.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={mod.checked}
                    onChange={(e) => mod.onChange(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-slate-950"
                  />
                </label>
              ))}
            </div>
            <div className="pt-2">
              <button
                type="button"
                disabled={isSubmittingProfile}
                onClick={() => {
                  if (!currentOrg) return;
                  updateOrganization(currentOrg.id, {
                    creditNotesEnabled,
                    debitNotesEnabled,
                    brandManagementEnabled,
                    allowNegativeStock,
                  });
                  setSavedSuccess(true);
                  setTimeout(() => setSavedSuccess(false), 2500);
                }}
                className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-white rounded-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save size={14} />
                <span>Save Module Preferences</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Chart of Accounts */}
        {activeTab === 'coa' && (
          <div className="pt-6 space-y-6 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Standard Chart of Accounts (Tally & Schedule III compliant)
                </h3>
                <p className="text-slate-500 font-mono text-[11px]">
                  Hierarchical double-entry ledger grouping
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {chartOfAccounts.map((grp) => (
                <div key={grp.code} className="border border-slate-200 rounded-xs overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between font-mono">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{grp.code} — {grp.name}</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-700">
                      {grp.type}
                    </span>
                  </div>
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                    {grp.items.map((item, idx) => (
                      <div key={idx} className="p-2 bg-slate-50/50 border border-slate-100 rounded-xs text-slate-800">
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Banking & GST APIs */}
        {activeTab === 'integrations' && (
          <div className="pt-6 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Connected Financial APIs & Webhooks
              </h3>
              <p className="text-slate-500 font-mono text-[11px]">
                Real-time statutory portal connections and banking protocol feeds
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 border border-slate-200 rounded-xs bg-slate-50 flex items-start justify-between">
                <div>
                  <div className="font-bold text-slate-900">GSTN e-Invoice & e-Way Bill API</div>
                  <div className="text-[11px] text-slate-500 mt-1">Direct GST portal return filing & 2B statement sync</div>
                  <div className="mt-3 text-[10px] font-mono text-emerald-700 flex items-center gap-1 font-bold">
                    <CheckCircle2 size={12} />
                    <span>Connected (GSP Token Active)</span>
                  </div>
                </div>
              </div>

              <div className="p-4 border border-slate-200 rounded-xs bg-slate-50 flex items-start justify-between">
                <div>
                  <div className="font-bold text-slate-900">HDFC Corporate Banking Feed API</div>
                  <div className="text-[11px] text-slate-500 mt-1">Direct ISO 20022 statement ingestion & automated reconciliation</div>
                  <div className="mt-3 text-[10px] font-mono text-emerald-700 flex items-center gap-1 font-bold">
                    <CheckCircle2 size={12} />
                    <span>Connected (Daily Sync)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
