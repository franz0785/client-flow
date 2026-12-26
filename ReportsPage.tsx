import { useState, useEffect, useCallback } from 'react';
import { Download, FileSpreadsheet, Search } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { api, extractErrorMessage } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatMoney, humanizeLabel, exportRowsToCsv } from '../lib/format.ts';
import {
  PageHeader,
  CARD_CLS,
  INPUT_CLS,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  TableSkeleton,
} from '../components/ui/Primitives.tsx';
import type { Client } from '../types/index.ts';

const REPORT_TYPES = [
  { key: 'client-growth', label: 'Client Growth' },
  { key: 'enquiry-conversion', label: 'Enquiry Conversion' },
  { key: 'project-completion', label: 'Project Completion' },
  { key: 'project-status', label: 'Project Status' },
  { key: 'team-tasks', label: 'Team Tasks' },
  { key: 'overdue-projects', label: 'Overdue Projects' },
  { key: 'follow-ups', label: 'Follow-ups' },
];

type ReportRow = Record<string, string | number>;

interface ReportResponse {
  type: string;
  rows: ReportRow[];
  summary: Record<string, number>;
}

export function ReportsPage() {
  const { currency, usdToInrRate, settings, notify } = useApp();
  const [reportType, setReportType] = useState('project-status');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [clientId, setClientId] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<Client[]>([]);
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<{ clients: Client[] }>('/clients').then((r) => setClients(r.data.clients)).catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<ReportResponse>(`/reports/${reportType}`, {
        params: { startDate, endDate, clientId, category, search },
      });
      setData(res.data);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to generate report.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [category, clientId, endDate, notify, reportType, search, startDate]);

  useEffect(() => {
    const t = setTimeout(() => void loadReport(), 180);
    return () => clearTimeout(t);
  }, [loadReport]);

  const rawRows = data?.rows || [];
  const columns = rawRows.length > 0 ? Object.keys(rawRows[0]).filter((k) => k !== 'id') : [];

  const formatCell = (col: string, val: string | number) => {
    if (col === 'budgetUsd') {
      return formatMoney(Number(val) || 0, currency, usdToInrRate);
    }
    if (col === 'progress') return `${val}%`;
    if (['status', 'priority', 'category', 'service', 'source', 'type'].includes(col)) {
      return humanizeLabel(String(val));
    }
    return String(val ?? '—');
  };

  const formatHeader = (col: string) => {
    if (col === 'budgetUsd') return `Budget (${currency})`;
    return humanizeLabel(col.replace(/([A-Z])/g, ' $1'));
  };

  const handleExportCsv = () => {
    if (!rawRows.length) return;
    const headers = columns.map(formatHeader);
    const body = rawRows.map((r) => columns.map((c) => formatCell(c, r[c])));
    exportRowsToCsv(`clientflow_${reportType}_${currency.toLowerCase()}.csv`, headers, body);
    notify('CSV report downloaded.');
  };

  const handleExportPdf = () => {
    if (!rawRows.length) return;
    const doc = new jsPDF({ orientation: 'landscape' });
    const title = `${settings.companyName} — ${REPORT_TYPES.find((r) => r.key === reportType)?.label} Report`;
    doc.setFontSize(14);
    doc.text(title, 14, 16);
    doc.setFontSize(9);
    doc.text(`Currency: ${currency} | Generated: ${new Date().toLocaleDateString()}`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [columns.map(formatHeader)],
      body: rawRows.map((r) => columns.map((c) => formatCell(c, r[c]))),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [26, 115, 232] },
    });
    doc.save(`clientflow_${reportType}_${currency.toLowerCase()}.pdf`);
    notify('PDF report downloaded.');
  };

  return (
    <div>
      <PageHeader
        accentLabel="Reports"
        title="Reports & Analytics"
        description={`Real-time exports built directly from database records · Currency: ${currency}`}
        actions={
          <>
            <button onClick={handleExportCsv} disabled={!rawRows.length} className={BTN_SECONDARY}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </button>
            <button onClick={handleExportPdf} disabled={!rawRows.length} className={BTN_PRIMARY}>
              <Download className="h-4 w-4" /> Export PDF
            </button>
          </>
        }
      />

      {/* Report Type Tabs */}
      <div className="flex flex-wrap gap-1.5 mb-5">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.key}
            onClick={() => setReportType(rt.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              reportType === rt.key
                ? 'border-[#1A73E8] bg-[#1A73E8] text-white'
                : 'border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] text-[#5F6368] dark:text-[#BDC1C6] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A]'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className={`${CARD_CLS} p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3`}>
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search records…" className={`${INPUT_CLS} pl-9`} />
        </div>
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={INPUT_CLS} aria-label="Start date" />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={INPUT_CLS} aria-label="End date" />
        <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={INPUT_CLS}>
          <option value="ALL">All Clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
          <option value="ALL">All Services</option>
          <option value="WEBSITE_DEVELOPMENT">Website Development</option>
          <option value="UI_UX_DESIGN">UI/UX Design</option>
          <option value="SOFTWARE_DEVELOPMENT">Software Development</option>
          <option value="AI_SOLUTIONS">AI Solutions</option>
          <option value="MOBILE_APPLICATION">Mobile Application</option>
          <option value="OTHER">Other</option>
        </select>
      </div>

      {/* Summary Strip */}
      {data?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
          {Object.entries(data.summary).map(([k, v]) => (
            <div key={k} className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-slate-500">{formatHeader(k)}</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {k === 'totalBudgetUsd'
                  ? formatMoney(v, currency, usdToInrRate)
                  : k.toLowerCase().includes('rate') || k.toLowerCase().includes('progress')
                  ? `${v}%`
                  : v}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Results Table */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        {loading ? (
          <TableSkeleton rows={6} />
        ) : rawRows.length === 0 ? (
          <EmptyState title="No report records match" description="Try expanding your date range or clearing filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="px-5 py-3 whitespace-nowrap">
                      {formatHeader(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {rawRows.map((row, idx) => (
                  <tr key={String(row.id ?? idx)} className="hover:bg-[#F8F9FA] dark:hover:bg-[#35363A]/60 transition-colors">
                    {columns.map((col) => (
                      <td
                        key={col}
                        className={`px-5 py-3 whitespace-nowrap ${
                          ['budgetUsd', 'progress', 'projects', 'dueDate', 'deadline', 'createdDate', 'enquiryDate', 'scheduledDate'].includes(col)
                            ? 'font-mono text-xs tabular-nums'
                            : ''
                        } text-slate-700 dark:text-slate-200`}
                      >
                        {formatCell(col, row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
