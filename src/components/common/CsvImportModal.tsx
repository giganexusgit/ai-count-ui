import React, { useState } from 'react';
import { Download, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { exportToCsv, parseCsv } from '../../utils/csv';

interface CsvImportModalProps {
  isOpen: boolean;
  title: string;
  templateFilename: string;
  templateHeaders: string[];
  sampleRow: (string | number)[];
  onImportRow: (row: Record<string, string>) => Promise<void>;
  onComplete?: () => void;
  onClose: () => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  title,
  templateFilename,
  templateHeaders,
  sampleRow,
  onImportRow,
  onComplete,
  onClose,
}) => {
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{
    processed: number;
    total: number;
    succeeded: number;
    failed: number;
  } | null>(null);
  const [result, setResult] = useState<{
    succeeded: number;
    failed: number;
    errors: string[];
  } | null>(null);
  const [parseError, setParseError] = useState('');

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setParseError('');
    setResult(null);
    setProgress(null);
    if (!file) {
      setFileName('');
      setParsedRows([]);
      return;
    }

    try {
      const text = await file.text();
      const { rows } = parseCsv(text);
      if (rows.length === 0) {
        setParseError('No data rows found in the selected CSV file.');
        setParsedRows([]);
      } else {
        setFileName(file.name);
        setParsedRows(rows);
      }
    } catch {
      setParseError('Unable to read the CSV file.');
      setParsedRows([]);
    }
  };

  const handleImport = async () => {
    if (parsedRows.length === 0 || importing) return;
    setImporting(true);
    setResult(null);
    const total = parsedRows.length;
    setProgress({ processed: 0, total, succeeded: 0, failed: 0 });
    let succeeded = 0;
    const errors: string[] = [];

    for (let i = 0; i < total; i++) {
      try {
        await onImportRow(parsedRows[i]);
        succeeded++;
      } catch (err: any) {
        const msg = err?.message || 'Failed to import row';
        errors.push(`Row ${i + 2}: ${msg}`);
      }
      setProgress({
        processed: i + 1,
        total,
        succeeded,
        failed: errors.length,
      });
    }

    setResult({ succeeded, failed: errors.length, errors });
    setImporting(false);
    if (succeeded > 0 && onComplete) {
      onComplete();
    }
  };

  const handleClose = () => {
    if (importing) return;
    setFileName('');
    setParsedRows([]);
    setProgress(null);
    setResult(null);
    setParseError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-300 rounded-xs shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-950 tracking-tight">{title}</h3>
            <p className="text-xs text-slate-500 font-mono">CSV bulk import</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 rounded-xs hover:bg-slate-100 text-slate-400 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xs flex items-center justify-between gap-3">
            <span className="text-slate-600">
              Use the CSV template with columns:{' '}
              <span className="font-mono text-slate-900">{templateHeaders.join(', ')}</span>
            </span>
            <button
              type="button"
              onClick={() => exportToCsv(templateFilename, templateHeaders, [sampleRow])}
              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Download size={13} />
              <span>Template</span>
            </button>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">Select CSV File</label>
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={importing}
              onChange={handleFileChange}
              className="w-full text-xs text-slate-700 disabled:opacity-50 file:mr-3 file:py-2 file:px-3 file:rounded-xs file:border file:border-slate-300 file:bg-slate-50 file:text-slate-800 file:font-semibold hover:file:bg-slate-100"
            />
            {fileName && parsedRows.length > 0 && (
              <p className="mt-1.5 font-mono text-emerald-700">
                Ready to import {parsedRows.length} row(s) from {fileName}.
              </p>
            )}
          </div>

          {parseError && (
            <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {progress && (importing || result) && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-slate-700">
                <span>
                  {importing ? 'Importing…' : 'Completed'} ({progress.processed} / {progress.total})
                </span>
                <span>{Math.round((progress.processed / progress.total) * 100)}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-xs overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    progress.failed > 0 && !importing ? 'bg-amber-500' : 'bg-slate-950'
                  }`}
                  style={{
                    width: `${Math.round((progress.processed / progress.total) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-2">
              <div className="p-3 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-xs flex items-center gap-2">
                <CheckCircle2 size={15} className="shrink-0 text-emerald-700" />
                <span>
                  Imported <strong>{result.succeeded}</strong> row(s)
                  {result.failed > 0 ? `, ${result.failed} failed.` : ' successfully.'}
                </span>
              </div>
              {result.errors.length > 0 && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xs max-h-32 overflow-y-auto space-y-1 font-mono text-[11px]">
                  {result.errors.map((err, idx) => (
                    <div key={idx}>{err}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={importing}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xs hover:bg-slate-50 font-medium"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={importing || parsedRows.length === 0}
              className="px-5 py-2 bg-slate-950 text-white hover:bg-slate-800 rounded-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Upload size={14} />
              <span>{importing ? 'Importing…' : `Import (${parsedRows.length})`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
