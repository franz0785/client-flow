import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatDate, humanizeLabel } from '../lib/format.ts';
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
import type { Task, Project, User, TaskStatus, Priority } from '../types/index.ts';

export function TasksPage() {
  const { notify } = useApp();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [form, setForm] = useState({
    projectId: '',
    title: '',
    description: '',
    assignedUserId: '',
    priority: 'MEDIUM' as Priority,
    startDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date().toISOString().slice(0, 10),
    status: 'TO_DO' as TaskStatus,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, pRes, uRes] = await Promise.all([
        api.get<{ tasks: Task[] }>('/tasks', {
          params: { search, status: statusFilter, assignedUserId: assigneeFilter },
        }),
        api.get<{ projects: Project[] }>('/projects'),
        api.get<{ users: User[] }>('/users'),
      ]);
      setTasks(tRes.data.tasks);
      setProjects(pRes.data.projects);
      setUsers(uRes.data.users);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to load tasks.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [assigneeFilter, notify, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void loadAll(), 180);
    return () => clearTimeout(t);
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/tasks', form);
      notify('Task created.');
      setModalOpen(false);
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to create task.'), 'error');
    }
  };

  const updateStatus = async (t: Task, status: TaskStatus) => {
    try {
      await api.put(`/tasks/${t.id}`, { status });
      notify(`Updated "${t.title}" to ${humanizeLabel(status)}.`);
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to update task.'), 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/tasks/${deleteTarget.id}`);
      notify('Task deleted.');
      setDeleteTarget(null);
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to delete task.'), 'error');
    }
  };

  return (
    <div>
      <PageHeader
        accentLabel="Tasks & Milestones"
        title="Tasks"
        description="Track deliverables across all active projects and update progress directly."
        actions={
          <button
            onClick={() => {
              setForm((p) => ({
                ...p,
                projectId: projects[0]?.id || '',
                assignedUserId: users[0]?.id || '',
              }));
              setModalOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="h-4 w-4" /> New Task
          </button>
        }
      />

      <div className={`${CARD_CLS} p-4 mb-5 flex flex-col md:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks or projects…"
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${INPUT_CLS} md:w-44`}>
          <option value="ALL">All Statuses</option>
          <option value="TO_DO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="COMPLETED">Completed</option>
        </select>
        <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className={`${INPUT_CLS} md:w-48`}>
          <option value="">All Assignees</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>

      <div className={`${CARD_CLS} overflow-hidden`}>
        {loading ? (
          <TableSkeleton rows={8} />
        ) : tasks.length === 0 ? (
          <EmptyState title="No tasks match" description="Create a new task or adjust filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Task</th>
                  <th className="px-5 py-3">Project</th>
                  <th className="px-5 py-3">Assignee</th>
                  <th className="px-5 py-3">Priority</th>
                  <th className="px-5 py-3">Due Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#35363A]/60 transition-colors">
                    <td className="px-5 py-3 font-medium text-[#202124] dark:text-[#E8EAED] whitespace-nowrap">{t.title}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <Link to={`/projects/${t.projectId}`} className="text-[#1A73E8] dark:text-[#8AB4F8] hover:underline">
                        {t.projectTitle}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-[#5F6368] dark:text-[#BDC1C6] whitespace-nowrap">{t.assignedUser?.name || 'Unassigned'}</td>
                    <td className="px-5 py-3"><StatusText status={t.priority} /></td>
                    <td className="px-5 py-3 font-mono text-xs text-[#5F6368] dark:text-[#9AA0A6] whitespace-nowrap">{formatDate(t.dueDate)}</td>
                    <td className="px-5 py-3">
                      <select
                        value={t.status}
                        onChange={(e) => void updateStatus(t, e.target.value as TaskStatus)}
                        className="rounded-md border border-[#DADCE0] dark:border-[#5F6368]/60 bg-white dark:bg-[#202124] px-2 py-1 text-xs text-[#202124] dark:text-[#E8EAED]"
                      >
                        <option value="TO_DO">To Do</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="IN_REVIEW">In Review</option>
                        <option value="COMPLETED">Completed</option>
                      </select>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => setDeleteTarget(t)}
                        aria-label="Delete task"
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Task" maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className={LABEL_CLS}>Task Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Project *</label>
            <select required value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} className={INPUT_CLS}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Assignee</label>
              <select value={form.assignedUserId} onChange={(e) => setForm({ ...form, assignedUserId: e.target.value })} className={INPUT_CLS}>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })} className={INPUT_CLS}>
                <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Start Date</label>
              <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Due Date</label>
              <input type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}>Create Task</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Task"
        message={`Delete task "${deleteTarget?.title}"? Linked project progress will recalculate automatically.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
