import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Send,
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Save,
} from 'lucide-react';
import {
  chatInvoicesApi,
  type ChatInvoiceResolution,
} from '../../api/chatInvoicesApi';
import type { Invoice } from '../../api/invoicesTypes';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { fetchInvoices } from '../../features/invoices/invoicesSlice';
import { fetchProducts } from '../../features/products/productsSlice';
import { formatINR } from '../../utils/formatters';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';

interface ItemConfirmationState {
  skuConfirmed: boolean;
  qtyConfirmed: boolean;
  rateConfirmed: boolean;
  gstConfirmed: boolean;
}

interface ConfirmationState {
  customerConfirmed: boolean;
  items: ItemConfirmationState[];
}

interface ChatMessageEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  warnings?: string[];
  turnDiffs?: string[];
  resolutionSnapshot?: ChatInvoiceResolution;
}

const generateIdempotencyKey = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `chat-inv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const QUICK_PROMPTS = [
  'Create GST invoice for 4 Goodyear 245/50R20 tyres to Shree Ram Wheels',
  'Change qty to 5',
  'Apply 10% bill discount',
  'Use template 2',
];

const QuickRateInput: React.FC<{
  disabled?: boolean;
  onApply: (rate: number) => void;
}> = ({ disabled, onApply }) => {
  const [val, setVal] = useState('');
  return (
    <div className="inline-flex items-center gap-1">
      <input
        type="number"
        min="0.01"
        step="any"
        placeholder="Enter ₹"
        disabled={disabled}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        className="w-24 px-2 py-0.5 border border-red-300 rounded-xs bg-white text-[11px] font-mono"
      />
      <button
        type="button"
        disabled={disabled || !(Number(val) > 0)}
        onClick={() => {
          const n = Number(val);
          if (n > 0) onApply(n);
        }}
        className="px-2 py-0.5 bg-slate-900 disabled:opacity-40 text-white rounded-xs font-mono text-[10px]"
      >
        Set
      </button>
    </div>
  );
};

const TEMPLATES = [
  { id: 'classic', label: 'T1 Classic' },
  { id: 'modern', label: 'T2 Modern' },
  { id: 'minimal', label: 'T3 Minimal' },
  { id: 'corporate', label: 'T4 Corporate' },
  { id: 'compact', label: 'T5 Compact' },
] as const;

export const ChatInvoiceView: React.FC<{ navigate: (route: string) => void }> = () => {
  const dispatch = useAppDispatch();
  const products = useAppSelector((s) => s.products.items);
  const customers = useAppSelector((s) => s.customers.items);
  const currentUser = useAppSelector((s) => s.auth.user);
  const canOverrideFinalize = useMemo(() => {
    const role = (currentUser as { role?: string } | null)?.role?.toLowerCase();
    return !role || ['owner', 'admin', 'super_admin', 'user'].includes(role);
  }, [currentUser]);

  const [prompt, setPrompt] = useState('');
  const promptInputRef = React.useRef<HTMLInputElement>(null);
  const chatEndRef = React.useRef<HTMLDivElement>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [threadId, setThreadId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessageEntry[]>([]);
  const [draftInvoice, setDraftInvoice] = useState<Invoice | null>(null);
  const [resolution, setResolution] = useState<ChatInvoiceResolution | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmationState>({
    customerConfirmed: false,
    items: [],
  });
  const [templateId, setTemplateId] = useState<string>('classic');
  const [billDiscount, setBillDiscount] = useState<number>(0);
  const [billDiscountType, setBillDiscountType] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [parsing, setParsing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{ message: string; isRateLimit: boolean } | null>(
    null,
  );
  const [finalizeKey, setFinalizeKey] = useState<string>(() => generateIdempotencyKey());

  const [editableItems, setEditableItems] = useState<
    Array<{
      productId?: string;
      description: string;
      hsn: string;
      quantity: number;
      unitPrice: number;
      taxRate: number;
    }>
  >([]);

  const syncEditableFromInvoice = (inv: Invoice) => {
    setEditableItems(
      (inv.items || []).map((it) => ({
        productId: it.productId,
        description: it.description,
        hsn: it.hsn || '40111010',
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        taxRate: Number(it.taxRate),
      })),
    );
  };

  const initConfirmStateFromResolution = (
    res: ChatInvoiceResolution,
    inv: Invoice,
  ): ConfirmationState => ({
    customerConfirmed: !res.customerNeedsConfirmation,
    items: (res.items || []).map((it, idx) => ({
      skuConfirmed: it.status === 'MATCHED',
      qtyConfirmed: it.qtySource !== 'default',
      rateConfirmed: !it.rateMissing && Number(inv.items?.[idx]?.unitPrice ?? 0) > 0,
      gstConfirmed: !it.gstNeedsConfirmation,
    })),
  });

  const handleSendPrompt = async (textToRun?: string) => {
    const text = (textToRun ?? prompt).trim();
    if (!text || parsing) return;

    setParsing(true);
    setErrorBanner(null);
    setLastFailedPrompt(null);
    if (!textToRun) setPrompt('');

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text },
    ]);

    try {
      const res = await chatInvoicesApi.parse({
        threadId,
        draftInvoiceId: draftInvoice?.status === 'DRAFT' ? draftInvoice.id : undefined,
        text,
      });
      setThreadId(res.threadId);
      setDraftInvoice(res.draftInvoice);
      setResolution(res.resolution);
      setTemplateId(res.templateId);
      setBillDiscount(res.billDiscount);
      setBillDiscountType(res.billDiscountType);
      setFinalizeKey(generateIdempotencyKey());
      syncEditableFromInvoice(res.draftInvoice);
      setConfirmState(initConfirmStateFromResolution(res.resolution, res.draftInvoice));
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.assistantMessage,
          warnings: res.warnings,
          turnDiffs: res.resolution.turnDiffs,
          resolutionSnapshot: res.resolution,
        },
      ]);
    } catch (err: any) {
      const status = err?.statusCode ?? err?.status;
      const isRateLimit = status === 429 || err?.code === 'OPENROUTER_RATE_LIMIT';
      setLastFailedPrompt(text);
      setErrorBanner({
        isRateLimit,
        message: isRateLimit
          ? 'OpenRouter free-tier rate limit reached (429). Click Retry or edit the draft manually on the right.'
          : getApiErrorMessage(err, 'Failed to parse invoice prompt.'),
      });
    } finally {
      setParsing(false);
    }
  };

  const handleSaveInlineEdits = async () => {
    if (!draftInvoice || draftInvoice.status !== 'DRAFT' || savingDraft) return;
    setSavingDraft(true);
    setErrorBanner(null);
    try {
      const res = await chatInvoicesApi.updateDraft(draftInvoice.id, {
        templateId,
        additionalDiscount: billDiscount,
        billDiscountType,
        items: editableItems.map((it) => ({
          ...(it.productId ? { productId: it.productId } : {}),
          description: it.description,
          hsn: it.hsn || '40111010',
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          taxRate: Number(it.taxRate) || 0,
        })),
      });
      setDraftInvoice(res.draftInvoice);
      syncEditableFromInvoice(res.draftInvoice);
      setConfirmState((prev) => ({
        ...prev,
        items: editableItems.map((it, idx) => ({
          skuConfirmed: prev.items[idx]?.skuConfirmed || Boolean(it.productId) || Boolean(it.description.trim()),
          qtyConfirmed: Number(it.quantity) > 0,
          rateConfirmed: Number(it.unitPrice) > 0,
          gstConfirmed: it.taxRate >= 0,
        })),
      }));
    } catch (err) {
      setErrorBanner({
        isRateLimit: false,
        message: getApiErrorMessage(err, 'Failed to update draft invoice.'),
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSwitchCustomer = async (customerId: string) => {
    if (!draftInvoice || draftInvoice.status !== 'DRAFT' || !customerId) return;
    setSavingDraft(true);
    setErrorBanner(null);
    try {
      const res = await chatInvoicesApi.updateDraft(draftInvoice.id, { customerId });
      setDraftInvoice(res.draftInvoice);
      setResolution((prev) =>
        prev
          ? {
              ...prev,
              customerId,
              customerName: res.draftInvoice.customerNameSnapshot,
              customerGstin: res.draftInvoice.customerGstinSnapshot || undefined,
              customerStatus: 'MATCHED',
              customerNeedsConfirmation: false,
              isInterstate: res.isInterstate,
              taxMode: res.taxMode,
            }
          : prev,
      );
      setConfirmState((prev) => ({ ...prev, customerConfirmed: true }));
    } catch (err) {
      setErrorBanner({
        isRateLimit: false,
        message: getApiErrorMessage(err, 'Failed to switch customer.'),
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSelectItemProduct = async (idx: number, productId: string) => {
    const chosen = products.find((p) => p.id === productId);
    if (!chosen || !draftInvoice || draftInvoice.status !== 'DRAFT') return;
    const nextItems = editableItems.map((r, i) =>
      i === idx
        ? {
            ...r,
            productId: chosen.id,
            description: chosen.name,
            hsn: chosen.hsn || '40111010',
            unitPrice: Number(chosen.salePrice ?? chosen.rate ?? 0),
            taxRate: Number(chosen.gstRate ?? 18),
          }
        : r,
    );
    setEditableItems(nextItems);
    setSavingDraft(true);
    try {
      const res = await chatInvoicesApi.updateDraft(draftInvoice.id, {
        items: nextItems.map((it) => ({
          ...(it.productId ? { productId: it.productId } : {}),
          description: it.description,
          hsn: it.hsn || '40111010',
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          taxRate: Number(it.taxRate) || 0,
        })),
      });
      setDraftInvoice(res.draftInvoice);
      syncEditableFromInvoice(res.draftInvoice);
      setConfirmState((prev) => ({
        ...prev,
        items: prev.items.map((itemCfg, i) =>
          i === idx
            ? {
                skuConfirmed: true,
                qtyConfirmed: itemCfg.qtyConfirmed,
                rateConfirmed: Number(chosen.salePrice ?? chosen.rate ?? 0) > 0,
                gstConfirmed: true,
              }
            : itemCfg,
        ),
      }));
    } catch (err) {
      setErrorBanner({
        isRateLimit: false,
        message: getApiErrorMessage(err, 'Failed to update item product.'),
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const prefillChangePrompt = (templateText: string) => {
    setPrompt(templateText);
    promptInputRef.current?.focus();
  };

  const confirmItemField = (idx: number, field: keyof ItemConfirmationState) => {
    setConfirmState((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, [field]: true } : it)),
    }));
  };

  const handleConfirmAll = () => {
    setConfirmState((prev) => ({
      customerConfirmed: true,
      items: prev.items.map((it, idx) => ({
        skuConfirmed: true,
        qtyConfirmed: true,
        rateConfirmed: Number(editableItems[idx]?.unitPrice ?? 0) > 0,
        gstConfirmed: true,
      })),
    }));
  };

  const handleQuickRateSave = async (idx: number, rateValue: number) => {
    if (!draftInvoice || draftInvoice.status !== 'DRAFT' || rateValue <= 0) return;
    const nextItems = editableItems.map((r, i) =>
      i === idx ? { ...r, unitPrice: rateValue } : r,
    );
    setEditableItems(nextItems);
    setSavingDraft(true);
    try {
      const res = await chatInvoicesApi.updateDraft(draftInvoice.id, {
        items: nextItems.map((it) => ({
          ...(it.productId ? { productId: it.productId } : {}),
          description: it.description,
          hsn: it.hsn || '40111010',
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          taxRate: Number(it.taxRate) || 0,
        })),
      });
      setDraftInvoice(res.draftInvoice);
      syncEditableFromInvoice(res.draftInvoice);
      confirmItemField(idx, 'rateConfirmed');
    } catch (err) {
      setErrorBanner({
        isRateLimit: false,
        message: getApiErrorMessage(err, 'Failed to update rate.'),
      });
    } finally {
      setSavingDraft(false);
    }
  };

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, parsing]);

  const handleFinalize = async () => {
    if (!draftInvoice || draftInvoice.status !== 'DRAFT' || finalizing) return;
    setFinalizing(true);
    setErrorBanner(null);
    try {
      const finalized = await chatInvoicesApi.finalizeDraft(draftInvoice.id, finalizeKey);
      setDraftInvoice(finalized);
      void dispatch(fetchInvoices({ force: true }));
    } catch (err) {
      setErrorBanner({
        isRateLimit: false,
        message: getApiErrorMessage(err, 'Failed to finalize invoice.'),
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!draftInvoice || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await chatInvoicesApi.downloadPdf(
        draftInvoice.id,
        `${draftInvoice.invoiceNumber || 'invoice'}.pdf`,
      );
    } catch (err) {
      setErrorBanner({
        isRateLimit: false,
        message: getApiErrorMessage(err, 'Failed to export invoice PDF.'),
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const hasNegativeStock = useMemo(
    () => Boolean(resolution?.items.some((it) => it.negativeStockWarning)),
    [resolution],
  );

  const missingRateCount = useMemo(
    () => editableItems.filter((it) => Number(it.unitPrice) <= 0).length,
    [editableItems],
  );

  const unconfirmedCount = useMemo(() => {
    if (!draftInvoice || draftInvoice.status !== 'DRAFT') return 0;
    let count = confirmState.customerConfirmed ? 0 : 1;
    for (let i = 0; i < editableItems.length; i += 1) {
      const cfg = confirmState.items[i];
      if (!cfg) {
        count += 1;
        continue;
      }
      if (!cfg.skuConfirmed) count += 1;
      if (!cfg.qtyConfirmed) count += 1;
      if (!cfg.rateConfirmed || Number(editableItems[i].unitPrice) <= 0) count += 1;
      if (!cfg.gstConfirmed) count += 1;
    }
    return count;
  }, [confirmState, draftInvoice, editableItems]);

  return (
    <div className="max-w-[1600px] mx-auto w-full space-y-4">
      <div className="bg-white border border-slate-200 px-5 py-4 rounded-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-950 tracking-tight flex items-center gap-2">
            <Sparkles size={18} className="text-slate-900" />
            <span>Chat Invoice (AI MVP)</span>
          </h1>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
            Describe your GST invoice in plain text → confirm ambiguous fields → finalize to GL &amp; export PDF
          </p>
        </div>
        <div className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-xs">
          Model: openrouter/free
        </div>
      </div>

      {errorBanner && (
        <div
          className={`px-4 py-3 rounded-xs border text-xs flex items-center justify-between gap-3 ${
            errorBanner.isRateLimit
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle size={15} />
            <span>{errorBanner.message}</span>
          </span>
          {lastFailedPrompt && (
            <button
              type="button"
              onClick={() => void handleSendPrompt(lastFailedPrompt)}
              className="px-3 py-1 bg-slate-950 text-white rounded-xs font-mono text-[11px] inline-flex items-center gap-1 shrink-0"
            >
              <RefreshCw size={12} />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE: Chat Composer & Thread History */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xs flex flex-col h-[calc(100vh-180px)] min-h-[760px]">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase font-mono text-slate-800">
              Invoice Prompt Thread
            </div>
            {draftInvoice && (
              <span className="text-[10px] font-mono text-slate-500">
                {unconfirmedCount === 0 && missingRateCount === 0
                  ? '✓ All fields confirmed'
                  : `${unconfirmedCount} item(s) to confirm`}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {messages.length === 0 && (
              <div className="py-10 px-4 text-center space-y-4">
                <div className="text-slate-500 font-mono text-xs">
                  Describe the invoice you want to create, or try a quick prompt:
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => setPrompt(qp)}
                      className="text-[11px] font-mono px-3 py-1.5 bg-slate-50 border border-slate-200 hover:border-slate-900 rounded-xs text-slate-700 text-left"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, msgIdx) => {
              const isLatestAssistant =
                m.role === 'assistant' && msgIdx === messages.length - 1;
              const resSnap = m.resolutionSnapshot;
              return (
                <div
                  key={m.id}
                  className={`p-3.5 rounded-xs border ${
                    m.role === 'user'
                      ? 'bg-slate-950 text-white border-slate-950 ml-10'
                      : 'bg-white text-slate-900 border-slate-200 mr-4'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-mono uppercase opacity-60">
                      {m.role === 'user' ? 'You' : 'AICounts'}
                    </span>
                    {m.turnDiffs && m.turnDiffs.length > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded-xs bg-indigo-50 text-indigo-800 border border-indigo-200">
                        Updated: {m.turnDiffs.join(' · ')}
                      </span>
                    )}
                  </div>
                  <div className="leading-relaxed">{m.text}</div>

                  {isLatestAssistant && resSnap && draftInvoice?.status === 'DRAFT' && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wide text-slate-500 font-bold">
                          Confirm Details
                        </span>
                        {unconfirmedCount > 0 && missingRateCount === 0 && (
                          <button
                            type="button"
                            onClick={handleConfirmAll}
                            className="px-2.5 py-0.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xs font-mono text-[10px]"
                          >
                            Confirm all
                          </button>
                        )}
                      </div>

                      {/* Confirmed summary chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {confirmState.customerConfirmed && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xs bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-mono">
                            <span>✓ Buyer: {resSnap.customerName}</span>
                            <button
                              type="button"
                              onClick={() => prefillChangePrompt('Change customer to ')}
                              className="underline text-emerald-700 hover:text-emerald-950"
                            >
                              Change
                            </button>
                          </span>
                        )}
                        {resSnap.items.map((it, idx) => {
                          const itemCfg = confirmState.items[idx];
                          const liveItem = editableItems[idx];
                          const displayQty = liveItem ? liveItem.quantity : 1;
                          const displayRate = liveItem ? liveItem.unitPrice : it.rateValue ?? 0;
                          const displayGst = liveItem ? liveItem.taxRate : it.gstRate ?? 18;
                          return (
                            <React.Fragment key={`chips-${idx}`}>
                              {itemCfg?.skuConfirmed && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xs bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-mono">
                                  <span>✓ SKU: {liveItem?.description || it.matchedProductName || it.query}</span>
                                </span>
                              )}
                              {itemCfg?.qtyConfirmed && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xs bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-mono">
                                  <span>✓ Qty: {displayQty}</span>
                                  <button
                                    type="button"
                                    onClick={() => prefillChangePrompt('Change qty to ')}
                                    className="underline text-emerald-700 hover:text-emerald-950"
                                  >
                                    Edit
                                  </button>
                                </span>
                              )}
                              {itemCfg?.rateConfirmed && Number(displayRate) > 0 && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xs bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-mono">
                                  <span>✓ Rate: {formatINR(Number(displayRate))}</span>
                                </span>
                              )}
                              {itemCfg?.gstConfirmed && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xs bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-mono">
                                  <span>
                                    ✓ GST: {displayGst}% ({resSnap.taxMode === 'IGST' ? 'IGST' : 'CGST+SGST'})
                                  </span>
                                </span>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>

                      {/* Only render action rows for items needing confirmation */}
                      {!confirmState.customerConfirmed && (
                        <div className="p-2.5 rounded-xs border border-amber-300 bg-amber-50/50 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-slate-900">Customer: </span>
                              <span>{resSnap.customerName || 'Not set'}</span>
                              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-mono rounded-xs bg-amber-100 text-amber-900">
                                {resSnap.customerStatus === 'CREATED'
                                  ? 'New Customer'
                                  : resSnap.gstinVerified
                                    ? 'GSTIN Verified'
                                    : 'Needs confirmation'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState((prev) => ({ ...prev, customerConfirmed: true }))
                              }
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded-xs font-mono text-[10px]"
                            >
                              {resSnap.customerStatus === 'CREATED' ? 'Create & Confirm' : 'Confirm'}
                            </button>
                          </div>
                          {(resSnap.customerCandidates.length > 0 || customers.length > 0) && (
                            <select
                              value={draftInvoice.customerId || ''}
                              onChange={(e) => void handleSwitchCustomer(e.target.value)}
                              className="w-full px-2 py-1 border border-amber-300 rounded-xs bg-white text-[11px] font-mono"
                            >
                              <option value="">Or pick an existing customer...</option>
                              {(resSnap.customerCandidates.length > 0
                                ? resSnap.customerCandidates
                                : customers.slice(0, 20)
                              ).map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} {c.gstin ? `(${c.gstin})` : ''}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      {resSnap.items.map((it, idx) => {
                        const itemCfg = confirmState.items[idx];
                        const liveItem = editableItems[idx];
                        const displayRate = liveItem ? liveItem.unitPrice : it.rateValue ?? 0;
                        const displayQty = liveItem ? liveItem.quantity : 1;
                        const displayGst = liveItem ? liveItem.taxRate : it.gstRate ?? 18;
                        const isRateMissing = Number(displayRate) <= 0;
                        const needsAny =
                          !itemCfg?.skuConfirmed ||
                          !itemCfg?.qtyConfirmed ||
                          !itemCfg?.rateConfirmed ||
                          isRateMissing ||
                          !itemCfg?.gstConfirmed;
                        if (!needsAny) return null;

                        return (
                          <div
                            key={`action-${idx}`}
                            className="p-2.5 rounded-xs border border-amber-300 bg-amber-50/40 space-y-2"
                          >
                            {!itemCfg?.skuConfirmed && (
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="font-semibold">Item {idx + 1}: </span>
                                    <span>{liveItem?.description || it.query}</span>
                                    <span
                                      className={`ml-1.5 px-1.5 py-0.5 text-[10px] font-mono rounded-xs ${
                                        it.status === 'AMBIGUOUS'
                                          ? 'bg-amber-100 text-amber-900'
                                          : 'bg-red-100 text-red-800'
                                      }`}
                                    >
                                      {it.status}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => confirmItemField(idx, 'skuConfirmed')}
                                    className="px-2.5 py-1 bg-slate-900 text-white rounded-xs font-mono text-[10px]"
                                  >
                                    {it.status === 'UNMATCHED' ? 'Add as new item' : 'Confirm'}
                                  </button>
                                </div>
                                {(it.candidates.length > 0 || products.length > 0) && (
                                  <select
                                    value={liveItem?.productId || ''}
                                    onChange={(e) => void handleSelectItemProduct(idx, e.target.value)}
                                    className="w-full px-2 py-1 border border-amber-300 rounded-xs bg-white text-[11px] font-mono"
                                  >
                                    <option value="">Pick matching product from catalog...</option>
                                    {(it.candidates.length > 0 ? it.candidates : products.slice(0, 25)).map(
                                      (c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name} (Stock: {c.currentStock ?? 0})
                                        </option>
                                      ),
                                    )}
                                  </select>
                                )}
                              </div>
                            )}

                            {!itemCfg?.qtyConfirmed && (
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span>
                                  <strong>Qty:</strong> {displayQty}{' '}
                                  <span className="text-slate-500 font-mono text-[10px]">
                                    ({it.qtySource === 'default' ? 'defaulted' : it.qtySource})
                                  </span>
                                </span>
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() => confirmItemField(idx, 'qtyConfirmed')}
                                    className="px-2 py-0.5 bg-emerald-700 text-white rounded-xs font-mono text-[10px]"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => prefillChangePrompt('Change qty to ')}
                                    className="px-2 py-0.5 border border-slate-300 bg-white rounded-xs font-mono text-[10px]"
                                  >
                                    Change
                                  </button>
                                </div>
                              </div>
                            )}

                            {(!itemCfg?.rateConfirmed || isRateMissing) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex items-center gap-2">
                                  <strong>Rate (₹):</strong>
                                  {isRateMissing ? (
                                    <span className="px-1.5 py-0.5 bg-red-100 text-red-800 rounded-xs font-mono text-[10px]">
                                      Missing — required
                                    </span>
                                  ) : (
                                    <span className="font-mono">{formatINR(Number(displayRate))}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {isRateMissing ? (
                                    <QuickRateInput
                                      disabled={savingDraft}
                                      onApply={(val) => void handleQuickRateSave(idx, val)}
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => confirmItemField(idx, 'rateConfirmed')}
                                      className="px-2 py-0.5 bg-emerald-700 text-white rounded-xs font-mono text-[10px]"
                                    >
                                      Confirm
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}

                            {!itemCfg?.gstConfirmed && (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex items-center gap-1.5">
                                  <strong>GST %:</strong>
                                  <span className="font-mono">{displayGst}%</span>
                                  <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded-xs font-mono text-[10px]">
                                    Suggested from HSN — needs confirmation
                                  </span>
                                </div>
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() => confirmItemField(idx, 'gstConfirmed')}
                                    className="px-2 py-0.5 bg-emerald-700 text-white rounded-xs font-mono text-[10px]"
                                  >
                                    Use suggested
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => prefillChangePrompt('Set GST to ')}
                                    className="px-2 py-0.5 border border-slate-300 bg-white rounded-xs font-mono text-[10px]"
                                  >
                                    Change
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {parsing && (
              <div className="p-3 rounded-xs bg-slate-50 border border-slate-200 text-slate-600 font-mono flex items-center gap-2">
                <Loader2 size={14} className="animate-spin" />
                <span>Parsing invoice &amp; checking ambiguities...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendPrompt();
            }}
            className="p-3 border-t border-slate-200 flex gap-2"
          >
            <input
              ref={promptInputRef}
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Bill 4 CEAT tyres to Shree Ram Wheels..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              disabled={parsing || !prompt.trim()}
              className="px-4 py-2 bg-slate-950 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xs inline-flex items-center gap-1.5"
            >
              <Send size={13} />
              <span>Send</span>
            </button>
          </form>
        </div>

        {/* RIGHT PANE: Draft GST Invoice Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xs p-5 space-y-4">
          {!draftInvoice ? (
            <div className="py-24 text-center text-xs font-mono text-slate-400">
              Your Draft GST Invoice card will appear here after parsing a prompt.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold font-mono text-slate-950">
                      {draftInvoice.invoiceNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-xs font-bold ${
                        draftInvoice.status === 'FINALIZED'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {draftInvoice.status}
                    </span>
                    {resolution && (
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded-xs bg-slate-100 text-slate-800">
                        {resolution.taxMode === 'IGST' ? 'IGST (Interstate)' : 'CGST + SGST (Intrastate)'}
                      </span>
                    )}
                    {hasNegativeStock && (
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded-xs bg-red-100 text-red-800 inline-flex items-center gap-1">
                        <ShieldAlert size={11} /> Low/Negative Stock
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-xs mt-1 px-2 py-1 rounded-xs border ${
                      draftInvoice.status === 'DRAFT' && !confirmState.customerConfirmed
                        ? 'border-amber-400 bg-amber-50/40 text-amber-950'
                        : 'border-transparent text-slate-600 px-0'
                    }`}
                  >
                    Buyer: <strong>{draftInvoice.customerNameSnapshot}</strong>{' '}
                    {draftInvoice.customerGstinSnapshot && (
                      <span className="font-mono text-[11px]">
                        ({draftInvoice.customerGstinSnapshot}
                        {resolution?.gstinVerified ? ' ✓ Verified' : ''})
                      </span>
                    )}
                    {draftInvoice.status === 'DRAFT' && !confirmState.customerConfirmed && (
                      <span className="ml-2 px-1.5 py-0.5 bg-amber-100 text-amber-900 font-mono text-[10px] rounded-xs">
                        Needs confirmation
                      </span>
                    )}
                  </div>
                </div>

                <select
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  disabled={draftInvoice.status !== 'DRAFT'}
                  className="text-xs font-mono px-2.5 py-1.5 border border-slate-300 rounded-xs bg-white"
                >
                  {TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Editable Line Items */}
              <div className="overflow-x-auto">
                <table className="w-full text-left swiss-table border-collapse text-xs">
                  <thead>
                    <tr>
                      <th>Item / Resolution</th>
                      <th className="w-24">HSN</th>
                      <th className="w-16 text-right">Qty</th>
                      <th className="w-24 text-right">Rate</th>
                      <th className="w-16 text-right">GST%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editableItems.map((it, idx) => {
                      const resItem = resolution?.items[idx];
                      const itemCfg = confirmState.items[idx];
                      const isDraft = draftInvoice.status === 'DRAFT';
                      const skuUnconfirmed = isDraft && !itemCfg?.skuConfirmed;
                      const qtyUnconfirmed = isDraft && !itemCfg?.qtyConfirmed;
                      const rateUnconfirmed =
                        isDraft && (!itemCfg?.rateConfirmed || Number(it.unitPrice) <= 0);
                      const gstUnconfirmed = isDraft && !itemCfg?.gstConfirmed;

                      return (
                        <tr key={idx}>
                          <td className="space-y-1">
                            <input
                              type="text"
                              disabled={!isDraft}
                              value={it.description}
                              onChange={(e) =>
                                setEditableItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, description: e.target.value } : r,
                                  ),
                                )
                              }
                              title={skuUnconfirmed ? 'Needs confirmation' : undefined}
                              className={`w-full px-2 py-1 border rounded-xs text-xs ${
                                skuUnconfirmed
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : 'border-slate-300'
                              }`}
                            />
                            {resItem && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                <span
                                  className={`px-1.5 py-0.5 rounded-xs ${
                                    resItem.status === 'MATCHED'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : resItem.status === 'AMBIGUOUS'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-red-100 text-red-800'
                                  }`}
                                >
                                  SKU: {resItem.status}
                                </span>
                                {skuUnconfirmed && (
                                  <span className="px-1.5 py-0.5 rounded-xs bg-amber-100 text-amber-900">
                                    Needs confirmation
                                  </span>
                                )}
                                {resItem.candidates.length > 0 && isDraft && (
                                  <select
                                    value={it.productId || ''}
                                    onChange={(e) => void handleSelectItemProduct(idx, e.target.value)}
                                    className="px-1.5 py-0.5 border border-slate-300 rounded-xs bg-white text-[10px]"
                                  >
                                    <option value="">Switch candidate...</option>
                                    {resItem.candidates.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name} (Stock: {c.currentStock})
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            )}
                          </td>
                          <td>
                            <input
                              type="text"
                              disabled={!isDraft}
                              value={it.hsn}
                              onChange={(e) =>
                                setEditableItems((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, hsn: e.target.value } : r)),
                                )
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded-xs font-mono"
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              disabled={!isDraft}
                              value={it.quantity}
                              onChange={(e) =>
                                setEditableItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: Number(e.target.value) || 0 } : r,
                                  ),
                                )
                              }
                              title={qtyUnconfirmed ? 'Needs confirmation' : undefined}
                              className={`w-full px-2 py-1 border rounded-xs font-mono text-right ${
                                qtyUnconfirmed
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : 'border-slate-300'
                              }`}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              disabled={!isDraft}
                              value={it.unitPrice}
                              onChange={(e) =>
                                setEditableItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, unitPrice: Number(e.target.value) || 0 } : r,
                                  ),
                                )
                              }
                              title={rateUnconfirmed ? 'Needs confirmation' : undefined}
                              className={`w-full px-2 py-1 border rounded-xs font-mono text-right ${
                                rateUnconfirmed
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : 'border-slate-300'
                              }`}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              disabled={!isDraft}
                              value={it.taxRate}
                              onChange={(e) =>
                                setEditableItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, taxRate: Number(e.target.value) || 0 } : r,
                                  ),
                                )
                              }
                              title={gstUnconfirmed ? 'Needs confirmation' : undefined}
                              className={`w-full px-2 py-1 border rounded-xs font-mono text-right ${
                                gstUnconfirmed
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : 'border-slate-300'
                              }`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bill Discount & Totals */}
              <div className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-600">Bill Discount:</span>
                  <select
                    disabled={draftInvoice.status !== 'DRAFT'}
                    value={billDiscountType}
                    onChange={(e) => setBillDiscountType(e.target.value as 'AMOUNT' | 'PERCENT')}
                    className="px-2 py-1 border border-slate-300 rounded-xs font-mono bg-white"
                  >
                    <option value="AMOUNT">₹</option>
                    <option value="PERCENT">%</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={draftInvoice.status !== 'DRAFT'}
                    value={billDiscount}
                    onChange={(e) => setBillDiscount(Number(e.target.value) || 0)}
                    className="w-24 px-2 py-1 border border-slate-300 rounded-xs font-mono text-right"
                  />
                </div>

                <div className="space-y-1 font-mono text-right">
                  <div className="text-slate-600">
                    Taxable: <strong className="text-slate-900">{formatINR(Number(draftInvoice.taxableAmount))}</strong>
                  </div>
                  <div className="text-slate-600">
                    GST: <strong className="text-slate-900">{formatINR(Number(draftInvoice.taxTotal))}</strong>
                  </div>
                  <div className="text-base font-bold text-slate-950">
                    Grand Total: {formatINR(Number(draftInvoice.grandTotal))}
                  </div>
                </div>
              </div>

              {/* Actions & Readiness Gate */}
              <div className="border-t border-slate-200 pt-3 space-y-2">
                {draftInvoice.status === 'DRAFT' && unconfirmedCount > 0 && (
                  <div className="px-3 py-2 bg-amber-50 border border-amber-300 rounded-xs text-[11px] font-mono text-amber-900 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      ⚠ {unconfirmedCount} field(s) need confirmation
                      {missingRateCount > 0 ? ` (${missingRateCount} missing required rate)` : ''} before finalizing.
                    </span>
                    {canOverrideFinalize && missingRateCount === 0 && (
                      <button
                        type="button"
                        disabled={finalizing}
                        onClick={() => void handleFinalize()}
                        className="px-2.5 py-1 bg-amber-800 hover:bg-amber-900 text-white rounded-xs text-[10px] font-semibold"
                      >
                        Finalize anyway
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {draftInvoice.status === 'DRAFT' && (
                    <>
                      <button
                        type="button"
                        disabled={savingDraft}
                        onClick={() => void handleSaveInlineEdits()}
                        className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xs text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Save size={13} />
                        <span>{savingDraft ? 'Updating...' : 'Apply Inline Edits'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={finalizing || unconfirmedCount > 0 || missingRateCount > 0}
                        onClick={() => void handleFinalize()}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xs text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 size={14} />
                        <span>{finalizing ? 'Finalizing...' : 'Finalize & Post to GL'}</span>
                      </button>
                    </>
                  )}
                  {draftInvoice.status === 'FINALIZED' && (
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={() => void handleDownloadPdf()}
                      className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-white rounded-xs text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <FileDown size={14} />
                      <span>{downloadingPdf ? 'Generating PDF...' : 'Export PDF'}</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
