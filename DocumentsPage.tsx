import React, { useState, useEffect, useCallback } from 'react';
import { Upload, Download, Trash2, Search, FileText } from 'lucide-react';
import { api, extractErrorMessage, getAuthToken } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatDate, formatFileSize } from '../lib/format.ts';
import {
  PageHeader,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  BTN_PRIMARY,
  ConfirmDialog,
  EmptyState,
  TableSkeleton,
} from '../components/ui/Primitives.tsx';
import type { DocumentItem, Project, Client } from '../types/index.ts';

export function DocumentsPage() {
  const { notify } = useApp();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');

  const [uploadProjectId, setUploadProjectId] = useState('');
  const [uploadClientId, setUploadClientId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, pRes, cRes] = await Promise.all([
        api.get<{ documents: DocumentItem[] }>('/documents', {
          params: { search, projectId: projectFilter, clientId: clientFilter },
        }),
        api.get<{ projects: Project[] }>('/projects'),
        api.get<{ clients: Client[] }>('/clients'),
      ]);
      setDocs(dRes.data.documents);
      setProjects(pRes.data.projects);
      setClients(cRes.data.clients);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to load documents.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [clientFilter, notify, projectFilter, search]);

  useEffect(() => {
    const t = setTimeout(() => void loadAll(), 180);
    return () => clearTimeout(t);
  }, [loadAll]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (uploadProjectId) fd.append('projectId', uploadProjectId);
      if (uploadClientId) fd.append('clientId', uploadClientId);
      await api.post('/documents/upload', fd);
      notify(`Uploaded "${file.name}".`);
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Upload failed.'), 'error');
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

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/documents/${deleteTarget.id}`);
      notify('Document deleted.');
      setDeleteTarget(null);
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to delete document.'), 'error');
    }
  };

  return (
    <div>
      <PageHeader
        accentLabel="Documents"
        title="Documents"
        description="Upload, organize, download, and manage validated project & client files."
      />

      {/* Upload Panel */}
      <div className={`${CARD_CLS} p-5 mb-5`}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label className={LABEL_CLS}>Assign to Project (optional)</label>
            <select value={uploadProjectId} onChange={(e) => setUploadProjectId(e.target.value)} className={INPUT_CLS}>
              <option value="">None</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div className="md:col-span-4">
            <label className={LABEL_CLS}>Assign to Client (optional)</label>
            <select value={uploadClientId} onChange={(e) => setUploadClientId(e.target.value)} className={INPUT_CLS}>
              <option value="">None</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
            </select>
          </div>
          <div className="md:col-span-4">
            <label className={`${BTN_PRIMARY} w-full cursor-pointer`}>
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Uploading…' : 'Upload File'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.zip"
                onChange={handleUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          </div>
        </div>
        <p className="mt-2.5 text-xs text-slate-500">
          Supported formats: PDF, DOCX, XLSX, PNG, JPG, ZIP · Maximum file size 15 MB.
        </p>
      </div>

      {/* Filters */}
      <div className={`${CARD_CLS} p-4 mb-5 flex flex-col md:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search filenames…" className={`${INPUT_CLS} pl-9`} />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className={`${INPUT_CLS} md:w-52`}>
          <option value="">All Projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className={`${INPUT_CLS} md:w-52`}>
          <option value="">All Clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
        </select>
      </div>

      <div className={`${CARD_CLS} overflow-hidden`}>
        {loading ? (
          <TableSkeleton rows={5} />
        ) : docs.length === 0 ? (
          <EmptyState
            title="No documents uploaded yet"
            description="Upload contracts, wireframes, specs, or deliverables to organize them by client and project."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">File Name</th>
                  <th className="px-5 py-3">Type · Size</th>
                  <th className="px-5 py-3">Project · Client</th>
                  <th className="px-5 py-3">Uploaded By</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#35363A]/60 transition-colors">
                    <td className="px-5 py-3 font-medium text-[#202124] dark:text-[#E8EAED] flex items-center gap-2 whitespace-nowrap">
                      <FileText className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8] shrink-0" />
                      {d.originalName}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {d.fileType} · {formatFileSize(d.sizeBytes)}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {d.projectTitle || '—'} · {d.clientName || '—'}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{d.uploadedByName}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">{formatDate(d.uploadedAt)}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => void handleDownload(d)}
                        aria-label="Download file"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(d)}
                        aria-label="Delete file"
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

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Document"
        message={`Permanently remove "${deleteTarget?.originalName}" from storage?`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
