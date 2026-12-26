import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, CheckCircle2, AlertTriangle, Calendar as CalendarIcon, List } from 'lucide-react';
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, format, isSameMonth } from 'date-fns';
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
  EmptyState,
  TableSkeleton,
} from '../components/ui/Primitives.tsx';
import type { FollowUp, FollowUpType, User, Client, Enquiry } from '../types/index.ts';

const TYPES: FollowUpType[] = ['PHONE_CALL', 'EMAIL', 'ONLINE_MEETING', 'IN_PERSON_MEETING', 'WHATSAPP', 'OTHER'];

export function FollowUpsPage() {
  const { user, notify } = useApp();
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'today' | 'upcoming' | 'overdue' | 'history' | 'calendar'>('today');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    type: 'PHONE_CALL' as FollowUpType,
    clientId: '',
    enquiryId: '',
    responsibleUserId: user?.id || '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    discussionNotes: '',
    communicationSummary: '',
    nextAction: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [flwRes, usrRes, cliRes, enqRes] = await Promise.all([
        api.get<{ followUps: FollowUp[] }>('/followups'),
        api.get<{ users: User[] }>('/users'),
        api.get<{ clients: Client[] }>('/clients'),
        api.get<{ enquiries: Enquiry[] }>('/enquiries'),
      ]);
      setFollowUps(flwRes.data.followUps);
      setUsers(usrRes.data.users);
      setClients(cliRes.data.clients);
      setEnquiries(enqRes.data.enquiries);
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to load follow-ups.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const grouped = useMemo(() => {
    const overdue = followUps.filter((f) => !f.completed && f.scheduledDate.slice(0, 10) < todayStr);
    const today = followUps.filter((f) => !f.completed && f.scheduledDate.slice(0, 10) === todayStr);
    const upcoming = followUps.filter((f) => !f.completed && f.scheduledDate.slice(0, 10) > todayStr);
    const history = followUps.filter((f) => f.completed);
    return { overdue, today, upcoming, history };
  }, [followUps, todayStr]);

  const activeList = tab === 'calendar' ? followUps : grouped[tab];

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/followups', {
        ...form,
        clientId: form.clientId || undefined,
        enquiryId: form.enquiryId || undefined,
        responsibleUserId: form.responsibleUserId || user?.id || users[0]?.id,
      });
      notify('Follow-up scheduled.');
      setModalOpen(false);
      setForm({
        title: '',
        type: 'PHONE_CALL',
        clientId: '',
        enquiryId: '',
        responsibleUserId: user?.id || '',
        scheduledDate: todayStr,
        discussionNotes: '',
        communicationSummary: '',
        nextAction: '',
      });
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to schedule follow-up.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const markComplete = async (f: FollowUp) => {
    try {
      await api.put(`/followups/${f.id}`, { completed: true });
      notify(`Marked "${f.title}" completed.`);
      void loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to update follow-up.'), 'error');
    }
  };

  // Calendar grid for current month
  const now = new Date();
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(now)),
    end: endOfWeek(endOfMonth(now)),
  });

  return (
    <div>
      <PageHeader
        accentLabel="Follow-ups"
        title="Follow-ups"
        description="Schedule communications, capture notes, and stay ahead of overdue prospect touches."
        actions={
          <button
            onClick={() => {
              setForm((prev) => ({ ...prev, responsibleUserId: user?.id || users[0]?.id || '' }));
              setModalOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="h-4 w-4" /> Schedule Follow-up
          </button>
        }
      />

      {/* Prominent Overdue Alert */}
      {grouped.overdue.length > 0 && (
        <div className="mb-5 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
            <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
              {grouped.overdue.length} overdue follow-up{grouped.overdue.length > 1 ? 's require' : ' requires'} immediate attention.
            </p>
          </div>
          <button
            onClick={() => setTab('overdue')}
            className="text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap cursor-pointer"
          >
            Review Now
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] mb-5 overflow-x-auto w-fit max-w-full">
        {(
          [
            ['today', `Today (${grouped.today.length})`, List],
            ['upcoming', `Upcoming (${grouped.upcoming.length})`, List],
            ['overdue', `Overdue (${grouped.overdue.length})`, AlertTriangle],
            ['history', `History (${grouped.history.length})`, CheckCircle2],
            ['calendar', 'Calendar', CalendarIcon],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === key
                ? key === 'overdue'
                  ? 'bg-[#D93025] text-white'
                  : 'bg-[#1A73E8] text-white'
                : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={CARD_CLS}><TableSkeleton rows={5} /></div>
      ) : tab === 'calendar' ? (
        <div className={`${CARD_CLS} p-5`}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            {format(now, 'MMMM yyyy')}
          </h2>
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-slate-500 mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((day) => {
              const iso = format(day, 'yyyy-MM-dd');
              const dayItems = followUps.filter((f) => f.scheduledDate.slice(0, 10) === iso);
              const isToday = iso === todayStr;
              return (
                <div
                  key={iso}
                  className={`min-h-[84px] rounded-lg border p-2 text-left ${
                    isToday
                      ? 'border-[#1A73E8] dark:border-[#8AB4F8] bg-[#E8F0FE]/60 dark:bg-[#8AB4F8]/10'
                      : 'border-[#E8EAED] dark:border-[#3C4043]'
                  } ${!isSameMonth(day, now) ? 'opacity-40' : ''}`}
                >
                  <span className="font-mono text-xs text-[#5F6368] dark:text-[#BDC1C6]">{format(day, 'd')}</span>
                  <div className="mt-1 space-y-1">
                    {dayItems.map((item) => (
                      <div
                        key={item.id}
                        className={`text-[10px] leading-tight truncate rounded px-1.5 py-0.5 ${
                          item.completed
                            ? 'bg-[#E6F4EA] dark:bg-[#34A853]/20 text-[#137333] dark:text-[#81C995]'
                            : iso < todayStr
                            ? 'bg-[#FCE8E6] dark:bg-[#EA4335]/20 text-[#C5221F] dark:text-[#F28B82]'
                            : 'bg-[#FEF7E0] dark:bg-[#FBBC04]/20 text-[#B06000] dark:text-[#FDD663]'
                        }`}
                      >
                        {item.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeList.length === 0 ? (
        <div className={CARD_CLS}>
          <EmptyState
            title={`No ${tab} follow-ups`}
            description="Schedule a call, meeting, or email reminder to keep client conversations moving."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeList.map((f) => {
            const isOverdue = !f.completed && f.scheduledDate.slice(0, 10) < todayStr;
            return (
              <div key={f.id} className={`${CARD_CLS} p-5 flex flex-col justify-between`}>
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{f.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {f.relatedName} · {humanizeLabel(f.type)} · {f.responsibleUser?.name || 'Unassigned'}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs whitespace-nowrap ${
                        isOverdue
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : f.completed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formatDate(f.scheduledDate)}
                    </span>
                  </div>
                  {(f.discussionNotes || f.communicationSummary) && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
                      {f.discussionNotes || f.communicationSummary}
                    </p>
                  )}
                  {f.nextAction && (
                    <p className="text-xs text-slate-500 mt-2">
                      Next action: <span className="text-slate-800 dark:text-slate-200">{f.nextAction}</span>
                    </p>
                  )}
                </div>
                {!f.completed && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      onClick={() => void markComplete(f)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Completed
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Follow-up" maxWidth="max-w-xl">
        <form onSubmit={handleSchedule} className="space-y-4">
          <div>
            <label className={LABEL_CLS}>Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as FollowUpType })} className={INPUT_CLS}>
                {TYPES.map((t) => <option key={t} value={t}>{humanizeLabel(t)}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Follow-up Date *</label>
              <input type="date" required value={form.scheduledDate} onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })} className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Link Client (optional)</label>
              <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} className={INPUT_CLS}>
                <option value="">None</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Link Enquiry (optional)</label>
              <select value={form.enquiryId} onChange={(e) => setForm({ ...form, enquiryId: e.target.value })} className={INPUT_CLS}>
                <option value="">None</option>
                {enquiries.map((e) => <option key={e.id} value={e.id}>{e.clientName} — {e.title}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Responsible User</label>
            <select value={form.responsibleUserId} onChange={(e) => setForm({ ...form, responsibleUserId: e.target.value })} className={INPUT_CLS}>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Discussion Notes</label>
            <textarea rows={2} value={form.discussionNotes} onChange={(e) => setForm({ ...form, discussionNotes: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Next Action</label>
            <input value={form.nextAction} onChange={(e) => setForm({ ...form, nextAction: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Saving…' : 'Schedule'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
