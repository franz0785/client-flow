import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Archive, Edit2, Eye } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatMoney, formatDate } from '../lib/format.ts';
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
import type { Client, ClientStatus } from '../types/index.ts';

const EMPTY_FORM = {
  companyName: '',
  contactPerson: '',
  email: '',
  phone: '',
  website: '',
  industry: '',
  location: '',
  address: '',
  requiredServices: '',
  description: '',
  status: 'ACTIVE' as ClientStatus,
};

export function ClientsPage() {
  const { currency, usdToInrRate, notify } = useApp();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sort, setSort] = useState('newest');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Client | null>(null);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ clients: Client[] }>('/clients', {
        params: { search, status: statusFilter, sort },
      });
      setClients(res.data.clients);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to load clients.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, search, sort, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void fetchClients(), 180);
    return () => clearTimeout(t);
  }, [fetchClients]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setForm({
      companyName: c.companyName,
      contactPerson: c.contactPerson,
      email: c.email,
      phone: c.phone,
      website: c.website,
      industry: c.industry,
      location: c.location,
      address: c.address,
      requiredServices: c.requiredServices.join(', '),
      description: c.description,
      status: c.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      ...form,
      requiredServices: form.requiredServices
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      if (editing) {
        await api.put(`/clients/${editing.id}`, payload);
        notify('Client updated.');
      } else {
        await api.post('/clients', payload);
        notify('Client created.');
      }
      setModalOpen(false);
      void fetchClients();
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to save client.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    try {
      await api.delete(`/clients/${archiveTarget.id}`);
      notify(`Archived ${archiveTarget.companyName}.`);
      setArchiveTarget(null);
      void fetchClients();
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to archive client.'), 'error');
    }
  };

  return (
    <div>
      <PageHeader
        accentLabel="Clients"
        title="Clients"
        description="Manage accounts, contacts, service requirements, and linked delivery history."
        actions={
          <button onClick={openCreate} className={BTN_PRIMARY}>
            <Plus className="h-4 w-4" /> Add Client
          </button>
        }
      />

      {/* Toolbar */}
      <div className={`${CARD_CLS} p-4 mb-5 flex flex-col md:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, industry, or location…"
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${INPUT_CLS} md:w-44`}
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className={`${INPUT_CLS} md:w-44`}
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="name_asc">Name A–Z</option>
          <option value="name_desc">Name Z–A</option>
        </select>
      </div>

      {/* Table */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        {loading ? (
          <TableSkeleton rows={6} />
        ) : clients.length === 0 ? (
          <EmptyState
            title="No clients found"
            description="Adjust your filters or add your first client organization to begin tracking projects."
            action={
              <button onClick={openCreate} className={BTN_PRIMARY}>
                <Plus className="h-4 w-4" /> Add Client
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Industry · Location</th>
                  <th className="px-5 py-3 text-right">Projects</th>
                  <th className="px-5 py-3 text-right">Total Value</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Added</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {clients.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[#F8F9FA] dark:hover:bg-[#35363A]/60 transition-colors"
                  >
                    <td className="px-5 py-3 font-medium text-[#202124] dark:text-[#E8EAED] whitespace-nowrap">
                      <Link
                        to={`/clients/${c.id}`}
                        className="hover:text-[#1A73E8] dark:hover:text-[#8AB4F8] transition-colors"
                      >
                        {c.companyName}
                      </Link>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="text-slate-700 dark:text-slate-200">{c.contactPerson}</div>
                      <div className="text-xs text-slate-500">{c.email}</div>
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {c.industry} · {c.location || '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {c.projectCount ?? 0}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(c.totalBudgetUsd ?? 0, currency, usdToInrRate)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusText status={c.status} />
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(c.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/clients/${c.id}`}
                          aria-label="View client"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <button
                          onClick={() => openEdit(c)}
                          aria-label="Edit client"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {c.status !== 'ARCHIVED' && (
                          <button
                            onClick={() => setArchiveTarget(c)}
                            aria-label="Archive client"
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Client' : 'Add New Client'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLS}>Company Name *</label>
            <input
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Contact Person *</label>
            <input
              required
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Email *</label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Phone Number</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Website</label>
            <input
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              placeholder="https://"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Industry</label>
            <input
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Location</label>
            <input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="City, Country"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
              className={INPUT_CLS}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Required Services (comma-separated)</label>
            <input
              value={form.requiredServices}
              onChange={(e) => setForm({ ...form, requiredServices: e.target.value })}
              placeholder="Website Development, UI/UX Design, AI Solutions"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Client Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Client'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!archiveTarget}
        title="Archive Client"
        message={`Archive "${archiveTarget?.companyName}"? Associated projects and history will remain preserved.`}
        confirmLabel="Archive"
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
