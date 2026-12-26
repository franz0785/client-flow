import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Globe, Mail, Phone, MapPin, Download } from 'lucide-react';
import { api, extractErrorMessage, getAuthToken } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { formatMoney, formatDate, formatFileSize, humanizeLabel } from '../lib/format.ts';
import { CARD_CLS, StatusText, TableSkeleton } from '../components/ui/Primitives.tsx';
import type { Client, Enquiry, Project, FollowUp, DocumentItem, ActivityLog } from '../types/index.ts';

interface ClientDetailData {
  client: Client;
  enquiries: Enquiry[];
  projects: Project[];
  followUps: FollowUp[];
  documents: DocumentItem[];
  activity: ActivityLog[];
}

export function ClientDetailPage() {
  const { id } = useParams();
  const { currency, usdToInrRate, notify } = useApp();
  const [data, setData] = useState<ClientDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'projects' | 'enquiries' | 'followups' | 'documents' | 'activity'>('overview');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await api.get<ClientDetailData>(`/clients/${id}`);
        if (active) setData(res.data);
      } catch (err) {
        notify(extractErrorMessage(err, 'Client not found.'), 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, notify]);

  const handleDownload = async (doc: DocumentItem) => {
    const token = getAuthToken();
    const res = await fetch(`/api/documents/${doc.id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      notify('Unable to download file.', 'error');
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

  if (loading) {
    return (
      <div className={CARD_CLS}>
        <TableSkeleton rows={6} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className={`${CARD_CLS} p-10 text-center`}>
        <p className="text-slate-500">Client record not found.</p>
        <Link to="/clients" className="mt-4 inline-block text-sm text-[#1A73E8] dark:text-[#8AB4F8] hover:underline">
          Back to Clients
        </Link>
      </div>
    );
  }

  const { client, projects, enquiries, followUps, documents, activity } = data;
  const totalBudgetUsd = projects.reduce((s, p) => s + p.estimatedBudgetUsd, 0);

  return (
    <div>
      <Link
        to="/clients"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-4"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Clients
      </Link>

      <div className={`${CARD_CLS} p-6 mb-6`}>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
                {client.companyName}
              </h1>
              <StatusText status={client.status} />
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {client.industry} · Joined {formatDate(client.createdAt)}
            </p>
          </div>
          <div className="text-left md:text-right">
            <p className="text-xs text-slate-500">Total Engagement Value</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(totalBudgetUsd, currency, usdToInrRate)}
            </p>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <Mail className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="truncate">{client.email}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <Phone className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{client.phone || '—'}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="truncate">{client.location || '—'}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <Globe className="h-4 w-4 text-slate-400 shrink-0" />
            {client.website ? (
              <a
                href={client.website.startsWith('http') ? client.website : `https://${client.website}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#1A73E8] dark:text-[#8AB4F8] hover:underline truncate"
              >
                {client.website}
              </a>
            ) : (
              <span>—</span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 mb-5 overflow-x-auto">
        {(
          [
            ['overview', 'Overview'],
            ['projects', `Projects (${projects.length})`],
            ['enquiries', `Enquiries (${enquiries.length})`],
            ['followups', `Follow-ups (${followUps.length})`],
            ['documents', `Documents (${documents.length})`],
            ['activity', 'Activity Timeline'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === key
                ? 'border-[#1A73E8] dark:border-[#8AB4F8] text-[#1A73E8] dark:text-[#8AB4F8]'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className={`${CARD_CLS} p-5`}>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Account Summary
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {client.description || 'No account summary provided yet.'}
            </p>
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <p className="text-slate-500">
                Primary Contact: <span className="text-slate-900 dark:text-white font-medium">{client.contactPerson}</span>
              </p>
              <p className="text-slate-500">
                Address: <span className="text-slate-900 dark:text-white">{client.address || '—'}</span>
              </p>
              <p className="text-slate-500">
                Services: <span className="text-slate-900 dark:text-white">{client.requiredServices.join(' · ') || '—'}</span>
              </p>
            </div>
          </div>
          <div className={`${CARD_CLS} p-5`}>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Active Projects
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {projects.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No projects linked yet.</p>
              ) : (
                projects.map((p) => (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="flex items-center justify-between py-3 hover:opacity-80"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{p.title}</p>
                      <p className="text-xs text-slate-500">{humanizeLabel(p.serviceCategory)} · Due {formatDate(p.deadline)}</p>
                    </div>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">{p.progress}%</span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'projects' && (
        <div className={`${CARD_CLS} divide-y divide-slate-100 dark:divide-slate-800`}>
          {projects.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No projects associated with this client.</p>
          ) : (
            projects.map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-4 hover:bg-[#F8F9FA] dark:hover:bg-[#35363A]/60 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{p.title}</p>
                  <p className="text-xs text-slate-500">{humanizeLabel(p.serviceCategory)} · Due {formatDate(p.deadline)}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(p.estimatedBudgetUsd, currency, usdToInrRate)}
                  </span>
                  <StatusText status={p.status} />
                </div>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'enquiries' && (
        <div className={`${CARD_CLS} divide-y divide-slate-100 dark:divide-slate-800`}>
          {enquiries.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No enquiries recorded.</p>
          ) : (
            enquiries.map((e) => (
              <div key={e.id} className="flex items-center justify-between px-5 py-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{e.title}</p>
                  <p className="text-xs text-slate-500">{humanizeLabel(e.source)} · {formatDate(e.enquiryDate)}</p>
                </div>
                <StatusText status={e.status} />
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'followups' && (
        <div className={`${CARD_CLS} divide-y divide-slate-100 dark:divide-slate-800`}>
          {followUps.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No follow-ups recorded.</p>
          ) : (
            followUps.map((f) => (
              <div key={f.id} className="px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{f.title}</p>
                  <span className="font-mono text-xs text-slate-500">{formatDate(f.scheduledDate)}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{f.discussionNotes || f.communicationSummary}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className={`${CARD_CLS} divide-y divide-slate-100 dark:divide-slate-800`}>
          {documents.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No documents uploaded for this client yet.</p>
          ) : (
            documents.map((d) => (
              <div key={d.id} className="flex items-center justify-between px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{d.originalName}</p>
                  <p className="text-xs text-slate-500 font-mono">{d.fileType} · {formatFileSize(d.sizeBytes)} · {formatDate(d.uploadedAt)}</p>
                </div>
                <button
                  onClick={() => void handleDownload(d)}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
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
    </div>
  );
}
