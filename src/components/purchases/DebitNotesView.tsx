import React, { useEffect, useState } from 'react';
import {
  FilePlus2,
  Plus,
  CheckCircle2,
  Trash2,
  X,
  PackageMinus,
  AlertCircle,
} from 'lucide-react';
import { notesApi, type DebitNote } from '../../api/notesApi';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { fetchVendors } from '../../features/vendors/vendorsSlice';
import { fetchBills } from '../../features/purchases/purchasesSlice';
import { fetchProducts } from '../../features/products/productsSlice';
import { formatINR } from '../../utils/formatters';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';

interface DebitNotesViewProps {
  navigate: (route: string) => void;
}

const DEBIT_NOTE_REASONS = [
  'Purchase Return / Damaged Goods',
  'Overcharged Rate / Price Difference',
  'Short Quantity Supplied',
  'Quality Rejection / Warranty Claim',
];

export const DebitNotesView: React.FC<DebitNotesViewProps> = ({ navigate: _navigate }) => {
  const dispatch = useAppDispatch();
  const activeOrganizationId = useAppSelector((s) => s.organizations.activeOrganizationId);
  const vendors = useAppSelector((s) => s.vendors.items);
  const bills = useAppSelector((s) => s.purchases.items);
  const products = useAppSelector((s) => s.products.items);

  const [notes, setNotes] = useState<DebitNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [vendorId, setVendorId] = useState('');
  const [originalBillId, setOriginalBillId] = useState('');
  const [noteDate, setNoteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState(DEBIT_NOTE_REASONS[0]);
  const [adjustStock, setAdjustStock] = useState(true);
  const [notesText, setNotesText] = useState('');
  const [items, setItems] = useState<
    Array<{ productId: string; description: string; hsn: string; quantity: number; unitPrice: number; taxRate: number }>
  >([{ productId: '', description: '', hsn: '40111010', quantity: 1, unitPrice: 0, taxRate: 18 }]);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await notesApi.listDebitNotes();
      setNotes(list);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load debit notes.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!activeOrganizationId) return;
    void loadData();
    void dispatch(fetchVendors());
    void dispatch(fetchBills());
    void dispatch(fetchProducts());
  }, [activeOrganizationId, dispatch]);

  const vendorBills = bills.filter((b) => !vendorId || b.vendorId === vendorId);

  const handleSelectProduct = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setItems((prev) =>
      prev.map((it, i) =>
        i !== idx
          ? it
          : prod
            ? {
                ...it,
                productId: prod.id,
                description: prod.name,
                hsn: prod.hsn || '40111010',
                unitPrice: Number(prod.purchasePrice ?? prod.salePrice ?? prod.rate ?? 0),
                taxRate: Number(prod.gstRate ?? 18),
              }
            : { ...it, productId: '' },
      ),
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId) {
      setError('Select a vendor.');
      return;
    }
    const validItems = items.filter((it) => it.description.trim() && it.quantity > 0);
    if (validItems.length === 0) {
      setError('Add at least one line item.');
      return;
    }
    setBusyId('create');
    setError('');
    try {
      const origBill = bills.find((b) => b.id === originalBillId);
      await notesApi.createDebitNote({
        vendorId,
        originalBillId: originalBillId || undefined,
        originalBillNumber: origBill?.billNumber,
        noteDate,
        reason,
        adjustStock,
        notes: notesText.trim() || undefined,
        items: validItems.map((it) => ({
          ...(it.productId ? { productId: it.productId } : {}),
          description: it.description.trim(),
          hsn: it.hsn || '40111010',
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          taxRate: Number(it.taxRate) || 0,
        })),
      });
      setIsModalOpen(false);
      setVendorId('');
      setOriginalBillId('');
      setNotesText('');
      setItems([{ productId: '', description: '', hsn: '40111010', quantity: 1, unitPrice: 0, taxRate: 18 }]);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create debit note.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleFinalize = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await notesApi.finalizeDebitNote(id);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to finalize debit note.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string, status?: string) => {
    const msg =
      status === 'FINALIZED'
        ? 'Delete this finalized debit note?'
        : 'Delete this debit note?';
    if (!window.confirm(msg)) return;
    setBusyId(id);
    setError('');
    try {
      await notesApi.deleteDebitNote(id);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete debit note.'));
    } finally {
      setBusyId(null);
    }
  };

  const totalDebit = notes.reduce((s, n) => s + Number(n.grandTotal || 0), 0);
  const finalizedCount = notes.filter((n) => n.status === 'FINALIZED').length;

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4">
      <div className="bg-white border border-slate-200 px-5 py-4 rounded-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-950 tracking-tight flex items-center gap-2">
            <FilePlus2 size={18} className="text-rose-700" />
            <span>Purchases Debit Notes</span>
          </h1>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
            Vendor debit notes for purchase returns, overcharging, and input GST adjustments
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold rounded-xs inline-flex items-center gap-1.5"
        >
          <Plus size={14} />
          <span>New Debit Note</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xs text-xs flex items-center gap-2">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xs p-3.5">
          <div className="text-[11px] font-mono uppercase text-slate-500">Total Debit Notes</div>
          <div className="text-xl font-bold font-mono text-slate-950 mt-1">{notes.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xs p-3.5">
          <div className="text-[11px] font-mono uppercase text-slate-500">Finalized</div>
          <div className="text-xl font-bold font-mono text-rose-700 mt-1">{finalizedCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xs p-3.5">
          <div className="text-[11px] font-mono uppercase text-slate-500">Total Debit Amount</div>
          <div className="text-xl font-bold font-mono text-slate-950 mt-1">{formatINR(totalDebit)}</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left swiss-table border-collapse">
            <thead>
              <tr>
                <th>Note #</th>
                <th>Date</th>
                <th>Vendor</th>
                <th>Orig. Bill</th>
                <th>Reason</th>
                <th className="text-right">Debit Total</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs font-mono text-slate-500">
                    Loading debit notes...
                  </td>
                </tr>
              )}
              {!loading && notes.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs font-mono text-slate-400">
                    No debit notes yet. Click “New Debit Note” to create one.
                  </td>
                </tr>
              )}
              {notes.map((dn) => (
                <tr key={dn.id} className="hover:bg-slate-50">
                  <td className="text-xs font-mono font-bold text-slate-900">{dn.noteNumber}</td>
                  <td className="text-xs font-mono text-slate-600">{dn.noteDate}</td>
                  <td className="text-xs font-medium text-slate-900">{dn.vendorNameSnapshot}</td>
                  <td className="text-xs font-mono text-slate-600">{dn.originalBillNumber || '—'}</td>
                  <td className="text-xs text-slate-600">{dn.reason}</td>
                  <td className="text-right text-xs font-mono font-bold text-rose-700">
                    {formatINR(Number(dn.grandTotal))}
                  </td>
                  <td className="text-center">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-semibold ${
                        dn.status === 'FINALIZED'
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {dn.status}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap space-x-2">
                    {dn.status === 'DRAFT' && (
                      <button
                        type="button"
                        disabled={busyId === dn.id}
                        onClick={() => void handleFinalize(dn.id)}
                        className="text-[11px] font-semibold text-rose-700 hover:underline inline-flex items-center gap-1"
                      >
                        <CheckCircle2 size={12} /> Finalize
                      </button>
                    )}
                    {dn.status === 'FINALIZED' && (
                      <span className="text-[10px] font-mono text-slate-400">Posted to GL</span>
                    )}
                    <button
                      type="button"
                      disabled={busyId === dn.id}
                      onClick={() => void handleDelete(dn.id, dn.status)}
                      className="text-[11px] font-semibold text-red-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Create Purchase Debit Note</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-slate-900">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor *</label>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => {
                      setVendorId(e.target.value);
                      setOriginalBillId('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white"
                  >
                    <option value="">Select vendor...</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} {v.gstin ? `(${v.gstin})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Original Bill Ref</label>
                  <select
                    value={originalBillId}
                    onChange={(e) => setOriginalBillId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white font-mono"
                  >
                    <option value="">Optional bill reference...</option>
                    {vendorBills.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.billNumber} — {formatINR(Number(b.grandTotal))}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Note Date *</label>
                  <input
                    type="date"
                    required
                    value={noteDate}
                    onChange={(e) => setNoteDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason for Issue *</label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xs bg-white"
                  >
                    {DEBIT_NOTE_REASONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={adjustStock}
                  onChange={(e) => setAdjustStock(e.target.checked)}
                />
                <PackageMinus size={13} className="text-rose-700" />
                <span>Deduct returned item quantities from Inventory on Finalize</span>
              </label>

              <div className="border border-slate-200 rounded-xs p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase font-mono text-slate-700">Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        { productId: '', description: '', hsn: '40111010', quantity: 1, unitPrice: 0, taxRate: 18 },
                      ])
                    }
                    className="text-[11px] font-semibold text-slate-900 hover:underline"
                  >
                    + Add Item
                  </button>
                </div>
                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={it.productId}
                      onChange={(e) => handleSelectProduct(idx, e.target.value)}
                      className="col-span-4 px-2 py-1.5 border border-slate-300 rounded-xs bg-white"
                    >
                      <option value="">Custom / Select product...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Description"
                      required
                      value={it.description}
                      onChange={(e) =>
                        setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))
                      }
                      className="col-span-3 px-2 py-1.5 border border-slate-300 rounded-xs"
                    />
                    <input
                      type="text"
                      placeholder="HSN"
                      value={it.hsn}
                      onChange={(e) =>
                        setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, hsn: e.target.value } : r)))
                      }
                      className="col-span-1 px-2 py-1.5 border border-slate-300 rounded-xs font-mono"
                    />
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={it.quantity}
                      onChange={(e) =>
                        setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) || 0 } : r)))
                      }
                      className="col-span-1 px-2 py-1.5 border border-slate-300 rounded-xs font-mono text-right"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={it.unitPrice}
                      onChange={(e) =>
                        setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unitPrice: Number(e.target.value) || 0 } : r)))
                      }
                      className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-xs font-mono text-right"
                    />
                    <select
                      value={it.taxRate}
                      onChange={(e) =>
                        setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, taxRate: Number(e.target.value) } : r)))
                      }
                      className="col-span-1 px-1 py-1.5 border border-slate-300 rounded-xs font-mono bg-white"
                    >
                      {[0, 5, 12, 18, 28].map((r) => (
                        <option key={r} value={r}>{r}%</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xs text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create'}
                  className="px-4 py-2 bg-slate-950 text-white rounded-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
                >
                  {busyId === 'create' ? 'Saving...' : 'Save Draft Debit Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
