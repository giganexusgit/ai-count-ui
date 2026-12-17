export interface ProductCategoryRef {
  id: string;
  name: string;
}

export interface ProductBrandRef {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  organizationId: string;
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
  openingStock: number;
  currentStock: number;
  lowStockThreshold: number;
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
