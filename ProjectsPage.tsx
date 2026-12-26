import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, AlertTriangle } from 'lucide-react';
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
  EmptyState,
  TableSkeleton,
  StatusText,
  Avatar,
} from '../components/ui/Primitives.tsx';
import type { Project, Client, User, ServiceCategory, ProjectStatus, Priority } from '../types/index.ts';

const CATEGORIES: ServiceCategory[] = ['WEBSITE_DEVELOPMENT', 'UI_UX_DESIGN', 'SOFTWARE_DEVELOPMENT', 'AI_SOLUTIONS', 'MOBILE_APPLICATION', 'OTHER'];
const STATUSES: ProjectStatus[] = ['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ON_HOLD'];

export function ProjectsPage() {
  const { currency, usdToInrRate, notify } = useApp();
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    clientId: '',
    serviceCategory: 'SOFTWARE_DEVELOPMENT' as ServiceCategory,
    startDate: new Date().toISOString().slice(0, 10),
    deadline: '',
    priority: 'MEDIUM' as Priority,
    estimatedBudgetUsd: 25000,
    status: 'PLANNING' as ProjectStatus,
    assignedMemberIds: [] as string[],
    description: '',
    scope: '',
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const [prjRes, cliRes, usrRes] = await Promise.all([
        api.get<{ projects: Project[] }>('/projects', {
          params: { search, status: statusFilter, category: categoryFilter },
        }),
        api.get<{ clients: Client[] }>('/clients'),
        api.get<{ users: User[] }>('/users'),
      ]);
      setProjects(prjRes.data.projects);
      setClients(cliRes.data.clients);
      setUsers(usrRes.data.users);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to load projects.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, notify, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void loadProjects(), 180);
    return () => clearTimeout(t);
  }, [loadProjects]);

  const toggleMember = (uid: string) => {
    setForm((prev) => ({
      ...prev,
      assignedMemberIds: prev.assignedMemberIds.includes(uid)
        ? prev.assignedMemberIds.filter((id) => id !== uid)
        : [...prev.assignedMemberIds, uid],
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/projects', form);
      notify('Project created.');
      setModalOpen(false);
      void loadProjects();
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to create project.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        accentLabel="Projects"
        title="Projects"
        description="Monitor scope, budgets, assigned teams, milestones, and delivery deadlines."
        actions={
          <button
            onClick={() => {
              const dl = new Date();
              dl.setDate(dl.getDate() + 45);
              setForm((p) => ({
                ...p,
                clientId: clients[0]?.id || '',
                deadline: dl.toISOString().slice(0, 10),
              }));
              setModalOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="h-4 w-4" /> New Project
          </button>
        }
      />

      <div className={`${CARD_CLS} p-4 mb-5 flex flex-col md:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project title or client…"
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${INPUT_CLS} md:w-44`}>
          <option value="ALL">All Statuses</option>
          <option value="OVERDUE">Overdue Only</option>
          {STATUSES.map((s) => <option key={s} value={s}>{humanizeLabel(s)}</option>)}
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${INPUT_CLS} md:w-52`}>
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{humanizeLabel(c)}</option>)}
        </select>
      </div>

      {loading ? (
        <div className={CARD_CLS}><TableSkeleton rows={6} /></div>
      ) : projects.length === 0 ? (
        <div className={CARD_CLS}>
          <EmptyState title="No projects found" description="Create a new project or adjust your filters." />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((p) => (
            <Link
              key={p.id}
              to={`/projects/${p.id}`}
              className={`${CARD_CLS} p-5 hover:border-[#1A73E8]/50 dark:hover:border-[#8AB4F8]/50 hover:shadow-md transition-all flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <StatusText status={p.status} />
                  <span className="text-xs font-mono text-slate-500">
                    {humanizeLabel(p.priority)}
                  </span>
                </div>
                <h3 className="mt-2.5 text-base font-semibold text-slate-900 dark:text-white leading-snug">
                  {p.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {p.clientName} · {humanizeLabel(p.serviceCategory)}
                </p>

                <div className="mt-4">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {p.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E8EAED] dark:bg-[#3C4043] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${p.progress >= 100 ? 'bg-[#34A853]' : 'bg-[#1A73E8]'}`}
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex -space-x-2">
                  {(p.members || []).slice(0, 3).map((m) => (
                    <Avatar key={m.id} src={m.avatarUrl} name={m.name} size="sm" />
                  ))}
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(p.estimatedBudgetUsd, currency, usdToInrRate, true)}
                  </p>
                  <p
                    className={`font-mono text-[11px] flex items-center justify-end gap-1 ${
                      p.overdue ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {p.overdue && <AlertTriangle className="h-3 w-3" />}
                    {formatDate(p.deadline)}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Project" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Project Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Client *</label>
            <select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} className={INPUT_CLS}>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Service Category</label>
            <select value={form.serviceCategory} onChange={(e) => setForm({ ...form, serviceCategory: e.target.value as ServiceCategory })} className={INPUT_CLS}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{humanizeLabel(c)}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Start Date</label>
            <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Deadline *</label>
            <input type="date" required value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })} className={INPUT_CLS}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Estimated Budget (USD base)</label>
            <input type="number" min={0} required value={form.estimatedBudgetUsd} onChange={(e) => setForm({ ...form, estimatedBudgetUsd: Number(e.target.value) })} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Assign Team Members</label>
            <div className="flex flex-wrap gap-2">
              {users.map((u) => {
                const selected = form.assignedMemberIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleMember(u.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#1A73E8] dark:border-[#8AB4F8] bg-[#E8F0FE] dark:bg-[#8AB4F8]/16 text-[#1A73E8] dark:text-[#8AB4F8]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {u.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Creating…' : 'Create Project'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
