import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Plus, Upload, Download, Trash2, CheckCircle2 } from 'lucide-react';
import { api, extractErrorMessage, getAuthToken } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatMoney, formatDate, formatFileSize, humanizeLabel } from '../lib/format.ts';
import {
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Modal,
  StatusText,
  Avatar,
  TableSkeleton,
} from '../components/ui/Primitives.tsx';
import type {
  Project,
  Client,
  User,
  Task,
  Milestone,
  DocumentItem,
  ActivityLog,
  TaskStatus,
  MilestoneStatus,
  Priority,
} from '../types/index.ts';

interface ProjectDetailData {
  project: Project;
  client: Client | null;
  members: User[];
  tasks: Task[];
  milestones: Milestone[];
  documents: DocumentItem[];
  activity: ActivityLog[];
}

export function ProjectDetailPage() {
  const { id } = useParams();
  const { currency, usdToInrRate, notify } = useApp();
  const [data, setData] = useState<ProjectDetailData | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'tasks' | 'milestones' | 'documents' | 'activity'>('overview');

  const [taskModal, setTaskModal] = useState(false);
  const [milestoneModal, setMilestoneModal] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedUserId: '',
    priority: 'MEDIUM' as Priority,
    startDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date().toISOString().slice(0, 10),
    status: 'TO_DO' as TaskStatus,
  });

  const [msForm, setMsForm] = useState({
    name: '',
    description: '',
    dueDate: new Date().toISOString().slice(0, 10),
    status: 'PENDING' as MilestoneStatus,
    completionPercentage: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [prjRes, usrRes] = await Promise.all([
        api.get<ProjectDetailData>(`/projects/${id}`),
        api.get<{ users: User[] }>('/users'),
      ]);
      setData(prjRes.data);
      setUsers(usrRes.data.users);
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to load project.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [id, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/tasks', {
        ...taskForm,
        projectId: id,
        assignedUserId: taskForm.assignedUserId || users[0]?.id,
      });
      notify('Task created.');
      setTaskModal(false);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to create task.'), 'error');
    }
  };

  const updateTaskStatus = async (t: Task, status: TaskStatus) => {
    try {
      await api.put(`/tasks/${t.id}`, { status });
      notify(`Task marked ${humanizeLabel(status)}.`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to update task.'), 'error');
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/milestones', { ...msForm, projectId: id });
      notify('Milestone added.');
      setMilestoneModal(false);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to add milestone.'), 'error');
    }
  };

  const completeMilestone = async (m: Milestone) => {
    try {
      await api.put(`/milestones/${m.id}`, { status: 'COMPLETED', completionPercentage: 100 });
      notify(`Milestone "${m.name}" completed.`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to update milestone.'), 'error');
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !data) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('projectId', data.project.id);
      if (data.client) fd.append('clientId', data.client.id);
      await api.post('/documents/upload', fd);
      notify(`Uploaded ${file.name}.`);
      void load();
    } catch (err) {
      notify(extractErrorMessage(err, 'File upload failed.'), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDownload = async (doc: DocumentItem) => {
    const token = getAuthToken();
    const res = await fetch(`/api/documents/${doc.id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      notify('Download failed.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.originalName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDoc = async (docId: string) => {
    try {
      await api.delete(`/documents/${docId}`);
      notify('Document removed.');
      void load();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to delete document.'), 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className={CARD_CLS}><TableSkeleton rows={6} /></div>
    );
  }

  const { project, client, members, tasks, milestones, documents, activity } = data;

  return (
    <div>
      <Link to="/projects" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-4">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
      </Link>

      <div className={`${CARD_CLS} p-6 mb-6`}>
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <StatusText status={project.status} />
              <span className="text-xs font-mono text-slate-500">{humanizeLabel(project.priority)} Priority</span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {project.title}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {client ? (
                <Link to={`/clients/${client.id}`} className="text-[#1A73E8] dark:text-[#8AB4F8] hover:underline">
                  {client.companyName}
                </Link>
              ) : (
                'No client'
              )}{' '}
              · {humanizeLabel(project.serviceCategory)} · {formatDate(project.startDate)} – {formatDate(project.deadline)}
            </p>
          </div>
          <div className="text-left lg:text-right shrink-0">
            <p className="text-xs text-slate-500">Estimated Budget</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(project.estimatedBudgetUsd, currency, usdToInrRate)}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-500">Overall Progress</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{project.progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-[#E8EAED] dark:bg-[#3C4043] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${project.progress >= 100 ? 'bg-[#34A853]' : 'bg-[#1A73E8]'}`}
              style={{ width: `${project.progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 mb-5 overflow-x-auto">
        {(
          [
            ['overview', 'Overview'],
            ['tasks', `Tasks (${tasks.length})`],
            ['milestones', `Milestones (${milestones.length})`],
            ['documents', `Documents (${documents.length})`],
            ['activity', 'Activity'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === k
                ? 'border-[#1A73E8] dark:border-[#8AB4F8] text-[#1A73E8] dark:text-[#8AB4F8]'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className={`${CARD_CLS} lg:col-span-2 p-5 space-y-4`}>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Description</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{project.description || '—'}</p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Scope</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{project.scope || '—'}</p>
            </div>
          </div>
          <div className={`${CARD_CLS} p-5`}>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Assigned Team</h2>
            <div className="space-y-3">
              {members.length === 0 ? (
                <p className="text-xs text-slate-500">No members assigned yet.</p>
              ) : (
                members.map((m) => (
                  <div key={m.id} className="flex items-center gap-3">
                    <Avatar src={m.avatarUrl} name={m.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{m.name}</p>
                      <p className="text-xs text-slate-500 truncate">{m.title}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Project Tasks</h2>
            <button onClick={() => setTaskModal(true)} className={`${BTN_PRIMARY} py-1.5 px-3 text-xs`}>
              <Plus className="h-3.5 w-3.5" /> Add Task
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {tasks.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No tasks added yet.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{t.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.assignedUser?.name || 'Unassigned'} · {humanizeLabel(t.priority)} · Due {formatDate(t.dueDate)}
                    </p>
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) => void updateTaskStatus(t, e.target.value as TaskStatus)}
                    className={`${INPUT_CLS} sm:w-40 text-xs py-1.5`}
                  >
                    <option value="TO_DO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="IN_REVIEW">In Review</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'milestones' && (
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Visual Milestone Timeline</h2>
            <button onClick={() => setMilestoneModal(true)} className={`${BTN_PRIMARY} py-1.5 px-3 text-xs`}>
              <Plus className="h-3.5 w-3.5" /> Add Milestone
            </button>
          </div>
          <div className="p-6">
            {milestones.length === 0 ? (
              <p className="text-sm text-slate-500">No milestones scheduled yet.</p>
            ) : (
              <div className="relative pl-6 space-y-6 before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
                {milestones.map((m) => (
                  <div key={m.id} className="relative">
                    <span
                      className={`absolute -left-6 top-1 h-4 w-4 rounded-full border-2 ${
                        m.status === 'COMPLETED'
                          ? 'bg-emerald-500 border-emerald-500'
                          : m.status === 'DELAYED'
                          ? 'bg-rose-500 border-rose-500'
                          : 'bg-white dark:bg-[#292A2D] border-[#1A73E8] dark:border-[#8AB4F8]'
                      }`}
                    />
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{m.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">{m.description}</p>
                        <div className="mt-2 flex items-center gap-3 text-xs">
                          <StatusText status={m.status} />
                          <span className="font-mono text-slate-500">Due {formatDate(m.dueDate)}</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">{m.completionPercentage}%</span>
                        </div>
                      </div>
                      {m.status !== 'COMPLETED' && (
                        <button
                          onClick={() => void completeMilestone(m)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Project Documents</h2>
            <label className={`${BTN_PRIMARY} py-1.5 px-3 text-xs cursor-pointer`}>
              <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading…' : 'Upload File'}
              <input type="file" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.zip" onChange={handleUpload} className="hidden" />
            </label>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {documents.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No files uploaded yet. Supports PDF, DOCX, XLSX, PNG, JPG, ZIP (max 15 MB).</p>
            ) : (
              documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{d.originalName}</p>
                    <p className="text-xs text-slate-500 font-mono">{d.fileType} · {formatFileSize(d.sizeBytes)} · {formatDate(d.uploadedAt)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => void handleDownload(d)} className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                      <Download className="h-4 w-4" />
                    </button>
                    <button onClick={() => void handleDeleteDoc(d.id)} className="p-2 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className={`${CARD_CLS} divide-y divide-slate-100 dark:divide-slate-800`}>
          {activity.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No activity recorded yet.</p>
          ) : (
            activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-sm text-slate-800 dark:text-slate-200">{a.summary}</p>
                  <p className="text-xs text-slate-500">{a.actorName}</p>
                </div>
                <span className="font-mono text-xs text-slate-400 shrink-0">{formatDate(a.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Task Modal */}
      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Add Project Task" maxWidth="max-w-lg">
        <form onSubmit={handleAddTask} className="space-y-4">
          <div>
            <label className={LABEL_CLS}>Task Title *</label>
            <input required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Assignee</label>
              <select value={taskForm.assignedUserId} onChange={(e) => setTaskForm({ ...taskForm, assignedUserId: e.target.value })} className={INPUT_CLS}>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Priority</label>
              <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as Priority })} className={INPUT_CLS}>
                <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Start Date</label>
              <input type="date" value={taskForm.startDate} onChange={(e) => setTaskForm({ ...taskForm, startDate: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Due Date</label>
              <input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Description</label>
            <textarea rows={2} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTaskModal(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}>Add Task</button>
          </div>
        </form>
      </Modal>

      {/* Milestone Modal */}
      <Modal open={milestoneModal} onClose={() => setMilestoneModal(false)} title="Add Milestone" maxWidth="max-w-md">
        <form onSubmit={handleAddMilestone} className="space-y-4">
          <div>
            <label className={LABEL_CLS}>Milestone Name *</label>
            <input required value={msForm.name} onChange={(e) => setMsForm({ ...msForm, name: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Due Date</label>
              <input type="date" required value={msForm.dueDate} onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Completion %</label>
              <input type="number" min={0} max={100} value={msForm.completionPercentage} onChange={(e) => setMsForm({ ...msForm, completionPercentage: Number(e.target.value) })} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Description</label>
            <textarea rows={2} value={msForm.description} onChange={(e) => setMsForm({ ...msForm, description: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMilestoneModal(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}>Save Milestone</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
