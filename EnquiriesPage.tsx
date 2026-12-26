import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, ArrowRightCircle, Edit2, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatMoney, formatDate, humanizeLabel } from '../lib/format.ts';
import {
  PageHeader,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Modal,
  ConfirmDialog,
  EmptyState,
  TableSkeleton,
  StatusText,
} from '../components/ui/Primitives.tsx';
import type { Enquiry, EnquirySource, EnquiryStatus, ServiceCategory, Priority } from '../types/index.ts';

const SOURCES: EnquirySource[] = ['WEBSITE', 'LINKEDIN', 'REFERRAL', 'EMAIL', 'SOCIAL_MEDIA', 'DIRECT_CONTACT', 'OTHER'];
const STATUSES: EnquiryStatus[] = ['NEW', 'CONTACTED', 'FOLLOW_UP_REQUIRED', 'PROPOSAL_SENT', 'CONVERTED', 'REJECTED'];
const SERVICES: ServiceCategory[] = ['WEBSITE_DEVELOPMENT', 'UI_UX_DESIGN', 'SOFTWARE_DEVELOPMENT', 'AI_SOLUTIONS', 'MOBILE_APPLICATION', 'OTHER'];

const makeEmptyForm = () => ({
  title: '',
  clientName: '',
  contactPerson: '',
  email: '',
  phone: '',
  requestedService: 'WEBSITE_DEVELOPMENT' as ServiceCategory,
  source: 'WEBSITE' as EnquirySource,
  budgetRange: '$15k – $25k',
  budgetEstimateUsd: 20000,
  description: '',
  enquiryDate: new Date().toISOString().slice(0, 10),
  expectedStartDate: '',
  status: 'NEW' as EnquiryStatus,
});

export function EnquiriesPage() {
  const { currency, usdToInrRate, notify } = useApp();
  const navigate = useNavigate();

  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Enquiry | null>(null);
  const [form, setForm] = useState(makeEmptyForm());
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Enquiry | null>(null);
  const [convertTarget, setConvertTarget] = useState<Enquiry | null>(null);
  const [convertForm, setConvertForm] = useState({
    createProject: true,
    projectTitle: '',
    projectDeadline: '',
    estimatedBudgetUsd: 20000,
    priority: 'HIGH' as Priority,
  });

  const fetchEnquiries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ enquiries: Enquiry[] }>('/enquiries', {
        params: { search, status: statusFilter, source: sourceFilter },
      });
      setEnquiries(res.data.enquiries);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to load enquiries.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, search, sourceFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void fetchEnquiries(), 180);
    return () => clearTimeout(t);
  }, [fetchEnquiries]);

  const openCreate = () => {
    setEditing(null);
    setForm(makeEmptyForm());
    setModalOpen(true);
  };

  const openEdit = (e: Enquiry) => {
    setEditing(e);
    setForm({
      title: e.title,
      clientName: e.clientName,
      contactPerson: e.contactPerson,
      email: e.email,
      phone: e.phone,
      requestedService: e.requestedService,
      source: e.source,
      budgetRange: e.budgetRange,
      budgetEstimateUsd: e.budgetEstimateUsd,
      description: e.description,
      enquiryDate: e.enquiryDate,
      expectedStartDate: e.expectedStartDate,
      status: e.status,
    });
    setModalOpen(true);
  };

  const openConvert = (e: Enquiry) => {
    const d = new Date();
    d.setDate(d.getDate() + 45);
    setConvertTarget(e);
    setConvertForm({
      createProject: true,
      projectTitle: e.title,
      projectDeadline: d.toISOString().slice(0, 10),
      estimatedBudgetUsd: e.budgetEstimateUsd,
      priority: 'HIGH',
    });
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/enquiries/${editing.id}`, form);
        notify('Enquiry updated.');
      } else {
        await api.post('/enquiries', form);
        notify('Enquiry created.');
      }
      setModalOpen(false);
      void fetchEnquiries();
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to save enquiry.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/enquiries/${deleteTarget.id}`);
      notify('Enquiry deleted.');
      setDeleteTarget(null);
      void fetchEnquiries();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to delete enquiry.'), 'error');
    }
  };

  const handleConvert = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!convertTarget) return;
    setSaving(true);
    try {
      const res = await api.post<{ project?: { id: string }; client: { id: string } }>(
        `/enquiries/${convertTarget.id}/convert`,
        convertForm
      );
      notify('Enquiry converted successfully!');
      setConvertTarget(null);
      void fetchEnquiries();
      if (res.data.project?.id) {
        navigate(`/projects/${res.data.project.id}`);
      } else {
        navigate(`/clients/${res.data.client.id}`);
      }
    } catch (err) {
      notify(extractErrorMessage(err, 'Conversion failed.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        accentLabel="Enquiries"
        title="Enquiries"
        description="Track inbound leads and convert confirmed opportunities straight into clients and projects."
        actions={
          <button onClick={openCreate} className={BTN_PRIMARY}>
            <Plus className="h-4 w-4" /> New Enquiry
          </button>
        }
      />

      <div className={`${CARD_CLS} p-4 mb-5 flex flex-col md:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search enquiry title, prospect, or email…"
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${INPUT_CLS} md:w-48`}>
          <option value="ALL">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{humanizeLabel(s)}</option>
          ))}
        </select>
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className={`${INPUT_CLS} md:w-44`}>
          <option value="ALL">All Sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>{humanizeLabel(s)}</option>
          ))}
        </select>
      </div>

      <div className={`${CARD_CLS} overflow-hidden`}>
        {loading ? (
          <TableSkeleton rows={6} />
        ) : enquiries.length === 0 ? (
          <EmptyState
            title="No enquiries match"
            description="Create a new enquiry or adjust your status/source filters."
            action={<button onClick={openCreate} className={BTN_PRIMARY}><Plus className="h-4 w-4" /> New Enquiry</button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Enquiry</th>
                  <th className="px-5 py-3">Prospect</th>
                  <th className="px-5 py-3">Service · Source</th>
                  <th className="px-5 py-3 text-right">Estimate ({currency})</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {enquiries.map((e) => (
                  <tr key={e.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#35363A]/60 transition-colors">
                    <td className="px-5 py-3 font-medium text-[#202124] dark:text-[#E8EAED] whitespace-nowrap">{e.title}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="text-[#202124] dark:text-[#E8EAED]">{e.clientName}</div>
                      <div className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">{e.contactPerson}</div>
                    </td>
                    <td className="px-5 py-3 text-[#5F6368] dark:text-[#BDC1C6] whitespace-nowrap">
                      {humanizeLabel(e.requestedService)} · {humanizeLabel(e.source)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#202124] dark:text-[#E8EAED] whitespace-nowrap">
                      {formatMoney(e.budgetEstimateUsd, currency, usdToInrRate)}
                    </td>
                    <td className="px-5 py-3"><StatusText status={e.status} /></td>
                    <td className="px-5 py-3 font-mono text-xs text-[#5F6368] dark:text-[#9AA0A6] whitespace-nowrap">{formatDate(e.enquiryDate)}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {e.status !== 'CONVERTED' && e.status !== 'REJECTED' && (
                          <button
                            onClick={() => openConvert(e)}
                            title="Convert to Client & Project"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] hover:bg-[#E8F0FE] dark:hover:bg-[#8AB4F8]/14 cursor-pointer"
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5" /> Convert
                          </button>
                        )}
                        <button
                          onClick={() => openEdit(e)}
                          aria-label="Edit enquiry"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(e)}
                          aria-label="Delete enquiry"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Enquiry' : 'New Enquiry'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Enquiry Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Client / Company Name *</label>
            <input required value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Contact Person *</label>
            <input required value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Email *</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Requested Service</label>
            <select value={form.requestedService} onChange={(e) => setForm({ ...form, requestedService: e.target.value as ServiceCategory })} className={INPUT_CLS}>
              {SERVICES.map((s) => <option key={s} value={s}>{humanizeLabel(s)}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Source</label>
            <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as EnquirySource })} className={INPUT_CLS}>
              {SOURCES.map((s) => <option key={s} value={s}>{humanizeLabel(s)}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Estimated Budget (USD base)</label>
            <input type="number" min={0} value={form.budgetEstimateUsd} onChange={(e) => setForm({ ...form, budgetEstimateUsd: Number(e.target.value) })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as EnquiryStatus })} className={INPUT_CLS}>
              {STATUSES.map((s) => <option key={s} value={s}>{humanizeLabel(s)}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Enquiry Date</label>
            <input type="date" required value={form.enquiryDate} onChange={(e) => setForm({ ...form, enquiryDate: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Expected Start Date</label>
            <input type="date" value={form.expectedStartDate} onChange={(e) => setForm({ ...form, expectedStartDate: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Description</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Enquiry'}</button>
          </div>
        </form>
      </Modal>

      {/* Convert Modal */}
      <Modal
        open={!!convertTarget}
        onClose={() => setConvertTarget(null)}
        title="Convert Enquiry to Client & Project"
        subtitle={convertTarget ? `${convertTarget.clientName} · ${convertTarget.title}` : undefined}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleConvert} className="space-y-4">
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={convertForm.createProject}
              onChange={(e) => setConvertForm({ ...convertForm, createProject: e.target.checked })}
              className="rounded border-slate-300"
            />
            Also create a kickoff project immediately
          </label>
          {convertForm.createProject && (
            <>
              <div>
                <label className={LABEL_CLS}>Project Title</label>
                <input required value={convertForm.projectTitle} onChange={(e) => setConvertForm({ ...convertForm, projectTitle: e.target.value })} className={INPUT_CLS} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={LABEL_CLS}>Target Deadline</label>
                  <input type="date" required value={convertForm.projectDeadline} onChange={(e) => setConvertForm({ ...convertForm, projectDeadline: e.target.value })} className={INPUT_CLS} />
                </div>
                <div>
                  <label className={LABEL_CLS}>Priority</label>
                  <select value={convertForm.priority} onChange={(e) => setConvertForm({ ...convertForm, priority: e.target.value as Priority })} className={INPUT_CLS}>
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={LABEL_CLS}>Estimated Budget (USD base)</label>
                <input type="number" min={0} value={convertForm.estimatedBudgetUsd} onChange={(e) => setConvertForm({ ...convertForm, estimatedBudgetUsd: Number(e.target.value) })} className={INPUT_CLS} />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setConvertTarget(null)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Converting…' : 'Confirm Conversion'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Enquiry"
        message={`Permanently delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
