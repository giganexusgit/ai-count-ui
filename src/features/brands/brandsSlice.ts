import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { brandsApi, type Brand, type CreateBrandDto, type UpdateBrandDto } from '../../api/brandsApi';
import {
  clearOrganizations,
  resetOnOrganizationChange,
  selectOrganization,
} from '../organizations/organizationsSlice';

export interface BrandsState {
  items: Brand[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error?: string;
}

const initialState: BrandsState = {
  items: [],
  status: 'idle',
};

export const fetchBrands = createAsyncThunk<Brand[], { force?: boolean } | void>(
  'brands/fetchAll',
  async () => brandsApi.list(),
  {
    condition: (arg, { getState }) => {
      if (arg && arg.force) return true;
      const { status } = (getState() as { brands: BrandsState }).brands;
      return status !== 'loading' && status !== 'succeeded';
    },
  },
);

export const createBrand = createAsyncThunk('brands/create', async (payload: CreateBrandDto) => {
  return brandsApi.create(payload);
});

export const updateBrand = createAsyncThunk(
  'brands/update',
  async ({ id, payload }: { id: string; payload: UpdateBrandDto }) => {
    return brandsApi.update(id, payload);
  },
);

export const deleteBrand = createAsyncThunk('brands/delete', async (id: string) => {
  await brandsApi.remove(id);
  return id;
});

const brandsSlice = createSlice({
  name: 'brands',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(selectOrganization, resetOnOrganizationChange);
    builder.addCase(clearOrganizations, resetOnOrganizationChange);

    builder.addCase(fetchBrands.pending, (state) => {
      state.status = 'loading';
      state.error = undefined;
    });
    builder.addCase(fetchBrands.fulfilled, (state, action) => {
      state.status = 'succeeded';
      state.items = action.payload;
    });
    builder.addCase(fetchBrands.rejected, (state, action) => {
      state.status = 'failed';
      state.error = action.error.message;
    });

    builder.addCase(createBrand.fulfilled, (state, action) => {
      state.items.push(action.payload);
      state.items.sort((a, b) => a.name.localeCompare(b.name));
    });

    builder.addCase(updateBrand.fulfilled, (state, action) => {
      const idx = state.items.findIndex((b) => b.id === action.payload.id);
      if (idx !== -1) state.items[idx] = action.payload;
    });

    builder.addCase(deleteBrand.fulfilled, (state, action) => {
      state.items = state.items.filter((b) => b.id !== action.payload);
    });
  },
});

export default brandsSlice.reducer;
