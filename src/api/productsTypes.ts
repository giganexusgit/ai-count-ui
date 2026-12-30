export interface ProductCategoryRef {
  id: string;
  name: string;
}

export interface ProductBrandRef {
  id: string;
  name: string;
}

export interface ProductTaxRateRef {
  id: string;
  name: string;
  hsnCode?: string | null;
  productCategory?: string | null;
  rate: number;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
}

export interface Product {
  id: string;
  organizationId: string;
  masterProductId?: string | null;
  isActivated?: boolean;
  isEnabled?: boolean;
  sellingPriceOverride?: number | null;
  name: string;
  sku?: string | null;
  categoryId?: string | null;
  category?: ProductCategoryRef | null;
  brandId?: string | null;
  brand?: ProductBrandRef | null;
  hsn?: string | null;
  unit: string;
  rate: number;
  salePrice: number;
  purchasePrice?: number | null;
  gstRate: number;
  taxRateId?: string | null;
  taxRate?: ProductTaxRateRef | null;
  openingStock: number;
  currentStock: number;
  lowStockThreshold: number;
  brandName?: string | null;
  productCategory?: string | null;
  vehicleCategory?: string | null;
  tyreSize?: string | null;
  normalizedTyreSize?: string | null;
  width?: string | null;
  aspectRatio?: string | null;
  constructionType?: string | null;
  rimDiameter?: string | null;
  pattern?: string | null;
  manufacturerProductCode?: string | null;
  materialCode?: string | null;
  loadIndex?: string | null;
  speedIndex?: string | null;
  liSi?: string | null;
  tyreType?: string | null;
  isExtraLoad?: boolean;
  isFlangeRib?: boolean;
  isRunFlat?: boolean;
  rcp?: number | null;
  mrp?: number | null;
  dealerPrice?: number | null;
  currency?: string;
  priceIncludesGst?: boolean;
  priceSourcePolicy?: string;
  priceListEffectiveDate?: string | null;
  sourcePdfName?: string | null;
  sourcePageNumber?: number | null;
  productSeries?: string | null;
  fitmentPosition?: string | null;
  fitmentGuide?: string | null;
  batteryCapacity?: string | null;
  warrantySummary?: string | null;
  warrantyFreeMonths?: number | null;
  warrantyProrataMonths?: number | null;
  isFactoryActivated?: boolean | null;
  basicPrice?: number | null;
  tubePrice?: number | null;
  eprCharges?: number | null;
  nlp?: number | null;
  retailerPrice?: number | null;
  offerNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface CreateProductDto {
  name: string;
  sku?: string;
  autoGenerateSku?: boolean;
  categoryId?: string;
  brandId?: string;
  salePrice: number;
  rate?: number;
  purchasePrice?: number;
  unit?: string;
  openingStock?: number;
  lowStockThreshold?: number;
  hsn?: string;
  gstRate?: number;
  brandName?: string;
  productCategory?: string;
  vehicleCategory?: string;
  productSeries?: string;
  tyreSize?: string;
  fitmentPosition?: string;
  fitmentGuide?: string;
  pattern?: string;
  liSi?: string;
  tyreType?: string;
  manufacturerProductCode?: string;
  materialCode?: string;
  batteryCapacity?: string;
  warrantySummary?: string;
  warrantyFreeMonths?: number;
  warrantyProrataMonths?: number;
  isFactoryActivated?: boolean;
  basicPrice?: number;
  tubePrice?: number;
  eprCharges?: number;
  nlp?: number;
  dealerPrice?: number;
  retailerPrice?: number;
  rcp?: number;
  mrp?: number;
  priceIncludesGst?: boolean;
  priceSourcePolicy?: string;
  priceListEffectiveDate?: string;
  offerNotes?: string;
}

export type UpdateProductDto = Partial<CreateProductDto>;

export interface ProductListResponse {
  data: Product[];
  total: number;
  page: number;
  limit: number;
}

export interface DeleteProductResponse {
  success: boolean;
}

export interface ProductHistoryDetails {
  id: string;
  name: string;
  sku?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  hsn?: string | null;
  unit: string;
  currentStock: number;
  openingStock: number;
  lowStockThreshold: number;
  salePrice: number;
  purchasePrice?: number | null;
  gstRate: number;
  isEnabled: boolean;
  isDeleted: boolean;
  manufacturerProductCode?: string | null;
  materialCode?: string | null;
  tyreSize?: string | null;
  pattern?: string | null;
  vehicleCategory?: string | null;
  productSeries?: string | null;
  batteryCapacity?: string | null;
  warrantySummary?: string | null;
  mrp?: number | null;
  rcp?: number | null;
  dealerPrice?: number | null;
  retailerPrice?: number | null;
  currency: string;
  priceIncludesGst: boolean;
}

export interface ProductHistorySummary {
  totalTransactions: number;
  totalPurchasedQty: number;
  totalSoldQty: number;
  totalPurchaseAmount: number;
  totalSalesAmount: number;
}

export interface ProductHistoryTransaction {
  id: string;
  referenceId?: string | null;
  referenceType: 'INVOICE' | 'PURCHASE_BILL' | 'INVENTORY_MOVEMENT';
  transactionNumber: string;
  transactionType: string;
  transactionTypeLabel: string;
  transactionDate: string;
  partyName: string;
  partyType: 'CUSTOMER' | 'SUPPLIER' | 'INTERNAL';
  quantity: number;
  balanceAfter?: number | null;
  purchasePrice?: number | null;
  sellingPrice?: number | null;
  discount?: number | null;
  taxRate?: number | null;
  taxAmount?: number | null;
  totalAmount?: number | null;
  status: string;
  notes?: string | null;
  createdAt: string;
}

export interface ProductHistoryResponse {
  product: ProductHistoryDetails;
  summary: ProductHistorySummary;
  transactions: ProductHistoryTransaction[];
}
