import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  X,
  Pencil,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  Download,
  Upload,
} from 'lucide-react';
import { exportToCsv } from '../../utils/csv';
import { CsvImportModal } from '../common/CsvImportModal';
import { ProductHistoryPanel } from './ProductHistoryPanel';
import { TablePagination, paginateItems } from '../common/TablePagination';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { useAccounting } from '../../context/AccountingContext';
import {
  fetchCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../../features/categories/categoriesSlice';
import {
  fetchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../../features/products/productsSlice';
import {
  fetchAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
} from '../../features/accounts/accountsSlice';
import {
  fetchBrands,
  createBrand,
  updateBrand,
  deleteBrand,
} from '../../features/brands/brandsSlice';
import {
  fetchInventoryMovements,
  fetchLowStockProducts,
  recordStockIn,
  recordStockOut,
  recordStockAdjustment,
} from '../../features/inventory/inventorySlice';
import { formatINR } from '../../utils/formatters';

interface CatalogViewProps {
  navigate: (route: string) => void;
}

type CatalogTab = 'products' | 'inventory' | 'brands' | 'categories' | 'accounts';

const PRODUCT_UNITS = ['Pieces', 'NOS', 'PCS', 'SET', 'KGS', 'MTR', 'HRS', 'MONTH', 'JOB', 'SUB'];
const ACCOUNT_TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];
const CATEGORY_TYPES = ['EXPENSE', 'INCOME'];

const emptyProductForm = {
  name: '',
  sku: '',
  autoGenerateSku: true,
  categoryId: '',
  brandId: '',
  salePrice: '',
  purchasePrice: '',
  unit: 'Pieces',
  openingStock: '0',
  hsn: '40111010',
  gstRate: '',
  brandName: '',
  productCategory: '',
  vehicleCategory: '',
  productSeries: '',
  tyreSize: '',
  fitmentPosition: '',
  fitmentGuide: '',
  pattern: '',
  liSi: '',
  tyreType: '',
  batteryCapacity: '',
  warrantySummary: '',
  warrantyFreeMonths: '',
  warrantyProrataMonths: '',
  isFactoryActivated: false,
  basicPrice: '',
  tubePrice: '',
  eprCharges: '',
  nlp: '',
  dealerPrice: '',
  retailerPrice: '',
  rcp: '',
  mrp: '',
  priceIncludesGst: false,
  priceListEffectiveDate: '',
  offerNotes: '',
};
const emptyBrandForm = { name: '', description: '' };
const emptyStockForm = {
  productId: '',
  mode: 'STOCK_IN' as 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT',
  quantity: '',
  targetStock: '',
  notes: '',
};
const emptyCategoryForm = { name: '', type: 'EXPENSE' };
const emptyAccountForm = { code: '', name: '', accountType: 'EXPENSE' };

export const CatalogView: React.FC<CatalogViewProps> = () => {
  const dispatch = useAppDispatch();
  const { currentOrg } = useAccounting();
  const brandManagementEnabled = Boolean(currentOrg?.brandManagementEnabled);

  const productsState = useAppSelector((state) => state.products);
  const categoriesState = useAppSelector((state) => state.categories);
  const accountsState = useAppSelector((state) => state.accounts);
  const brandsState = useAppSelector((state) => state.brands);
  const inventoryState = useAppSelector((state) => state.inventory);

  const [activeTab, setActiveTab] = useState<CatalogTab>('products');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterBrandId, setFilterBrandId] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [filterCategoryType, setFilterCategoryType] = useState('');
  const [filterAccountType, setFilterAccountType] = useState('');
  const [filterMovementType, setFilterMovementType] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [movementsPage, setMovementsPage] = useState(1);
  const [movementsPageSize, setMovementsPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Product form state
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [productError, setProductError] = useState('');
  const [productSubmitting, setProductSubmitting] = useState(false);
  const [showProductSpecs, setShowProductSpecs] = useState(false);

  // Brand form state
  const [isBrandModalOpen, setIsBrandModalOpen] = useState(false);
  const [editBrandId, setEditBrandId] = useState<string | null>(null);
  const [brandForm, setBrandForm] = useState(emptyBrandForm);
  const [brandError, setBrandError] = useState('');
  const [brandSubmitting, setBrandSubmitting] = useState(false);

  // Stock transaction modal state
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [stockForm, setStockForm] = useState(emptyStockForm);
  const [stockError, setStockError] = useState('');
  const [stockSubmitting, setStockSubmitting] = useState(false);
  const [isImportProductsOpen, setIsImportProductsOpen] = useState(false);

  const handleExportProducts = () => {
    exportToCsv(
      'products.csv',
      ['Name', 'SKU', 'Category', ...(brandManagementEnabled ? ['Brand'] : []), 'Unit', 'Sale Price', 'Purchase Price', 'Opening Stock', 'Current Stock'],
      productsState.items.map((p) => [
        p.name,
        p.sku ?? '',
        p.category?.name ?? '',
        ...(brandManagementEnabled ? [p.brand?.name ?? ''] : []),
        p.unit || 'Pieces',
        p.salePrice ?? p.rate ?? 0,
        p.purchasePrice ?? '',
        p.openingStock ?? 0,
        p.currentStock ?? 0,
      ]),
    );
  };

  // Category form state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);
  const [categoryError, setCategoryError] = useState('');
  const [categorySubmitting, setCategorySubmitting] = useState(false);

  // Account form state
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [accountForm, setAccountForm] = useState(emptyAccountForm);
  const [accountError, setAccountError] = useState('');
  const [accountSubmitting, setAccountSubmitting] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch the server lists once the active organization is resolved (the
  // TenantAccessGuard rejects any request without x-organization-id) and
  // refetch on tenant switch. Tenant-scoped slices self-reset on switch via
  // resetOnOrganizationChange, so status returns to 'idle' and this re-runs.
  const activeOrganizationId = useAppSelector(
    (state) => state.organizations.activeOrganizationId,
  );
  useEffect(() => {
    if (!activeOrganizationId) return;
    dispatch(fetchProducts());
    dispatch(fetchCategories({ page: 1, limit: 100 }));
    dispatch(fetchAccounts());
  }, [activeOrganizationId, dispatch]);

  useEffect(() => {
    if (!activeOrganizationId || !brandManagementEnabled) return;
    dispatch(fetchBrands());
  }, [activeOrganizationId, brandManagementEnabled, dispatch]);

  useEffect(() => {
    if (!activeOrganizationId || activeTab !== 'inventory') return;
    dispatch(fetchInventoryMovements({ force: true }));
    dispatch(fetchLowStockProducts({ force: true }));
  }, [activeOrganizationId, activeTab, dispatch]);

  useEffect(() => {
    if (!brandManagementEnabled && activeTab === 'brands') {
      setActiveTab('products');
    }
  }, [brandManagementEnabled, activeTab]);

  const setProductField = (field: keyof typeof emptyProductForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setProductForm((prev) => ({ ...prev, [field]: e.target.value }));

  const setCategoryField = (field: keyof typeof emptyCategoryForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setCategoryForm((prev) => ({ ...prev, [field]: e.target.value }));

  const setAccountField = (field: keyof typeof emptyAccountForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setAccountForm((prev) => ({ ...prev, [field]: e.target.value }));

  /* ------------------------- PRODUCTS ------------------------- */

  const openAddProduct = () => {
    setProductForm(emptyProductForm);
    setEditProductId(null);
    setProductError('');
    setIsProductModalOpen(true);
  };

  const openEditProduct = (p: (typeof productsState.items)[number]) => {
    setEditProductId(p.id);
    setProductForm({
      name: p.name,
      sku: p.sku ?? '',
      autoGenerateSku: false,
      categoryId: p.categoryId ?? '',
      brandId: p.brandId ?? '',
      salePrice: String(p.salePrice ?? p.rate ?? 0),
      purchasePrice: p.purchasePrice != null ? String(p.purchasePrice) : '',
      unit: p.unit || 'Pieces',
      openingStock: String(p.currentStock ?? 0),
      hsn: p.hsn || '40111010',
      gstRate: p.gstRate != null ? String(p.gstRate) : '',
      brandName: p.brandName ?? '',
      productCategory: p.productCategory ?? '',
      vehicleCategory: p.vehicleCategory ?? '',
      productSeries: p.productSeries ?? '',
      tyreSize: p.tyreSize ?? '',
      fitmentPosition: p.fitmentPosition ?? '',
      fitmentGuide: p.fitmentGuide ?? '',
      pattern: p.pattern ?? '',
      liSi: p.liSi ?? '',
      tyreType: p.tyreType ?? '',
      batteryCapacity: p.batteryCapacity ?? '',
      warrantySummary: p.warrantySummary ?? '',
      warrantyFreeMonths: p.warrantyFreeMonths != null ? String(p.warrantyFreeMonths) : '',
      warrantyProrataMonths: p.warrantyProrataMonths != null ? String(p.warrantyProrataMonths) : '',
      isFactoryActivated: Boolean(p.isFactoryActivated),
      basicPrice: p.basicPrice != null ? String(p.basicPrice) : '',
      tubePrice: p.tubePrice != null ? String(p.tubePrice) : '',
      eprCharges: p.eprCharges != null ? String(p.eprCharges) : '',
      nlp: p.nlp != null ? String(p.nlp) : '',
      dealerPrice: p.dealerPrice != null ? String(p.dealerPrice) : '',
      retailerPrice: p.retailerPrice != null ? String(p.retailerPrice) : '',
      rcp: p.rcp != null ? String(p.rcp) : '',
      mrp: p.mrp != null ? String(p.mrp) : '',
      priceIncludesGst: Boolean(p.priceIncludesGst),
      priceListEffectiveDate: p.priceListEffectiveDate ?? '',
      offerNotes: p.offerNotes ?? '',
    });
    setShowProductSpecs(Boolean(p.productCategory || p.tyreSize || p.batteryCapacity));
    setProductError('');
    setIsProductModalOpen(true);
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      setProductError('Product name is required.');
      return;
    }
    if (productForm.salePrice === '' || Number.isNaN(Number(productForm.salePrice))) {
      setProductError('Sale price is required.');
      return;
    }
    setProductSubmitting(true);
    setProductError('');
    const salePriceNum = parseFloat(productForm.salePrice) || 0;
    const optNum = (v: string) => (v.trim() !== '' && !Number.isNaN(Number(v)) ? parseFloat(v) : undefined);
    const optInt = (v: string) => (v.trim() !== '' && !Number.isNaN(Number(v)) ? parseInt(v, 10) : undefined);
    const payload = {
      name: productForm.name.trim(),
      sku: productForm.sku.trim() || undefined,
      autoGenerateSku: !editProductId && !productForm.sku.trim() ? productForm.autoGenerateSku : undefined,
      categoryId: productForm.categoryId || undefined,
      brandId: brandManagementEnabled && productForm.brandId ? productForm.brandId : undefined,
      salePrice: salePriceNum,
      rate: salePriceNum,
      purchasePrice: optNum(productForm.purchasePrice),
      unit: productForm.unit || 'Pieces',
      ...(editProductId ? {} : { openingStock: parseFloat(productForm.openingStock) || 0 }),
      hsn: productForm.hsn.trim() || undefined,
      gstRate: optNum(productForm.gstRate),
      brandName: productForm.brandName.trim() || undefined,
      productCategory: productForm.productCategory.trim() || undefined,
      vehicleCategory: productForm.vehicleCategory.trim() || undefined,
      productSeries: productForm.productSeries.trim() || undefined,
      tyreSize: productForm.tyreSize.trim() || undefined,
      fitmentPosition: productForm.fitmentPosition.trim() || undefined,
      fitmentGuide: productForm.fitmentGuide.trim() || undefined,
      pattern: productForm.pattern.trim() || undefined,
      liSi: productForm.liSi.trim() || undefined,
      tyreType: productForm.tyreType.trim() || undefined,
      batteryCapacity: productForm.batteryCapacity.trim() || undefined,
      warrantySummary: productForm.warrantySummary.trim() || undefined,
      warrantyFreeMonths: optInt(productForm.warrantyFreeMonths),
      warrantyProrataMonths: optInt(productForm.warrantyProrataMonths),
      isFactoryActivated: productForm.productCategory === 'Batteries' ? productForm.isFactoryActivated : undefined,
      basicPrice: optNum(productForm.basicPrice),
      tubePrice: optNum(productForm.tubePrice),
      eprCharges: optNum(productForm.eprCharges),
      nlp: optNum(productForm.nlp),
      dealerPrice: optNum(productForm.dealerPrice),
      retailerPrice: optNum(productForm.retailerPrice),
      rcp: optNum(productForm.rcp),
      mrp: optNum(productForm.mrp),
      priceIncludesGst: productForm.priceIncludesGst,
      priceListEffectiveDate: productForm.priceListEffectiveDate || undefined,
      offerNotes: productForm.offerNotes.trim() || undefined,
    };
    try {
      if (editProductId) {
        const orig = productsState.items.find((p) => p.id === editProductId);
        const nextStock = parseFloat(productForm.openingStock);
        await dispatch(updateProduct({ id: editProductId, payload })).unwrap();
        if (
          !Number.isNaN(nextStock) &&
          nextStock >= 0 &&
          orig &&
          nextStock !== Number(orig.currentStock ?? 0)
        ) {
          await dispatch(
            recordStockAdjustment({
              productId: editProductId,
              targetStock: nextStock,
              notes: 'Updated via Edit Product',
            }),
          ).unwrap();
        }
      } else {
        await dispatch(createProduct(payload)).unwrap();
      }
      setIsProductModalOpen(false);
      setEditProductId(null);
      setProductForm(emptyProductForm);
    } catch (err) {
      setProductError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setProductSubmitting(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm('Delete this product record?')) return;
    setDeletingId(id);
    try {
      await dispatch(deleteProduct(id)).unwrap();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to delete product.');
    } finally {
      setDeletingId(null);
    }
  };

  /* -------------------------- BRANDS -------------------------- */

  const openAddBrand = () => {
    setBrandForm(emptyBrandForm);
    setEditBrandId(null);
    setBrandError('');
    setIsBrandModalOpen(true);
  };

  const openEditBrand = (b: (typeof brandsState.items)[number]) => {
    setEditBrandId(b.id);
    setBrandForm({ name: b.name, description: b.description ?? '' });
    setBrandError('');
    setIsBrandModalOpen(true);
  };

  const handleBrandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandForm.name.trim()) {
      setBrandError('Brand name is required.');
      return;
    }
    setBrandSubmitting(true);
    setBrandError('');
    const payload = {
      name: brandForm.name.trim(),
      description: brandForm.description.trim() || undefined,
    };
    try {
      if (editBrandId) {
        await dispatch(updateBrand({ id: editBrandId, payload })).unwrap();
      } else {
        await dispatch(createBrand(payload)).unwrap();
      }
      setIsBrandModalOpen(false);
      setEditBrandId(null);
      setBrandForm(emptyBrandForm);
    } catch (err) {
      setBrandError(err instanceof Error ? err.message : 'Failed to save brand.');
    } finally {
      setBrandSubmitting(false);
    }
  };

  const handleDeleteBrand = async (id: string) => {
    if (!window.confirm('Delete this brand? Products linked to this brand will be kept.')) return;
    setDeletingId(id);
    try {
      await dispatch(deleteBrand(id)).unwrap();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to delete brand.');
    } finally {
      setDeletingId(null);
    }
  };

  /* ------------------------- INVENTORY ------------------------ */

  const openStockModal = (
    productId: string,
    mode: 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT' = 'STOCK_IN',
  ) => {
    const targetProduct = productsState.items.find((p) => p.id === productId);
    setStockForm({
      productId,
      mode,
      quantity: '',
      targetStock: targetProduct ? String(targetProduct.currentStock ?? 0) : '',
      notes: '',
    });
    setStockError('');
    setIsStockModalOpen(true);
  };

  const handleStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockForm.productId) {
      setStockError('Select a product.');
      return;
    }
    setStockSubmitting(true);
    setStockError('');
    try {
      if (stockForm.mode === 'STOCK_IN') {
        const qty = parseFloat(stockForm.quantity);
        if (!qty || qty <= 0) throw new Error('Quantity must be greater than 0.');
        await dispatch(
          recordStockIn({
            productId: stockForm.productId,
            quantity: qty,
            notes: stockForm.notes.trim() || undefined,
          }),
        ).unwrap();
      } else if (stockForm.mode === 'STOCK_OUT') {
        const qty = parseFloat(stockForm.quantity);
        if (!qty || qty <= 0) throw new Error('Quantity must be greater than 0.');
        await dispatch(
          recordStockOut({
            productId: stockForm.productId,
            quantity: qty,
            notes: stockForm.notes.trim() || undefined,
          }),
        ).unwrap();
      } else {
        const target = parseFloat(stockForm.targetStock);
        if (Number.isNaN(target) || target < 0) {
          throw new Error('Target stock must be 0 or greater.');
        }
        await dispatch(
          recordStockAdjustment({
            productId: stockForm.productId,
            targetStock: target,
            notes: stockForm.notes.trim() || undefined,
          }),
        ).unwrap();
      }
      setIsStockModalOpen(false);
      setStockForm(emptyStockForm);
      void dispatch(fetchProducts({ force: true }));
      void dispatch(fetchLowStockProducts({ force: true }));
    } catch (err) {
      setStockError(err instanceof Error ? err.message : 'Stock update failed.');
    } finally {
      setStockSubmitting(false);
    }
  };

  /* ------------------------ CATEGORIES ------------------------ */

  const openAddCategory = () => {
    setCategoryForm(emptyCategoryForm);
    setEditCategoryId(null);
    setCategoryError('');
    setIsCategoryModalOpen(true);
  };

  const openEditCategory = (c: { id: string; name: string; type: string }) => {
    setEditCategoryId(c.id);
    setCategoryForm({ name: c.name, type: c.type });
    setCategoryError('');
    setIsCategoryModalOpen(true);
  };

  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      setCategoryError('Category name is required.');
      return;
    }
    setCategorySubmitting(true);
    setCategoryError('');
    const payload = { name: categoryForm.name.trim(), type: categoryForm.type };
    try {
      if (editCategoryId) {
        await dispatch(updateCategory({ id: editCategoryId, payload })).unwrap();
      } else {
        await dispatch(createCategory(payload)).unwrap();
      }
      setIsCategoryModalOpen(false);
      setEditCategoryId(null);
      setCategoryForm(emptyCategoryForm);
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setCategorySubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!window.confirm('Delete this category?')) return;
    setDeletingId(id);
    try {
      await dispatch(deleteCategory(id)).unwrap();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to delete category.');
    } finally {
      setDeletingId(null);
    }
  };

  /* ------------------------- ACCOUNTS ------------------------- */

  const openAddAccount = () => {
    setAccountForm(emptyAccountForm);
    setEditAccountId(null);
    setAccountError('');
    setIsAccountModalOpen(true);
  };

  const openEditAccount = (a: { id: string; code: string; name: string; accountType: string }) => {
    setEditAccountId(a.id);
    setAccountForm({ code: a.code ?? '', name: a.name, accountType: a.accountType ?? 'EXPENSE' });
    setAccountError('');
    setIsAccountModalOpen(true);
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountForm.code.trim() || !accountForm.name.trim()) {
      setAccountError('Account code and name are both required.');
      return;
    }
    setAccountSubmitting(true);
    setAccountError('');
    const payload = {
      code: accountForm.code.trim(),
      name: accountForm.name.trim(),
      accountType: accountForm.accountType,
    };
    try {
      if (editAccountId) {
        await dispatch(updateAccount({ id: editAccountId, payload })).unwrap();
      } else {
        await dispatch(createAccount(payload)).unwrap();
      }
      setIsAccountModalOpen(false);
      setEditAccountId(null);
      setAccountForm(emptyAccountForm);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Failed to save account.');
    } finally {
      setAccountSubmitting(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (!window.confirm('Delete this ledger account? Journal entries referencing it will stop balancing.')) return;
    setDeletingId(id);
    try {
      await dispatch(deleteAccount(id)).unwrap();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to delete account.');
    } finally {
      setDeletingId(null);
    }
  };

  /* ------------------------- RENDER ------------------------- */

  const q = searchQuery.trim().toLowerCase();
  const brandFilterOptions = React.useMemo(() => {
    const map = new Map<string, { value: string; label: string; matchName: string }>();
    if (brandManagementEnabled) {
      for (const b of brandsState.items) {
        const key = b.name.trim().toLowerCase();
        if (key && !map.has(key)) {
          map.set(key, { value: b.id, label: b.name.trim(), matchName: key });
        }
      }
    }
    for (const p of productsState.items) {
      const raw = (p.brandName ?? p.brand?.name ?? '').trim();
      const key = raw.toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, { value: `name:${key}`, label: raw, matchName: key });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [brandManagementEnabled, brandsState.items, productsState.items]);

  const selectedCategoryName = React.useMemo(() => {
    if (!filterCategoryId) return '';
    return (categoriesState.list.find((c) => c.id === filterCategoryId)?.name ?? '')
      .trim()
      .toLowerCase();
  }, [categoriesState.list, filterCategoryId]);

  const selectedBrandOption = React.useMemo(
    () => brandFilterOptions.find((o) => o.value === filterBrandId),
    [brandFilterOptions, filterBrandId],
  );

  const filteredProducts = productsState.items.filter((p) => {
    const prodName = (p.name ?? '').toLowerCase();
    const prodBrand = (p.brandName ?? p.brand?.name ?? '').toLowerCase();
    const matchesSearch =
      !q ||
      prodName.includes(q) ||
      (p.sku ?? '').toLowerCase().includes(q) ||
      (p.hsn ?? '').toLowerCase().includes(q) ||
      prodBrand.includes(q) ||
      (p.tyreSize ?? '').toLowerCase().includes(q) ||
      (p.pattern ?? '').toLowerCase().includes(q) ||
      (p.manufacturerProductCode ?? '').toLowerCase().includes(q) ||
      (p.materialCode ?? '').toLowerCase().includes(q) ||
      (p.liSi ?? '').toLowerCase().includes(q);
    const matchesCat =
      !filterCategoryId ||
      p.categoryId === filterCategoryId ||
      (Boolean(selectedCategoryName) &&
        (prodBrand === selectedCategoryName || prodName.includes(selectedCategoryName)));
    const resolvedBrand = p.brand?.name || p.brandName || '';
    const matchesBrand =
      !filterBrandId ||
      (filterBrandId === '__UNBRANDED__'
        ? !p.brandId && !resolvedBrand
        : p.brandId === filterBrandId ||
          (Boolean(selectedBrandOption) &&
            (prodBrand === selectedBrandOption.matchName ||
              prodName.includes(selectedBrandOption.matchName))));
    const matchesLowStock =
      !lowStockOnly ||
      (p.isActivated !== false &&
        Number(p.currentStock ?? 0) <= Number(p.lowStockThreshold ?? 5));
    return matchesSearch && matchesCat && matchesBrand && matchesLowStock;
  });

  const stockByBrand = React.useMemo(() => {
    const map = new Map<
      string,
      { brandName: string; productCount: number; totalStock: number; lowStockCount: number; stockValue: number }
    >();
    for (const p of productsState.items) {
      const brandName = (p.brand?.name || p.brandName || '').trim() || 'Unbranded';
      const stock = Number(p.currentStock ?? 0);
      const threshold = Number(p.lowStockThreshold ?? 5);
      const unitCost = Number(p.purchasePrice ?? p.salePrice ?? p.rate ?? 0);
      const prev = map.get(brandName) ?? {
        brandName,
        productCount: 0,
        totalStock: 0,
        lowStockCount: 0,
        stockValue: 0,
      };
      prev.productCount += 1;
      prev.totalStock += stock;
      if (p.isActivated !== false && stock <= threshold) {
        prev.lowStockCount += 1;
      }
      prev.stockValue += stock * unitCost;
      map.set(brandName, prev);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.totalStock - a.totalStock || b.productCount - a.productCount || a.brandName.localeCompare(b.brandName),
    );
  }, [productsState.items]);
  const lowStockCount = productsState.items.filter(
    (p) =>
      p.isActivated !== false &&
      Number(p.currentStock ?? 0) <= Number(p.lowStockThreshold ?? 5),
  ).length;
  const filteredBrands = brandsState.items.filter(
    (b) => !q || b.name.toLowerCase().includes(q) || (b.description ?? '').toLowerCase().includes(q),
  );
  const filteredCategories = categoriesState.list.filter(
    (c) =>
      (!q || c.name.toLowerCase().includes(q) || (c.type ?? '').toLowerCase().includes(q)) &&
      (!filterCategoryType || (c.type ?? '').toUpperCase() === filterCategoryType),
  );
  const filteredAccounts = accountsState.items.filter(
    (a: any) =>
      (!q || (a.name ?? '').toLowerCase().includes(q) || (a.code ?? '').toLowerCase().includes(q)) &&
      (!filterAccountType || (a.accountType ?? '').toUpperCase() === filterAccountType),
  );
  const filteredMovements = inventoryState.movements.filter((m) => {
    if (filterMovementType && m.movementType !== filterMovementType) return false;
    if (!q) return true;
    const prod =
      m.product ?? productsState.items.find((p) => p.id === m.productId);
    return (
      (prod?.name ?? '').toLowerCase().includes(q) ||
      (prod?.sku ?? '').toLowerCase().includes(q) ||
      (m.movementType ?? '').toLowerCase().includes(q) ||
      (m.notes ?? '').toLowerCase().includes(q)
    );
  });

  const paginatedProducts = paginateItems(filteredProducts, page, pageSize);
  const paginatedBrands = paginateItems(filteredBrands, page, pageSize);
  const paginatedCategories = paginateItems(filteredCategories, page, pageSize);
  const paginatedAccounts = paginateItems(filteredAccounts, page, pageSize);
  const paginatedMovements = paginateItems(filteredMovements, movementsPage, movementsPageSize);

  const currentPageIds =
    activeTab === 'products'
      ? paginatedProducts.map((p) => p.id)
      : activeTab === 'brands'
        ? paginatedBrands.map((b) => b.id)
        : activeTab === 'categories'
          ? paginatedCategories.map((c) => c.id)
          : activeTab === 'accounts'
            ? paginatedAccounts.map((a: any) => a.id)
            : [];

  const allPageSelected =
    currentPageIds.length > 0 && currentPageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...currentPageIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || bulkDeleting) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected item(s)?`)) return;
    setBulkDeleting(true);
    try {
      for (const id of selectedIds) {
        if (activeTab === 'products') await dispatch(deleteProduct(id)).unwrap();
        else if (activeTab === 'brands') await dispatch(deleteBrand(id)).unwrap();
        else if (activeTab === 'categories') await dispatch(deleteCategory(id)).unwrap();
        else if (activeTab === 'accounts') await dispatch(deleteAccount(id)).unwrap();
      }
      setSelectedIds([]);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to delete one or more selected items.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const tabs: { id: CatalogTab; label: string; count: number }[] = [
    { id: 'products', label: 'Products', count: productsState.items.length },
    { id: 'inventory', label: 'Inventory', count: lowStockCount },
    ...(brandManagementEnabled
      ? [{ id: 'brands' as const, label: 'Brands', count: brandsState.items.length }]
      : []),
    { id: 'categories', label: 'Categories', count: categoriesState.list.length },
    { id: 'accounts', label: 'Ledger Accounts', count: accountsState.items.length },
  ];

  const renderProductRow = (p: (typeof productsState.items)[number]) => {
    const isLow = Number(p.currentStock ?? 0) <= Number(p.lowStockThreshold ?? 5);
    return (
      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
        <td className="text-center">
          <input
            type="checkbox"
            checked={selectedIds.includes(p.id)}
            onChange={() => toggleSelectOne(p.id)}
            aria-label={`Select ${p.name}`}
          />
        </td>
        <td className="text-xs min-w-[240px] max-w-[360px]">
          <div className="font-semibold text-slate-950 break-words">{p.name}</div>
          {p.sku && <div className="text-[11px] font-mono text-slate-500 truncate">{p.sku}</div>}
        </td>
        <td className="text-xs text-slate-600 min-w-[110px] whitespace-nowrap">{p.category?.name ?? '—'}</td>
        {brandManagementEnabled && (
          <td className="text-xs text-slate-600 min-w-[110px] whitespace-nowrap">{p.brand?.name ?? '—'}</td>
        )}
        <td className="text-xs font-mono text-slate-600 whitespace-nowrap">{p.unit || 'Pieces'}</td>
        <td className="text-right font-mono text-slate-900 text-xs whitespace-nowrap">
          {formatINR(p.salePrice ?? p.rate ?? 0, false)}
        </td>
        <td className="text-right font-mono text-slate-600 text-xs whitespace-nowrap">
          {p.purchasePrice != null ? formatINR(p.purchasePrice, false) : '—'}
        </td>
        <td className="text-right font-mono text-xs whitespace-nowrap">
          <span className={isLow ? 'text-amber-700 font-bold' : 'text-slate-900'}>
            {Number(p.currentStock ?? 0)}
          </span>
          {isLow && (
            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 rounded-xs">
              Low
            </span>
          )}
        </td>
        <td className="text-right whitespace-nowrap">
          <button
            onClick={() => openStockModal(p.id, 'STOCK_IN')}
            className="text-[11px] font-semibold text-emerald-700 hover:underline mr-3"
          >
            Stock
          </button>
          <button
            onClick={() => openEditProduct(p)}
            className="text-[11px] font-semibold text-slate-900 hover:underline mr-3 inline-flex items-center gap-1"
          >
            <Pencil size={11} /> Edit
          </button>
          <button
            onClick={() => handleDeleteProduct(p.id)}
            disabled={deletingId === p.id}
            className="text-[11px] font-semibold text-red-600 hover:underline disabled:opacity-50"
          >
            {deletingId === p.id ? 'Deleting…' : 'Delete'}
          </button>
        </td>
      </tr>
    );
  };

  const renderCategoryRow = (c: (typeof categoriesState.list)[number]) => (
    <tr key={c.id} className="hover:bg-slate-50 transition-colors">
      <td className="text-center">
        <input
          type="checkbox"
          checked={selectedIds.includes(c.id)}
          onChange={() => toggleSelectOne(c.id)}
          aria-label={`Select ${c.name}`}
        />
      </td>
      <td className="font-semibold text-slate-950 text-xs">{c.name}</td>
      <td className="text-xs font-mono text-slate-600">{c.type}</td>
      <td className="text-xs font-mono text-slate-400">
        {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}
      </td>
      <td className="text-right whitespace-nowrap">
        <button
          onClick={() => openEditCategory(c)}
          className="text-[11px] font-semibold text-slate-900 hover:underline mr-3 inline-flex items-center gap-1"
        >
          <Pencil size={11} /> Edit
        </button>
        <button
          onClick={() => handleDeleteCategory(c.id)}
          disabled={deletingId === c.id}
          className="text-[11px] font-semibold text-red-600 hover:underline disabled:opacity-50"
        >
          {deletingId === c.id ? 'Deleting…' : 'Delete'}
        </button>
      </td>
    </tr>
  );

  const renderAccountRow = (a: any) => (
    <tr key={a.id} className="hover:bg-slate-50 transition-colors">
      <td className="text-center">
        <input
          type="checkbox"
          checked={selectedIds.includes(a.id)}
          onChange={() => toggleSelectOne(a.id)}
          aria-label={`Select ${a.name}`}
        />
      </td>
      <td className="font-mono text-xs text-slate-600">{a.code}</td>
      <td className="font-semibold text-slate-950 text-xs">{a.name}</td>
      <td className="text-xs font-mono text-slate-600">{a.accountType}</td>
      <td className="text-center">
        <span
          className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${
            (a.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE'
              ? 'bg-emerald-100 text-emerald-900'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          {a.status ?? 'ACTIVE'}
        </span>
      </td>
      <td className="text-right whitespace-nowrap">
        <button
          onClick={() => openEditAccount(a)}
          className="text-[11px] font-semibold text-slate-900 hover:underline mr-3 inline-flex items-center gap-1"
        >
          <Pencil size={11} /> Edit
        </button>
        <button
          onClick={() => handleDeleteAccount(a.id)}
          disabled={deletingId === a.id}
          className="text-[11px] font-semibold text-red-600 hover:underline disabled:opacity-50"
        >
          {deletingId === a.id ? 'Deleting…' : 'Delete'}
        </button>
      </td>
    </tr>
  );

  const renderErrorBanner = (message: string | undefined, retry: () => void) =>
    message ? (
      <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-xs">
        <span>Sync error: {message}</span>
        <button onClick={retry} className="font-semibold underline hover:no-underline">
          Retry
        </button>
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 p-6 rounded-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-950 tracking-tight">Catalog & Chart of Accounts</h1>
          <p className="text-xs text-slate-500 font-mono mt-1">
            Products & services, expense categories, and ledger accounts — synced with the server
          </p>
        </div>
      </div>

      {/* Product Code History Search */}
      <ProductHistoryPanel />

      {/* Tabs + search */}
      <div className="bg-white border border-slate-200 rounded-xs p-4 space-y-4">
        <div className="flex items-center gap-1 border-b border-slate-200 pb-3 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setPage(1);
                setSelectedIds([]);
              }}
              className={`px-3 py-1.5 text-xs font-mono rounded-xs transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white font-bold'
                  : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name, SKU, code..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                  setMovementsPage(1);
                }}
                className="w-full pl-9 pr-4 py-2 text-xs border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            {activeTab === 'categories' && (
              <select
                value={filterCategoryType}
                onChange={(e) => {
                  setFilterCategoryType(e.target.value);
                  setPage(1);
                }}
                className="text-xs px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
              >
                <option value="">All Types</option>
                {CATEGORY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'accounts' && (
              <select
                value={filterAccountType}
                onChange={(e) => {
                  setFilterAccountType(e.target.value);
                  setPage(1);
                }}
                className="text-xs px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
              >
                <option value="">All Account Types</option>
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            {(activeTab === 'products' || activeTab === 'inventory') && (
              <>
                <select
                  value={filterCategoryId}
                  onChange={(e) => {
                    setFilterCategoryId(e.target.value);
                    setPage(1);
                  }}
                  className="text-xs px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="">All Categories</option>
                  {categoriesState.list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={filterBrandId}
                  onChange={(e) => {
                    setFilterBrandId(e.target.value);
                    setPage(1);
                  }}
                  className="text-xs px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="">All Brands</option>
                  {brandFilterOptions.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                  <option value="__UNBRANDED__">Unbranded</option>
                </select>

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-2.5 py-2 border border-slate-200 rounded-xs cursor-pointer bg-slate-50">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => {
                      setLowStockOnly(e.target.checked);
                      setPage(1);
                    }}
                  />
                  <span>Low Stock Only</span>
                </label>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">

            {selectedIds.length > 0 && activeTab !== 'inventory' && (
              <div className="flex items-center gap-2 mr-1">
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  disabled={bulkDeleting}
                  className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold px-3 py-2 rounded-xs transition-colors"
                >
                  {bulkDeleting ? 'Deleting…' : `Delete Selected (${selectedIds.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs text-slate-500 hover:text-slate-900 underline"
                >
                  Clear
                </button>
              </div>
            )}

            {activeTab === 'products' && (
              <>
                <button
                  type="button"
                  onClick={handleExportProducts}
                  disabled={productsState.items.length === 0}
                  className="border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold px-3 py-2 rounded-xs flex items-center gap-1.5 transition-colors"
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsImportProductsOpen(true)}
                  className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold px-3 py-2 rounded-xs flex items-center gap-1.5 transition-colors"
                >
                  <Upload size={14} />
                  <span>Import CSV</span>
                </button>
              </>
            )}
            <button
              onClick={() => {
                if (activeTab === 'products') openAddProduct();
                else if (activeTab === 'inventory')
                  openStockModal(productsState.items[0]?.id || '', 'STOCK_IN');
                else if (activeTab === 'brands') openAddBrand();
                else if (activeTab === 'categories') openAddCategory();
                else openAddAccount();
              }}
              id={`add-${activeTab}-btn`}
              className="bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-xs flex items-center gap-2 transition-colors"
            >
              <Plus size={14} />
              <span>
                {activeTab === 'products'
                  ? 'Add Product'
                  : activeTab === 'inventory'
                    ? 'Record Stock Movement'
                    : activeTab === 'brands'
                      ? 'Add Brand'
                      : activeTab === 'categories'
                        ? 'Add Category'
                        : 'Add Ledger Account'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Products table */}
      {activeTab === 'products' && (
        <>
          {renderErrorBanner(productsState.error, () => dispatch(fetchProducts({ force: true })))}
          <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left swiss-table border-collapse">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all products on page"
                      />
                    </th>
                    <th className="min-w-[240px]">Product / SKU</th>
                    <th className="min-w-[110px]">Category</th>
                    {brandManagementEnabled && <th className="min-w-[110px]">Brand</th>}
                    <th className="w-20 whitespace-nowrap">Unit</th>
                    <th className="text-right w-28 whitespace-nowrap">Sale Price</th>
                    <th className="text-right w-28 whitespace-nowrap">Purchase Price</th>
                    <th className="text-right w-28 whitespace-nowrap">Stock</th>
                    <th className="text-right w-44 whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {productsState.loading && productsState.items.length === 0 && (
                    <tr>
                      <td
                        colSpan={brandManagementEnabled ? 9 : 8}
                        className="py-8 text-center text-xs text-slate-500 font-mono"
                      >
                        Loading products from server…
                      </td>
                    </tr>
                  )}
                  {!productsState.loading && filteredProducts.length === 0 && (
                    <tr>
                      <td
                        colSpan={brandManagementEnabled ? 9 : 8}
                        className="py-8 text-center text-xs text-slate-500 font-mono"
                      >
                        No products found. Use “Add Product” to create the first record.
                      </td>
                    </tr>
                  )}
                  {paginatedProducts.map(renderProductRow)}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredProducts.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </>
      )}

      {/* Inventory Tab */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xs p-4">
              <div className="text-[11px] font-mono uppercase text-slate-500">Tracked Products</div>
              <div className="text-xl font-bold text-slate-950 font-mono mt-1">
                {productsState.items.length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xs p-4">
              <div className="text-[11px] font-mono uppercase text-slate-500 flex items-center gap-1.5">
                <AlertTriangle size={12} className="text-amber-600" />
                <span>Low Stock Alerts</span>
              </div>
              <div className="text-xl font-bold text-amber-700 font-mono mt-1">
                {lowStockCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xs p-4">
              <div className="text-[11px] font-mono uppercase text-slate-500">Total Stock Units</div>
              <div className="text-xl font-bold text-slate-950 font-mono mt-1">
                {productsState.items.reduce((acc, p) => acc + Number(p.currentStock ?? 0), 0)}
              </div>
            </div>
          </div>

          {/* Stock by Brand Summary */}
          <div className="bg-white border border-slate-200 rounded-xs p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase font-mono text-slate-800">
                  Stock by Brand
                </h3>
                <p className="text-[11px] text-slate-500">
                  Click a brand card to filter the stock list below
                </p>
              </div>
              {filterBrandId && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterBrandId('');
                    setPage(1);
                  }}
                  className="text-[11px] font-mono font-semibold text-slate-700 hover:text-slate-950 underline"
                >
                  Show All Brands
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {stockByBrand.map((b) => {
                const filterVal = b.brandName === 'Unbranded' ? '__UNBRANDED__' : b.brandName;
                const isActive = filterBrandId === filterVal;
                return (
                  <button
                    key={b.brandName}
                    type="button"
                    onClick={() => {
                      setFilterBrandId(isActive ? '' : filterVal);
                      setPage(1);
                    }}
                    className={`text-left p-3 rounded-xs border transition-colors ${
                      isActive
                        ? 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{b.brandName}</span>
                      {b.lowStockCount > 0 && (
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded-xs ${
                            isActive ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {b.lowStockCount} low
                        </span>
                      )}
                    </div>
                    <div className={`text-lg font-bold font-mono mt-1 ${isActive ? 'text-white' : 'text-slate-950'}`}>
                      {b.totalStock} <span className="text-[10px] font-normal opacity-75">units</span>
                    </div>
                    <div className={`text-[10px] font-mono mt-0.5 ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                      {b.productCount} SKUs • {formatINR(b.stockValue)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase font-mono text-slate-800">
                Current Stock Levels {filterBrandId ? `— ${filterBrandId === '__UNBRANDED__' ? 'Unbranded' : filterBrandId}` : ''}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left swiss-table border-collapse">
                <thead>
                  <tr>
                    <th className="min-w-[240px]">Product</th>
                    <th className="min-w-[110px]">Brand</th>
                    <th className="min-w-[120px]">SKU</th>
                    <th className="text-right w-28 whitespace-nowrap">Opening</th>
                    <th className="text-right w-28 whitespace-nowrap">Current</th>
                    <th className="text-right w-28 whitespace-nowrap">Alert At</th>
                    <th className="text-right w-56 whitespace-nowrap">Quick Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedProducts.map((p) => {
                    const isLow = Number(p.currentStock ?? 0) <= Number(p.lowStockThreshold ?? 5);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="text-xs font-semibold text-slate-950">{p.name}</td>
                        <td className="text-xs font-mono text-slate-700">
                          {p.brand?.name || p.brandName || '—'}
                        </td>
                        <td className="text-xs font-mono text-slate-500">{p.sku ?? '—'}</td>
                        <td className="text-right text-xs font-mono text-slate-600">
                          {Number(p.openingStock ?? 0)}
                        </td>
                        <td className="text-right text-xs font-mono font-bold">
                          <span className={isLow ? 'text-amber-700' : 'text-slate-950'}>
                            {Number(p.currentStock ?? 0)} {p.unit || 'Pieces'}
                          </span>
                        </td>
                        <td className="text-right text-xs font-mono text-slate-500">
                          {Number(p.lowStockThreshold ?? 5)}
                        </td>
                        <td className="text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openStockModal(p.id, 'STOCK_IN')}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <ArrowDownLeft size={11} /> In
                          </button>
                          <button
                            onClick={() => openStockModal(p.id, 'STOCK_OUT')}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                          >
                            <ArrowUpRight size={11} /> Out
                          </button>
                          <button
                            onClick={() => openStockModal(p.id, 'ADJUSTMENT')}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:underline"
                          >
                            <SlidersHorizontal size={11} /> Adjust
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-slate-500 font-mono">
                        No products available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredProducts.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase font-mono text-slate-800">
                Stock Movement History
              </h3>
              <div className="flex items-center gap-2">
                <select
                  value={filterMovementType}
                  onChange={(e) => {
                    setFilterMovementType(e.target.value);
                    setMovementsPage(1);
                  }}
                  className="text-xs px-2.5 py-1 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="">All Movement Types</option>
                  {['OPENING', 'STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'SALE_INVOICE', 'SALE_RETURN', 'PURCHASE_BILL', 'PURCHASE_RETURN'].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => dispatch(fetchInventoryMovements({ force: true }))}
                  className="text-[11px] font-mono text-slate-600 hover:text-slate-950 underline"
                >
                  Refresh
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left swiss-table border-collapse">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Type</th>
                    <th className="text-right w-24">Change</th>
                    <th className="text-right w-24">Balance</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="text-xs font-mono text-slate-500">
                        {new Date(m.createdAt).toLocaleString()}
                      </td>
                      <td className="text-xs font-semibold text-slate-900">
                        {m.product?.name ??
                          productsState.items.find((p) => p.id === m.productId)?.name ??
                          m.productId}
                      </td>
                      <td className="text-xs font-mono">{m.movementType}</td>
                      <td
                        className={`text-right text-xs font-mono font-semibold ${
                          m.quantityChange >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                      </td>
                      <td className="text-right text-xs font-mono text-slate-900">
                        {m.balanceAfter}
                      </td>
                      <td className="text-xs text-slate-600">{m.notes ?? '—'}</td>
                    </tr>
                  ))}
                  {filteredMovements.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-slate-500 font-mono">
                        No stock movements recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredMovements.length}
              page={movementsPage}
              pageSize={movementsPageSize}
              onPageChange={setMovementsPage}
              onPageSizeChange={setMovementsPageSize}
            />
          </div>
        </div>
      )}

      {/* Brands Tab (only when Brand Management module is enabled) */}
      {activeTab === 'brands' && brandManagementEnabled && (
        <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left swiss-table border-collapse">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAllPage}
                      aria-label="Select all brands on page"
                    />
                  </th>
                  <th>Brand Name</th>
                  <th>Description</th>
                  <th className="text-center w-24">Status</th>
                  <th className="text-right w-36">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedBrands.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(b.id)}
                        onChange={() => toggleSelectOne(b.id)}
                        aria-label={`Select ${b.name}`}
                      />
                    </td>
                    <td className="text-xs font-semibold text-slate-950">{b.name}</td>
                    <td className="text-xs text-slate-600">{b.description || '—'}</td>
                    <td className="text-center">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-xs ${
                          b.isActive
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {b.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <button
                        onClick={() => openEditBrand(b)}
                        className="text-[11px] font-semibold text-slate-900 hover:underline mr-3 inline-flex items-center gap-1"
                      >
                        <Pencil size={11} /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteBrand(b.id)}
                        disabled={deletingId === b.id}
                        className="text-[11px] font-semibold text-red-600 hover:underline disabled:opacity-50"
                      >
                        {deletingId === b.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredBrands.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500 font-mono">
                      No brands found. Use “Add Brand” to create one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredBrands.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* Categories table */}
      {activeTab === 'categories' && (
        <>
          {renderErrorBanner(categoriesState.error?.message, () =>
            dispatch(fetchCategories({ page: 1, limit: 100 })),
          )}
          <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left swiss-table border-collapse">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all categories on page"
                      />
                    </th>
                    <th>Category Name</th>
                    <th className="w-32">Type</th>
                    <th className="w-32">Created</th>
                    <th className="text-right w-36">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categoriesState.listStatus === 'loading' && categoriesState.list.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs text-slate-500 font-mono">
                        Loading categories from server…
                      </td>
                    </tr>
                  )}
                  {categoriesState.listStatus !== 'loading' && filteredCategories.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs text-slate-500 font-mono">
                        No categories found. Use “Add Category” to create the first record.
                      </td>
                    </tr>
                  )}
                  {paginatedCategories.map(renderCategoryRow)}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredCategories.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </>
      )}

      {/* Accounts table */}
      {activeTab === 'accounts' && (
        <>
          {renderErrorBanner(accountsState.error, () => dispatch(fetchAccounts()))}
          <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left swiss-table border-collapse">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all accounts on page"
                      />
                    </th>
                    <th className="w-28">Code</th>
                    <th>Account Name</th>
                    <th className="w-32">Type</th>
                    <th className="text-center w-28">Status</th>
                    <th className="text-right w-36">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accountsState.status === 'loading' && accountsState.items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500 font-mono">
                        Loading ledger accounts from server…
                      </td>
                    </tr>
                  )}
                  {accountsState.status !== 'loading' && filteredAccounts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500 font-mono">
                        No ledger accounts found. Use “Add Ledger Account” to create the first one.
                      </td>
                    </tr>
                  )}
                  {paginatedAccounts.map(renderAccountRow)}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredAccounts.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </>
      )}

      {/* Product modal */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight">
                  {editProductId ? 'Edit Product' : 'Add Product'}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {editProductId ? 'PATCH /products/{id}' : 'POST /products'}
                </p>
              </div>
              <button
                onClick={() => setIsProductModalOpen(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleProductSubmit} className="p-6 space-y-4 text-xs">
              {productError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs">
                  {productError}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Precision Spindle Assembly"
                  value={productForm.name}
                  onChange={setProductField('name')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-medium text-slate-700">SKU / Product Code</label>
                  {!editProductId && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.autoGenerateSku}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            autoGenerateSku: e.target.checked,
                          }))
                        }
                      />
                      <span>Auto-generate</span>
                    </label>
                  )}
                </div>
                <input
                  type="text"
                  placeholder={
                    !editProductId && productForm.autoGenerateSku
                      ? 'Auto-generated if left blank'
                      : 'e.g. PRD-1001'
                  }
                  value={productForm.sku}
                  onChange={(e) =>
                    setProductForm((prev) => ({
                      ...prev,
                      sku: e.target.value.toUpperCase(),
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className={`grid gap-3 ${brandManagementEnabled ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={productForm.categoryId}
                    onChange={setProductField('categoryId')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white"
                  >
                    <option value="">None</option>
                    {categoriesState.list.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {brandManagementEnabled && (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Brand</label>
                    <select
                      value={productForm.brandId}
                      onChange={setProductField('brandId')}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white"
                    >
                      <option value="">None</option>
                      {brandsState.items.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sale Price (₹) *</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={productForm.salePrice}
                    onChange={setProductField('salePrice')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Purchase Price (₹)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Optional"
                    value={productForm.purchasePrice}
                    onChange={setProductField('purchasePrice')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Unit</label>
                  <select
                    value={productForm.unit}
                    onChange={setProductField('unit')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white font-mono"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {editProductId ? 'Current Stock' : 'Opening Stock'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={productForm.openingStock}
                    onChange={setProductField('openingStock')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProductSpecs((prev) => !prev)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline"
                >
                  {showProductSpecs
                    ? 'Hide Category Specifications & Price Breakdown'
                    : '+ Category Specifications & Price Breakdown (Optional)'}
                </button>
              </div>

              {showProductSpecs && (
                <div className="space-y-3 p-3 bg-slate-50 border border-slate-200 rounded-xs max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Product Type</label>
                      <select
                        value={productForm.productCategory}
                        onChange={setProductField('productCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs bg-white"
                      >
                        <option value="">General</option>
                        <option value="Tyres">Tyres</option>
                        <option value="Batteries">Batteries</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Segment (2W/4W)</label>
                      <input
                        type="text"
                        placeholder="Scooter / MC / 2W / 4W"
                        value={productForm.vehicleCategory}
                        onChange={setProductField('vehicleCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Series</label>
                      <input
                        type="text"
                        placeholder="PRO / FLO / BLACK"
                        value={productForm.productSeries}
                        onChange={setProductField('productSeries')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Brand Name</label>
                      <input
                        type="text"
                        placeholder="Michelin / Amaron / Exide"
                        value={productForm.brandName}
                        onChange={setProductField('brandName')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">HSN/SAC</label>
                      <input
                        type="text"
                        placeholder="40111010 / 85071000"
                        value={productForm.hsn}
                        onChange={setProductField('hsn')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">GST %</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="18"
                        value={productForm.gstRate}
                        onChange={setProductField('gstRate')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                  </div>

                  {productForm.productCategory !== 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Tyre Size</label>
                          <input
                            type="text"
                            placeholder="90/100-10"
                            value={productForm.tyreSize}
                            onChange={setProductField('tyreSize')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Position</label>
                          <input
                            type="text"
                            placeholder="F/R / Front / Rear"
                            value={productForm.fitmentPosition}
                            onChange={setProductField('fitmentPosition')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">LI / SI</label>
                          <input
                            type="text"
                            placeholder="53J"
                            value={productForm.liSi}
                            onChange={setProductField('liSi')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">TL / TT</label>
                          <input
                            type="text"
                            placeholder="TL / TT"
                            value={productForm.tyreType}
                            onChange={setProductField('tyreType')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pattern</label>
                          <input
                            type="text"
                            placeholder="PILOT STREET 2"
                            value={productForm.pattern}
                            onChange={setProductField('pattern')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Fitment Guide</label>
                          <input
                            type="text"
                            placeholder="Activa, Dio, Pulsar..."
                            value={productForm.fitmentGuide}
                            onChange={setProductField('fitmentGuide')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {productForm.productCategory === 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Capacity (Ah/VA)</label>
                          <input
                            type="text"
                            placeholder="35 Ah / 800 VA"
                            value={productForm.batteryCapacity}
                            onChange={setProductField('batteryCapacity')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Warranty</label>
                          <input
                            type="text"
                            placeholder="60 (30+30) / 42F+35P"
                            value={productForm.warrantySummary}
                            onChange={setProductField('warrantySummary')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Free (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyFreeMonths}
                            onChange={setProductField('warrantyFreeMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pro-Rata (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyProrataMonths}
                            onChange={setProductField('warrantyProrataMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={productForm.isFactoryActivated}
                          onChange={(e) =>
                            setProductForm((prev) => ({
                              ...prev,
                              isFactoryActivated: e.target.checked,
                            }))
                          }
                        />
                        <span>Factory Activated / Fully Charged</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-1 border-t border-slate-200">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Basic Price</label>
                      <input type="number" step="any" min="0" value={productForm.basicPrice} onChange={setProductField('basicPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tube Price</label>
                      <input type="number" step="any" min="0" value={productForm.tubePrice} onChange={setProductField('tubePrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">EPR Charges</label>
                      <input type="number" step="any" min="0" value={productForm.eprCharges} onChange={setProductField('eprCharges')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NLP</label>
                      <input type="number" step="any" min="0" value={productForm.nlp} onChange={setProductField('nlp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Dealer Price</label>
                      <input type="number" step="any" min="0" value={productForm.dealerPrice} onChange={setProductField('dealerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Retailer Price</label>
                      <input type="number" step="any" min="0" value={productForm.retailerPrice} onChange={setProductField('retailerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">RCP</label>
                      <input type="number" step="any" min="0" value={productForm.rcp} onChange={setProductField('rcp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">MRP</label>
                      <input type="number" step="any" min="0" value={productForm.mrp} onChange={setProductField('mrp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Effective Date</label>
                      <input type="date" value={productForm.priceListEffectiveDate} onChange={setProductField('priceListEffectiveDate')} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-700 pt-4">
                      <input
                        type="checkbox"
                        checked={productForm.priceIncludesGst}
                        onChange={(e) =>
                          setProductForm((prev) => ({ ...prev, priceIncludesGst: e.target.checked }))
                        }
                      />
                      <span>Price Includes GST</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={productSubmitting}
                  className="px-5 py-2 bg-slate-950 text-white hover:bg-slate-800 rounded-xs font-semibold disabled:opacity-50"
                >
                  {productSubmitting ? 'Saving…' : editProductId ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Brand modal */}
      {isBrandModalOpen && brandManagementEnabled && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950 tracking-tight">
                {editBrandId ? 'Edit Brand' : 'Add Brand'}
              </h3>
              <button
                onClick={() => setIsBrandModalOpen(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleBrandSubmit} className="p-6 space-y-4 text-xs">
              {brandError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs">
                  {brandError}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Brand Name *</label>
                <input
                  type="text"
                  required
                  value={brandForm.name}
                  onChange={(e) => setBrandForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Bosch"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={brandForm.description}
                  onChange={(e) =>
                    setBrandForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
              <div className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProductSpecs((prev) => !prev)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline"
                >
                  {showProductSpecs
                    ? 'Hide Category Specifications & Price Breakdown'
                    : '+ Category Specifications & Price Breakdown (Optional)'}
                </button>
              </div>

              {showProductSpecs && (
                <div className="space-y-3 p-3 bg-slate-50 border border-slate-200 rounded-xs max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Product Type</label>
                      <select
                        value={productForm.productCategory}
                        onChange={setProductField('productCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs bg-white"
                      >
                        <option value="">General</option>
                        <option value="Tyres">Tyres</option>
                        <option value="Batteries">Batteries</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Segment (2W/4W)</label>
                      <input
                        type="text"
                        placeholder="Scooter / MC / 2W / 4W"
                        value={productForm.vehicleCategory}
                        onChange={setProductField('vehicleCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Series</label>
                      <input
                        type="text"
                        placeholder="PRO / FLO / BLACK"
                        value={productForm.productSeries}
                        onChange={setProductField('productSeries')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Brand Name</label>
                      <input
                        type="text"
                        placeholder="Michelin / Amaron / Exide"
                        value={productForm.brandName}
                        onChange={setProductField('brandName')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">HSN/SAC</label>
                      <input
                        type="text"
                        placeholder="40111010 / 85071000"
                        value={productForm.hsn}
                        onChange={setProductField('hsn')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">GST %</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="18"
                        value={productForm.gstRate}
                        onChange={setProductField('gstRate')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                  </div>

                  {productForm.productCategory !== 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Tyre Size</label>
                          <input
                            type="text"
                            placeholder="90/100-10"
                            value={productForm.tyreSize}
                            onChange={setProductField('tyreSize')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Position</label>
                          <input
                            type="text"
                            placeholder="F/R / Front / Rear"
                            value={productForm.fitmentPosition}
                            onChange={setProductField('fitmentPosition')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">LI / SI</label>
                          <input
                            type="text"
                            placeholder="53J"
                            value={productForm.liSi}
                            onChange={setProductField('liSi')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">TL / TT</label>
                          <input
                            type="text"
                            placeholder="TL / TT"
                            value={productForm.tyreType}
                            onChange={setProductField('tyreType')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pattern</label>
                          <input
                            type="text"
                            placeholder="PILOT STREET 2"
                            value={productForm.pattern}
                            onChange={setProductField('pattern')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Fitment Guide</label>
                          <input
                            type="text"
                            placeholder="Activa, Dio, Pulsar..."
                            value={productForm.fitmentGuide}
                            onChange={setProductField('fitmentGuide')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {productForm.productCategory === 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Capacity (Ah/VA)</label>
                          <input
                            type="text"
                            placeholder="35 Ah / 800 VA"
                            value={productForm.batteryCapacity}
                            onChange={setProductField('batteryCapacity')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Warranty</label>
                          <input
                            type="text"
                            placeholder="60 (30+30) / 42F+35P"
                            value={productForm.warrantySummary}
                            onChange={setProductField('warrantySummary')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Free (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyFreeMonths}
                            onChange={setProductField('warrantyFreeMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pro-Rata (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyProrataMonths}
                            onChange={setProductField('warrantyProrataMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={productForm.isFactoryActivated}
                          onChange={(e) =>
                            setProductForm((prev) => ({
                              ...prev,
                              isFactoryActivated: e.target.checked,
                            }))
                          }
                        />
                        <span>Factory Activated / Fully Charged</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-1 border-t border-slate-200">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Basic Price</label>
                      <input type="number" step="any" min="0" value={productForm.basicPrice} onChange={setProductField('basicPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tube Price</label>
                      <input type="number" step="any" min="0" value={productForm.tubePrice} onChange={setProductField('tubePrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">EPR Charges</label>
                      <input type="number" step="any" min="0" value={productForm.eprCharges} onChange={setProductField('eprCharges')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NLP</label>
                      <input type="number" step="any" min="0" value={productForm.nlp} onChange={setProductField('nlp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Dealer Price</label>
                      <input type="number" step="any" min="0" value={productForm.dealerPrice} onChange={setProductField('dealerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Retailer Price</label>
                      <input type="number" step="any" min="0" value={productForm.retailerPrice} onChange={setProductField('retailerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">RCP</label>
                      <input type="number" step="any" min="0" value={productForm.rcp} onChange={setProductField('rcp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">MRP</label>
                      <input type="number" step="any" min="0" value={productForm.mrp} onChange={setProductField('mrp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Effective Date</label>
                      <input type="date" value={productForm.priceListEffectiveDate} onChange={setProductField('priceListEffectiveDate')} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-700 pt-4">
                      <input
                        type="checkbox"
                        checked={productForm.priceIncludesGst}
                        onChange={(e) =>
                          setProductForm((prev) => ({ ...prev, priceIncludesGst: e.target.checked }))
                        }
                      />
                      <span>Price Includes GST</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsBrandModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={brandSubmitting}
                  className="px-5 py-2 bg-slate-950 text-white hover:bg-slate-800 rounded-xs font-semibold disabled:opacity-50"
                >
                  {brandSubmitting ? 'Saving…' : editBrandId ? 'Update Brand' : 'Save Brand'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movement modal */}
      {isStockModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950 tracking-tight">
                Record Stock Movement
              </h3>
              <button
                onClick={() => setIsStockModalOpen(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleStockSubmit} className="p-6 space-y-4 text-xs">
              {stockError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs">
                  {stockError}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Product *</label>
                <select
                  required
                  value={stockForm.productId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const p = productsState.items.find((item) => item.id === nextId);
                    setStockForm((prev) => ({
                      ...prev,
                      productId: nextId,
                      targetStock: p ? String(p.currentStock ?? 0) : '',
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="">Select product...</option>
                  {productsState.items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock: {Number(p.currentStock ?? 0)} {p.unit || 'Pieces'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Movement Type *</label>
                <select
                  value={stockForm.mode}
                  onChange={(e) =>
                    setStockForm((prev) => ({
                      ...prev,
                      mode: e.target.value as 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT',
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="STOCK_IN">Stock In (+)</option>
                  <option value="STOCK_OUT">Stock Out (-)</option>
                  <option value="ADJUSTMENT">Stock Adjustment (Set Physical Count)</option>
                </select>
              </div>
              {stockForm.mode === 'ADJUSTMENT' ? (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    New Physical Stock Count *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={stockForm.targetStock}
                    onChange={(e) =>
                      setStockForm((prev) => ({ ...prev, targetStock: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    value={stockForm.quantity}
                    onChange={(e) =>
                      setStockForm((prev) => ({ ...prev, quantity: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={stockForm.notes}
                  onChange={(e) => setStockForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Reason / reference (optional)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
              <div className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProductSpecs((prev) => !prev)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline"
                >
                  {showProductSpecs
                    ? 'Hide Category Specifications & Price Breakdown'
                    : '+ Category Specifications & Price Breakdown (Optional)'}
                </button>
              </div>

              {showProductSpecs && (
                <div className="space-y-3 p-3 bg-slate-50 border border-slate-200 rounded-xs max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Product Type</label>
                      <select
                        value={productForm.productCategory}
                        onChange={setProductField('productCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs bg-white"
                      >
                        <option value="">General</option>
                        <option value="Tyres">Tyres</option>
                        <option value="Batteries">Batteries</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Segment (2W/4W)</label>
                      <input
                        type="text"
                        placeholder="Scooter / MC / 2W / 4W"
                        value={productForm.vehicleCategory}
                        onChange={setProductField('vehicleCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Series</label>
                      <input
                        type="text"
                        placeholder="PRO / FLO / BLACK"
                        value={productForm.productSeries}
                        onChange={setProductField('productSeries')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Brand Name</label>
                      <input
                        type="text"
                        placeholder="Michelin / Amaron / Exide"
                        value={productForm.brandName}
                        onChange={setProductField('brandName')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">HSN/SAC</label>
                      <input
                        type="text"
                        placeholder="40111010 / 85071000"
                        value={productForm.hsn}
                        onChange={setProductField('hsn')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">GST %</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="18"
                        value={productForm.gstRate}
                        onChange={setProductField('gstRate')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                  </div>

                  {productForm.productCategory !== 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Tyre Size</label>
                          <input
                            type="text"
                            placeholder="90/100-10"
                            value={productForm.tyreSize}
                            onChange={setProductField('tyreSize')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Position</label>
                          <input
                            type="text"
                            placeholder="F/R / Front / Rear"
                            value={productForm.fitmentPosition}
                            onChange={setProductField('fitmentPosition')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">LI / SI</label>
                          <input
                            type="text"
                            placeholder="53J"
                            value={productForm.liSi}
                            onChange={setProductField('liSi')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">TL / TT</label>
                          <input
                            type="text"
                            placeholder="TL / TT"
                            value={productForm.tyreType}
                            onChange={setProductField('tyreType')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pattern</label>
                          <input
                            type="text"
                            placeholder="PILOT STREET 2"
                            value={productForm.pattern}
                            onChange={setProductField('pattern')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Fitment Guide</label>
                          <input
                            type="text"
                            placeholder="Activa, Dio, Pulsar..."
                            value={productForm.fitmentGuide}
                            onChange={setProductField('fitmentGuide')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {productForm.productCategory === 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Capacity (Ah/VA)</label>
                          <input
                            type="text"
                            placeholder="35 Ah / 800 VA"
                            value={productForm.batteryCapacity}
                            onChange={setProductField('batteryCapacity')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Warranty</label>
                          <input
                            type="text"
                            placeholder="60 (30+30) / 42F+35P"
                            value={productForm.warrantySummary}
                            onChange={setProductField('warrantySummary')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Free (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyFreeMonths}
                            onChange={setProductField('warrantyFreeMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pro-Rata (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyProrataMonths}
                            onChange={setProductField('warrantyProrataMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={productForm.isFactoryActivated}
                          onChange={(e) =>
                            setProductForm((prev) => ({
                              ...prev,
                              isFactoryActivated: e.target.checked,
                            }))
                          }
                        />
                        <span>Factory Activated / Fully Charged</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-1 border-t border-slate-200">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Basic Price</label>
                      <input type="number" step="any" min="0" value={productForm.basicPrice} onChange={setProductField('basicPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tube Price</label>
                      <input type="number" step="any" min="0" value={productForm.tubePrice} onChange={setProductField('tubePrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">EPR Charges</label>
                      <input type="number" step="any" min="0" value={productForm.eprCharges} onChange={setProductField('eprCharges')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NLP</label>
                      <input type="number" step="any" min="0" value={productForm.nlp} onChange={setProductField('nlp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Dealer Price</label>
                      <input type="number" step="any" min="0" value={productForm.dealerPrice} onChange={setProductField('dealerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Retailer Price</label>
                      <input type="number" step="any" min="0" value={productForm.retailerPrice} onChange={setProductField('retailerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">RCP</label>
                      <input type="number" step="any" min="0" value={productForm.rcp} onChange={setProductField('rcp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">MRP</label>
                      <input type="number" step="any" min="0" value={productForm.mrp} onChange={setProductField('mrp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Effective Date</label>
                      <input type="date" value={productForm.priceListEffectiveDate} onChange={setProductField('priceListEffectiveDate')} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-700 pt-4">
                      <input
                        type="checkbox"
                        checked={productForm.priceIncludesGst}
                        onChange={(e) =>
                          setProductForm((prev) => ({ ...prev, priceIncludesGst: e.target.checked }))
                        }
                      />
                      <span>Price Includes GST</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsStockModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stockSubmitting}
                  className="px-5 py-2 bg-slate-950 text-white hover:bg-slate-800 rounded-xs font-semibold disabled:opacity-50"
                >
                  {stockSubmitting ? 'Saving…' : 'Apply Stock Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight">
                  {editCategoryId ? 'Edit Category' : 'Add Category'}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {editCategoryId ? 'PATCH /categories/{id}' : 'POST /categories'}
                </p>
              </div>
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCategorySubmit} className="p-6 space-y-4 text-xs">
              {categoryError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs">
                  {categoryError}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rent & Facilities"
                  value={categoryForm.name}
                  onChange={setCategoryField('name')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Type *</label>
                <select
                  value={categoryForm.type}
                  onChange={setCategoryField('type')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white font-mono"
                >
                  {CATEGORY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProductSpecs((prev) => !prev)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline"
                >
                  {showProductSpecs
                    ? 'Hide Category Specifications & Price Breakdown'
                    : '+ Category Specifications & Price Breakdown (Optional)'}
                </button>
              </div>

              {showProductSpecs && (
                <div className="space-y-3 p-3 bg-slate-50 border border-slate-200 rounded-xs max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Product Type</label>
                      <select
                        value={productForm.productCategory}
                        onChange={setProductField('productCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs bg-white"
                      >
                        <option value="">General</option>
                        <option value="Tyres">Tyres</option>
                        <option value="Batteries">Batteries</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Segment (2W/4W)</label>
                      <input
                        type="text"
                        placeholder="Scooter / MC / 2W / 4W"
                        value={productForm.vehicleCategory}
                        onChange={setProductField('vehicleCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Series</label>
                      <input
                        type="text"
                        placeholder="PRO / FLO / BLACK"
                        value={productForm.productSeries}
                        onChange={setProductField('productSeries')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Brand Name</label>
                      <input
                        type="text"
                        placeholder="Michelin / Amaron / Exide"
                        value={productForm.brandName}
                        onChange={setProductField('brandName')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">HSN/SAC</label>
                      <input
                        type="text"
                        placeholder="40111010 / 85071000"
                        value={productForm.hsn}
                        onChange={setProductField('hsn')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">GST %</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="18"
                        value={productForm.gstRate}
                        onChange={setProductField('gstRate')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                  </div>

                  {productForm.productCategory !== 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Tyre Size</label>
                          <input
                            type="text"
                            placeholder="90/100-10"
                            value={productForm.tyreSize}
                            onChange={setProductField('tyreSize')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Position</label>
                          <input
                            type="text"
                            placeholder="F/R / Front / Rear"
                            value={productForm.fitmentPosition}
                            onChange={setProductField('fitmentPosition')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">LI / SI</label>
                          <input
                            type="text"
                            placeholder="53J"
                            value={productForm.liSi}
                            onChange={setProductField('liSi')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">TL / TT</label>
                          <input
                            type="text"
                            placeholder="TL / TT"
                            value={productForm.tyreType}
                            onChange={setProductField('tyreType')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pattern</label>
                          <input
                            type="text"
                            placeholder="PILOT STREET 2"
                            value={productForm.pattern}
                            onChange={setProductField('pattern')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Fitment Guide</label>
                          <input
                            type="text"
                            placeholder="Activa, Dio, Pulsar..."
                            value={productForm.fitmentGuide}
                            onChange={setProductField('fitmentGuide')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {productForm.productCategory === 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Capacity (Ah/VA)</label>
                          <input
                            type="text"
                            placeholder="35 Ah / 800 VA"
                            value={productForm.batteryCapacity}
                            onChange={setProductField('batteryCapacity')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Warranty</label>
                          <input
                            type="text"
                            placeholder="60 (30+30) / 42F+35P"
                            value={productForm.warrantySummary}
                            onChange={setProductField('warrantySummary')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Free (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyFreeMonths}
                            onChange={setProductField('warrantyFreeMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pro-Rata (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyProrataMonths}
                            onChange={setProductField('warrantyProrataMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={productForm.isFactoryActivated}
                          onChange={(e) =>
                            setProductForm((prev) => ({
                              ...prev,
                              isFactoryActivated: e.target.checked,
                            }))
                          }
                        />
                        <span>Factory Activated / Fully Charged</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-1 border-t border-slate-200">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Basic Price</label>
                      <input type="number" step="any" min="0" value={productForm.basicPrice} onChange={setProductField('basicPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tube Price</label>
                      <input type="number" step="any" min="0" value={productForm.tubePrice} onChange={setProductField('tubePrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">EPR Charges</label>
                      <input type="number" step="any" min="0" value={productForm.eprCharges} onChange={setProductField('eprCharges')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NLP</label>
                      <input type="number" step="any" min="0" value={productForm.nlp} onChange={setProductField('nlp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Dealer Price</label>
                      <input type="number" step="any" min="0" value={productForm.dealerPrice} onChange={setProductField('dealerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Retailer Price</label>
                      <input type="number" step="any" min="0" value={productForm.retailerPrice} onChange={setProductField('retailerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">RCP</label>
                      <input type="number" step="any" min="0" value={productForm.rcp} onChange={setProductField('rcp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">MRP</label>
                      <input type="number" step="any" min="0" value={productForm.mrp} onChange={setProductField('mrp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Effective Date</label>
                      <input type="date" value={productForm.priceListEffectiveDate} onChange={setProductField('priceListEffectiveDate')} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-700 pt-4">
                      <input
                        type="checkbox"
                        checked={productForm.priceIncludesGst}
                        onChange={(e) =>
                          setProductForm((prev) => ({ ...prev, priceIncludesGst: e.target.checked }))
                        }
                      />
                      <span>Price Includes GST</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={categorySubmitting}
                  className="px-5 py-2 bg-slate-950 text-white hover:bg-slate-800 rounded-xs font-semibold disabled:opacity-50"
                >
                  {categorySubmitting ? 'Saving…' : editCategoryId ? 'Update Record' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account modal */}
      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950 tracking-tight">
                  {editAccountId ? 'Edit Ledger Account' : 'Add Ledger Account'}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {editAccountId ? 'PATCH /accounts/{id}' : 'POST /accounts'}
                </p>
              </div>
              <button
                onClick={() => setIsAccountModalOpen(false)}
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAccountSubmit} className="p-6 space-y-4 text-xs">
              {accountError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs">
                  {accountError}
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Code *</label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    placeholder="5000"
                    value={accountForm.code}
                    onChange={setAccountField('code')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Account Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={255}
                    placeholder="e.g. Rent & Facilities"
                    value={accountForm.name}
                    onChange={setAccountField('name')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Account Type *</label>
                <select
                  value={accountForm.accountType}
                  onChange={setAccountField('accountType')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 bg-white font-mono"
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProductSpecs((prev) => !prev)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline"
                >
                  {showProductSpecs
                    ? 'Hide Category Specifications & Price Breakdown'
                    : '+ Category Specifications & Price Breakdown (Optional)'}
                </button>
              </div>

              {showProductSpecs && (
                <div className="space-y-3 p-3 bg-slate-50 border border-slate-200 rounded-xs max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Product Type</label>
                      <select
                        value={productForm.productCategory}
                        onChange={setProductField('productCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs bg-white"
                      >
                        <option value="">General</option>
                        <option value="Tyres">Tyres</option>
                        <option value="Batteries">Batteries</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Segment (2W/4W)</label>
                      <input
                        type="text"
                        placeholder="Scooter / MC / 2W / 4W"
                        value={productForm.vehicleCategory}
                        onChange={setProductField('vehicleCategory')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Series</label>
                      <input
                        type="text"
                        placeholder="PRO / FLO / BLACK"
                        value={productForm.productSeries}
                        onChange={setProductField('productSeries')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Brand Name</label>
                      <input
                        type="text"
                        placeholder="Michelin / Amaron / Exide"
                        value={productForm.brandName}
                        onChange={setProductField('brandName')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">HSN/SAC</label>
                      <input
                        type="text"
                        placeholder="40111010 / 85071000"
                        value={productForm.hsn}
                        onChange={setProductField('hsn')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">GST %</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="18"
                        value={productForm.gstRate}
                        onChange={setProductField('gstRate')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                      />
                    </div>
                  </div>

                  {productForm.productCategory !== 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Tyre Size</label>
                          <input
                            type="text"
                            placeholder="90/100-10"
                            value={productForm.tyreSize}
                            onChange={setProductField('tyreSize')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Position</label>
                          <input
                            type="text"
                            placeholder="F/R / Front / Rear"
                            value={productForm.fitmentPosition}
                            onChange={setProductField('fitmentPosition')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">LI / SI</label>
                          <input
                            type="text"
                            placeholder="53J"
                            value={productForm.liSi}
                            onChange={setProductField('liSi')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">TL / TT</label>
                          <input
                            type="text"
                            placeholder="TL / TT"
                            value={productForm.tyreType}
                            onChange={setProductField('tyreType')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pattern</label>
                          <input
                            type="text"
                            placeholder="PILOT STREET 2"
                            value={productForm.pattern}
                            onChange={setProductField('pattern')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Fitment Guide</label>
                          <input
                            type="text"
                            placeholder="Activa, Dio, Pulsar..."
                            value={productForm.fitmentGuide}
                            onChange={setProductField('fitmentGuide')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {productForm.productCategory === 'Batteries' && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Capacity (Ah/VA)</label>
                          <input
                            type="text"
                            placeholder="35 Ah / 800 VA"
                            value={productForm.batteryCapacity}
                            onChange={setProductField('batteryCapacity')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Warranty</label>
                          <input
                            type="text"
                            placeholder="60 (30+30) / 42F+35P"
                            value={productForm.warrantySummary}
                            onChange={setProductField('warrantySummary')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Free (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyFreeMonths}
                            onChange={setProductField('warrantyFreeMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Pro-Rata (Mo)</label>
                          <input
                            type="number"
                            min="0"
                            value={productForm.warrantyProrataMonths}
                            onChange={setProductField('warrantyProrataMonths')}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={productForm.isFactoryActivated}
                          onChange={(e) =>
                            setProductForm((prev) => ({
                              ...prev,
                              isFactoryActivated: e.target.checked,
                            }))
                          }
                        />
                        <span>Factory Activated / Fully Charged</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-1 border-t border-slate-200">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Basic Price</label>
                      <input type="number" step="any" min="0" value={productForm.basicPrice} onChange={setProductField('basicPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tube Price</label>
                      <input type="number" step="any" min="0" value={productForm.tubePrice} onChange={setProductField('tubePrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">EPR Charges</label>
                      <input type="number" step="any" min="0" value={productForm.eprCharges} onChange={setProductField('eprCharges')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NLP</label>
                      <input type="number" step="any" min="0" value={productForm.nlp} onChange={setProductField('nlp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Dealer Price</label>
                      <input type="number" step="any" min="0" value={productForm.dealerPrice} onChange={setProductField('dealerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Retailer Price</label>
                      <input type="number" step="any" min="0" value={productForm.retailerPrice} onChange={setProductField('retailerPrice')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">RCP</label>
                      <input type="number" step="any" min="0" value={productForm.rcp} onChange={setProductField('rcp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">MRP</label>
                      <input type="number" step="any" min="0" value={productForm.mrp} onChange={setProductField('mrp')} className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Effective Date</label>
                      <input type="date" value={productForm.priceListEffectiveDate} onChange={setProductField('priceListEffectiveDate')} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xs font-mono" />
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-700 pt-4">
                      <input
                        type="checkbox"
                        checked={productForm.priceIncludesGst}
                        onChange={(e) =>
                          setProductForm((prev) => ({ ...prev, priceIncludesGst: e.target.checked }))
                        }
                      />
                      <span>Price Includes GST</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAccountModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={accountSubmitting}
                  className="px-5 py-2 bg-slate-950 text-white hover:bg-slate-800 rounded-xs font-semibold disabled:opacity-50"
                >
                  {accountSubmitting ? 'Saving…' : editAccountId ? 'Update Record' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CsvImportModal
        isOpen={isImportProductsOpen}
        title="Import Products"
        templateFilename="products-template.csv"
        templateHeaders={['Name', 'SKU', 'Category', ...(brandManagementEnabled ? ['Brand'] : []), 'Unit', 'Sale Price', 'Purchase Price', 'Opening Stock']}
        sampleRow={['Precision Bearing', 'PRD-1001', '', ...(brandManagementEnabled ? [''] : []), 'Pieces', 450, 320, 10]}
        onImportRow={async (row) => {
          const name = row['Name'] || row['name'];
          if (!name) throw new Error('Name is required');
          const salePrice = Number(row['Sale Price'] || row['salePrice'] || 0);
          if (Number.isNaN(salePrice)) throw new Error('Invalid Sale Price');

          const catName = (row['Category'] || row['category'] || '').toLowerCase();
          const matchedCategory = catName
            ? categoriesState.list.find((c) => c.name.toLowerCase() === catName)
            : undefined;

          const brandName = (row['Brand'] || row['brand'] || '').toLowerCase();
          const matchedBrand =
            brandManagementEnabled && brandName
              ? brandsState.items.find((b) => b.name.toLowerCase() === brandName)
              : undefined;

          const purchasePriceRaw = row['Purchase Price'] || row['purchasePrice'];
          const openingStockRaw = row['Opening Stock'] || row['openingStock'];
          const sku = row['SKU'] || row['sku'] || undefined;

          await dispatch(
            createProduct({
              name,
              sku,
              autoGenerateSku: !sku,
              categoryId: matchedCategory?.id,
              brandId: matchedBrand?.id,
              unit: row['Unit'] || row['unit'] || 'Pieces',
              salePrice,
              rate: salePrice,
              purchasePrice: purchasePriceRaw ? Number(purchasePriceRaw) : undefined,
              openingStock: openingStockRaw ? Number(openingStockRaw) : 0,
            }),
          ).unwrap();
        }}
        onComplete={() => void dispatch(fetchProducts({ force: true }))}
        onClose={() => setIsImportProductsOpen(false)}
      />
    </div>
  );
};
