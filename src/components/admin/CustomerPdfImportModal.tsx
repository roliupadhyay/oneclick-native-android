import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  computeStatusFromExpiry,
  DAILY_STATUS_PDF_ROWS,
  EditableCustomerImportRow,
  formatShortDateIndia,
  parseOneOttPlanDetails,
} from '../../data/dailyStatusPdfCustomers';
import { CustomerAccount } from '../../types/isp';
import { BulkCustomerImportResult } from '../../hooks/useISPStore';
import { parseCustomerPdfFile } from '../../utils/customerPdfParser';

interface CustomerPdfImportModalProps {
  isOpen: boolean;
  existingCustomers: CustomerAccount[];
  onClose: () => void;
  onImportRows: (
    rows: EditableCustomerImportRow[]
  ) => Promise<BulkCustomerImportResult> | BulkCustomerImportResult;
}

export const CustomerPdfImportModal: React.FC<CustomerPdfImportModalProps> = ({
  isOpen,
  existingCustomers,
  onClose,
  onImportRows,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<EditableCustomerImportRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'new' | 'update' | 'issues'>('all');
  const [importSummary, setImportSummary] = useState<string>('');

  const existingUserIdSet = useMemo(
    () => new Set(existingCustomers.map((c) => c.userId.trim().toLowerCase())),
    [existingCustomers]
  );

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setError('');
    setImportSummary('');
    setFileName(file.name);
    setParsing(true);
    setProgressText('Reading PDF pages...');

    try {
      const parsed = await parseCustomerPdfFile(file, existingUserIdSet, (page, total) => {
        setProgressText(`Extracting customer rows — Page ${page} of ${total}...`);
      });

      if (parsed.length === 0) {
        setError(
          'No customer table rows were detected in this file. Please upload a OneOTT DailyStatusAnalysis PDF or CSV customer export.'
        );
        setRows([]);
      } else {
        setRows(parsed);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not parse file: ${err.message}`
          : 'Unable to parse the uploaded PDF file. Please try again.'
      );
    } finally {
      setParsing(false);
      setProgressText('');
    }
  };

  const handleLoadBuiltInDailyStatusPdf = () => {
    setError('');
    setImportSummary('');
    setFileName('DailyStatusAnalysis__1__4253db49.pdf (192 Records)');
    const preloaded: EditableCustomerImportRow[] = DAILY_STATUS_PDF_ROWS.map((item, idx) => {
      const formattedExpiry = formatShortDateIndia(item.expiryDateRaw);
      const formattedAct = formatShortDateIndia(item.activationDateRaw);
      return {
        rowKey: `seed-${idx}-${item.userId}`,
        selected: true,
        userId: item.userId,
        fullName: item.fullName,
        mobile: item.mobile,
        planCode: item.planCode,
        expiryDate: formattedExpiry,
        activationDate: formattedAct,
        address: item.address,
        status: computeStatusFromExpiry(item.expiryDateRaw),
        isExisting: existingUserIdSet.has(item.userId.toLowerCase()),
      };
    });
    setRows(preloaded);
  };

  const updateRowField = <K extends keyof EditableCustomerImportRow>(
    rowKey: string,
    field: K,
    value: EditableCustomerImportRow[K]
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const next: EditableCustomerImportRow = { ...row, [field]: value };
        if (field === 'userId' && typeof value === 'string') {
          next.isExisting = existingUserIdSet.has(value.trim().toLowerCase());
        }
        if (field === 'expiryDate' && typeof value === 'string') {
          next.status = computeStatusFromExpiry(value);
        }
        return next;
      })
    );
  };

  const handleAddBlankRow = () => {
    const newRow: EditableCustomerImportRow = {
      rowKey: `manual-${Date.now()}`,
      selected: true,
      userId: '',
      fullName: '',
      mobile: '',
      planCode: 'UL_50Mbps_M',
      expiryDate: formatShortDateIndia(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
      activationDate: formatShortDateIndia(new Date()),
      address: 'Kalyan East 421306',
      status: 'active',
      isExisting: false,
    };
    setRows((prev) => [newRow, ...prev]);
  };

  const handleDeleteRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const stats = useMemo(() => {
    let selectedCount = 0;
    let newCount = 0;
    let updateCount = 0;
    let issuesCount = 0;

    for (const r of rows) {
      const cleanMob = r.mobile.replace(/\D/g, '');
      const hasIssue = !r.userId.trim() || !r.fullName.trim() || cleanMob.length !== 10;
      if (hasIssue) issuesCount += 1;
      if (r.selected) selectedCount += 1;
      if (r.isExisting) updateCount += 1;
      else newCount += 1;
    }

    return { total: rows.length, selectedCount, newCount, updateCount, issuesCount };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterMode === 'new' && r.isExisting) return false;
      if (filterMode === 'update' && !r.isExisting) return false;
      if (filterMode === 'issues') {
        const cleanMob = r.mobile.replace(/\D/g, '');
        if (r.userId.trim() && r.fullName.trim() && cleanMob.length === 10) return false;
      }
      if (!q) return true;
      return (
        r.userId.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.mobile.includes(q) ||
        r.planCode.toLowerCase().includes(q) ||
        r.address.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, filterMode]);

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => r.selected);

  const toggleSelectAllFiltered = () => {
    const filteredKeys = new Set(filteredRows.map((r) => r.rowKey));
    const nextVal = !allFilteredSelected;
    setRows((prev) =>
      prev.map((r) => (filteredKeys.has(r.rowKey) ? { ...r, selected: nextVal } : r))
    );
  };

  const handleConfirmImport = async () => {
    setError('');
    setImportSummary('');
    const selectedRows = rows.filter((r) => r.selected && r.userId.trim() && r.fullName.trim());
    if (selectedRows.length === 0) {
      setError('Select at least one valid customer row (with User ID and Full Name) to import.');
      return;
    }
    setSaving(true);
    try {
      const res = await onImportRows(selectedRows);
      const totalLocal = res.addedCount + res.updatedCount;
      if (res.firestoreSynced) {
        setImportSummary(
          `Saved ${totalLocal} customers (${res.addedCount} new, ${res.updatedCount} updated${res.skippedCount > 0 ? `, ${res.skippedCount} skipped` : ''}) straight into Firebase Firestore customers collection (${res.firestoreCount} upserted) and synced to Admin Portal & Customer Login.`
        );
      } else if (res.firestoreError) {
        setImportSummary(
          `Saved ${totalLocal} customers locally (${res.addedCount} new, ${res.updatedCount} updated). Firestore sync note: ${res.firestoreError}`
        );
      } else {
        setImportSummary(
          `Successfully saved ${totalLocal} customer records (${res.addedCount} added, ${res.updatedCount} updated${res.skippedCount > 0 ? `, ${res.skippedCount} skipped` : ''}).`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Failed to save customers: ${err.message}`
          : 'Failed to save customer records. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-xs">
      <div className="my-auto flex max-h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-[#0A1E46] px-5 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <FileUp className="h-5 w-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Upload Customer PDF &amp; Save to Firestore
              </h2>
              <p className="text-xs text-blue-100 truncate">
                Upload OneOTT DailyStatusAnalysis PDF or CSV to review, edit inline, and upsert straight into Firebase Firestore customers.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-white/80 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Upload Zone & Quick Actions */}
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,.tsv,.txt,application/pdf,text/csv"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] || null;
                  void handleFileChange(chosen);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={parsing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D63C9] hover:bg-[#094fa3] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                <span>{parsing ? 'Parsing File...' : 'Choose Customer PDF / CSV'}</span>
              </button>

              <button
                type="button"
                disabled={parsing}
                onClick={handleLoadBuiltInDailyStatusPdf}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer disabled:opacity-60"
              >
                <FileText className="h-4 w-4 text-[#F96302]" />
                <span>Inspect Seeded 10-Page PDF (192)</span>
              </button>

              <button
                type="button"
                onClick={handleAddBlankRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>

            {fileName && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-[#0A1E46]">
                <FileSpreadsheet className="h-4 w-4 text-[#0D63C9] shrink-0" />
                <span className="truncate max-w-[260px]">{fileName}</span>
              </div>
            )}
          </div>

          {progressText && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>{progressText}</span>
            </div>
          )}

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {importSummary && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{importSummary}</span>
            </div>
          )}
        </div>

        {/* Filter & Stats Bar */}
        {rows.length > 0 && (
          <div className="border-b border-slate-200 bg-white px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter preview by User ID, Name, Mobile, Plan, or Address..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 focus:border-[#0D63C9] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${stats.total})` },
                  { id: 'new', label: `New (${stats.newCount})` },
                  { id: 'update', label: `Existing Update (${stats.updateCount})` },
                  { id: 'issues', label: `Needs Check (${stats.issuesCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    filterMode === tab.id
                      ? 'bg-[#0A1E46] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Editable Preview Table */}
        <div className="flex-1 overflow-auto bg-white">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0D63C9]">
                <FileUp className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                Drop or Select a Customer PDF Report
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Supports multi-page OneOTT DailyStatusAnalysis PDF files and CSV spreadsheets. Every extracted field (User ID, Full Name, Mobile, Plan, Expiry Date, Address, Status) can be edited directly in the preview table before saving.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F96302] hover:bg-[#e05800] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span>Select PDF File</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadBuiltInDailyStatusPdf}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <FileText className="h-4 w-4 text-[#0D63C9]" />
                  <span>Preview Attached 10-Page PDF (192 Customers)</span>
                </button>
              </div>
            </div>
          ) : (
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="h-4 w-4 rounded border-slate-300 text-[#0D63C9] cursor-pointer"
                      title="Select / deselect all visible rows"
                    />
                  </th>
                  <th className="px-2.5 py-2.5 w-40">User ID</th>
                  <th className="px-2.5 py-2.5 w-44">Full Name</th>
                  <th className="px-2.5 py-2.5 w-32">10-Digit Mobile</th>
                  <th className="px-2.5 py-2.5 w-40">Plan Code</th>
                  <th className="px-2.5 py-2.5 w-32">Expiry Date</th>
                  <th className="px-2.5 py-2.5">Address / Area</th>
                  <th className="px-2.5 py-2.5 w-32">Status</th>
                  <th className="px-2.5 py-2.5 w-12 text-center">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const cleanMob = row.mobile.replace(/\D/g, '');
                  const mobInvalid = cleanMob.length !== 10;
                  const parsedPlan = parseOneOttPlanDetails(row.planCode);
                  return (
                    <tr
                      key={row.rowKey}
                      className={`${row.selected ? 'bg-white' : 'bg-slate-50/70 opacity-65'} hover:bg-blue-50/40`}
                    >
                      <td className="px-3 py-2 align-top">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) => updateRowField(row.rowKey, 'selected', e.target.checked)}
                          className="mt-1.5 h-4 w-4 rounded border-slate-300 text-[#0D63C9] cursor-pointer"
                        />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={row.userId}
                          onChange={(e) => updateRowField(row.rowKey, 'userId', e.target.value)}
                          placeholder="user_click"
                          className={`w-full rounded border px-2 py-1 font-mono text-[11px] font-semibold focus:outline-none focus:border-[#0D63C9] ${
                            !row.userId.trim() ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'
                          }`}
                        />
                        <span
                          className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            row.isExisting
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {row.isExisting ? 'Update existing' : 'New customer'}
                        </span>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={row.fullName}
                          onChange={(e) => updateRowField(row.rowKey, 'fullName', e.target.value)}
                          placeholder="Full Name"
                          className={`w-full rounded border px-2 py-1 text-xs font-medium focus:outline-none focus:border-[#0D63C9] ${
                            !row.fullName.trim() ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'
                          }`}
                        />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={row.mobile}
                          maxLength={10}
                          onChange={(e) =>
                            updateRowField(row.rowKey, 'mobile', e.target.value.replace(/\D/g, '').slice(0, 10))
                          }
                          placeholder="10-digit mobile"
                          className={`w-full rounded border px-2 py-1 font-mono text-xs focus:outline-none focus:border-[#0D63C9] ${
                            mobInvalid ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white'
                          }`}
                        />
                        {mobInvalid && (
                          <span className="mt-0.5 block text-[10px] text-amber-700">Check 10 digits</span>
                        )}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={row.planCode}
                          onChange={(e) => updateRowField(row.rowKey, 'planCode', e.target.value)}
                          placeholder="UL_50Mbps_M"
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] focus:outline-none focus:border-[#0D63C9]"
                        />
                        <span className="mt-0.5 block text-[10px] text-slate-500">
                          {parsedPlan.speedMbps} Mbps · {parsedPlan.tenureLabel}
                        </span>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={row.expiryDate}
                          onChange={(e) => updateRowField(row.rowKey, 'expiryDate', e.target.value)}
                          placeholder="24 Mar 2027"
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#0D63C9]"
                        />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={row.address}
                          onChange={(e) => updateRowField(row.rowKey, 'address', e.target.value)}
                          placeholder="Building / Society / Area"
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#0D63C9]"
                        />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <select
                          value={row.status}
                          onChange={(e) =>
                            updateRowField(
                              row.rowKey,
                              'status',
                              e.target.value as CustomerAccount['connectionStatus']
                            )
                          }
                          className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-[#0D63C9]"
                        >
                          <option value="active">Active</option>
                          <option value="expiring_soon">Expiring Soon</option>
                          <option value="expired">Expired</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </td>
                      <td className="px-2 py-2 align-top text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.rowKey)}
                          className="mt-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                          title="Remove row from import"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <p className="text-xs text-slate-600">
            {rows.length > 0 ? (
              <>
                Selected <strong className="text-slate-900">{stats.selectedCount}</strong> of{' '}
                <strong className="text-slate-900">{stats.total}</strong> customers ({stats.newCount} new,{' '}
                {stats.updateCount} updates)
              </>
            ) : (
              'Ready to parse multi-page OneOTT PDF or CSV files.'
            )}
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={stats.selectedCount === 0 || parsing || saving}
              onClick={() => void handleConfirmImport()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F96302] hover:bg-[#e05800] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {saving
                  ? `Saving ${stats.selectedCount} to Firestore...`
                  : `Save ${stats.selectedCount} Customers to Firestore`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
