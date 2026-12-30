import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  inventoryApi,
  type InventoryMovement,
  type MovementListResponse,
  type StockAdjustmentPayload,
  type StockTransactionPayload,
} from '../../api/inventoryApi';
import type { Product } from '../../api/productsTypes';
import {
  clearOrganizations,
  resetOnOrganizationChange,
  selectOrganization,
} from '../organizations/organizationsSlice';
import { finalizeInvoice, cancelInvoice } from '../invoices/invoicesSlice';
import { finalizeBill, cancelBill } from '../purchases/purchasesSlice';

export interface InventoryState {
  movements: InventoryMovement[];
  lowStockItems: Product[];
  movementsStatus: 'idle' | 'loading' | 'succeeded' | 'failed';
  lowStockStatus: 'idle' | 'loading' | 'succeeded' | 'failed';
  error?: string;
}

const initialState: InventoryState = {
  movements: [],
  lowStockItems: [],
  movementsStatus: 'idle',
  lowStockStatus: 'idle',
};

export const fetchInventoryMovements = createAsyncThunk<
  MovementListResponse,
  { productId?: string; movementType?: string; page?: number; limit?: number; force?: boolean } | void
>(
  'inventory/fetchMovements',
  async (params) => {
    const query = params
      ? {
          productId: params.productId,
          movementType: params.movementType,
          page: params.page,
          limit: params.limit,
        }
      : undefined;
    return inventoryApi.getMovements(query);
  },
  {
    condition: (params, { getState }) => {
      if (params && (params.force || params.productId || params.movementType)) return true;
      const { movementsStatus } = (getState() as { inventory: InventoryState }).inventory;
      return movementsStatus !== 'loading' && movementsStatus !== 'succeeded';
    },
  },
);

export const fetchLowStockProducts = createAsyncThunk<Product[], { force?: boolean } | void>(
  'inventory/fetchLowStock',
  async () => inventoryApi.getLowStock(),
  {
    condition: (arg, { getState }) => {
      if (arg && arg.force) return true;
      const { lowStockStatus } = (getState() as { inventory: InventoryState }).inventory;
      return lowStockStatus !== 'loading' && lowStockStatus !== 'succeeded';
    },
  },
);

export const recordStockIn = createAsyncThunk(
  'inventory/stockIn',
  async (payload: StockTransactionPayload) => inventoryApi.stockIn(payload),
);

export const recordStockOut = createAsyncThunk(
  'inventory/stockOut',
  async (payload: StockTransactionPayload) => inventoryApi.stockOut(payload),
);

export const recordStockAdjustment = createAsyncThunk(
  'inventory/adjust',
  async (payload: StockAdjustmentPayload) => inventoryApi.adjust(payload),
);

const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(selectOrganization, resetOnOrganizationChange);
    builder.addCase(clearOrganizations, resetOnOrganizationChange);

    builder.addCase(fetchInventoryMovements.pending, (state) => {
      state.movementsStatus = 'loading';
      state.error = undefined;
    });
    builder.addCase(fetchInventoryMovements.fulfilled, (state, action) => {
      state.movementsStatus = 'succeeded';
      state.movements = action.payload.data;
    });
    builder.addCase(fetchInventoryMovements.rejected, (state, action) => {
      state.movementsStatus = 'failed';
      state.error = action.error.message;
    });

    builder.addCase(fetchLowStockProducts.pending, (state) => {
      state.lowStockStatus = 'loading';
    });
    builder.addCase(fetchLowStockProducts.fulfilled, (state, action) => {
      state.lowStockStatus = 'succeeded';
      state.lowStockItems = action.payload;
    });
    builder.addCase(fetchLowStockProducts.rejected, (state, action) => {
      state.lowStockStatus = 'failed';
      state.error = action.error.message;
    });

    const onMovementCreated = (state: InventoryState, movement: InventoryMovement) => {
      state.movements.unshift(movement);
      state.lowStockStatus = 'idle';
    };

    const markInventoryStale = (state: InventoryState) => {
      state.movementsStatus = 'idle';
      state.lowStockStatus = 'idle';
    };

    builder.addCase(recordStockIn.fulfilled, (state, action) => {
      onMovementCreated(state, action.payload);
    });
    builder.addCase(recordStockOut.fulfilled, (state, action) => {
      onMovementCreated(state, action.payload);
    });
    builder.addCase(recordStockAdjustment.fulfilled, (state, action) => {
      onMovementCreated(state, action.payload);
    });
    builder.addCase(finalizeInvoice.fulfilled, markInventoryStale);
    builder.addCase(cancelInvoice.fulfilled, markInventoryStale);
    builder.addCase(finalizeBill.fulfilled, markInventoryStale);
    builder.addCase(cancelBill.fulfilled, markInventoryStale);
  },
});

export default inventorySlice.reducer;
