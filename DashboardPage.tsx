import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  ArrowRight,
  AlertTriangle,
  UserPlus,
  Inbox,
  CalendarClock,
  FolderPlus,
  Building2,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import {
  formatMoney,
  formatDate,
  convertUsdValue,
  humanizeLabel,
} from '../lib/format.ts';
import { CARD_CLS, PageHeader, StatusText } from '../components/ui/Primitives.tsx';
import { AnimatedCounter } from '../components/ui/AnimatedCounter.tsx';
import type { DashboardStats, DashboardCharts, Client, FollowUp } from '../types/index.ts';

const DATE_RANGES = [
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 3 Months' },
  { key: '1y', label: 'This Year' },
];

const GOOGLE_PIE_PALETTE: Record<string, string> = {
  PLANNING: '#FBBC04',
  IN_PROGRESS: '#4285F4',
  UNDER_REVIEW: '#EA4335',
  COMPLETED: '#34A853',
  ON_HOLD: '#9AA0A6',
};

const QUICK_ACTIONS = [
  { label: 'Add Client', to: '/clients', icon: UserPlus, bg: 'bg-[#E8F0FE] dark:bg-[#8AB4F8]/16', accent: 'text-[#1A73E8] dark:text-[#8AB4F8]' },
  { label: 'New Enquiry', to: '/enquiries', icon: Inbox, bg: 'bg-[#FCE8E6] dark:bg-[#F28B82]/16', accent: 'text-[#D93025] dark:text-[#F28B82]' },
  { label: 'Schedule Follow-up', to: '/followups', icon: CalendarClock, bg: 'bg-[#FEF7E0] dark:bg-[#FDD663]/16', accent: 'text-[#E37400] dark:text-[#FDD663]' },
  { label: 'New Project', to: '/projects', icon: FolderPlus, bg: 'bg-[#E6F4EA] dark:bg-[#81C995]/16', accent: 'text-[#1E8E3E] dark:text-[#81C995]' },
];

export function DashboardPage() {
  const { currency, usdToInrRate, theme, notify } = useApp();
  const [range, setRange] = useState('1y');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [charts, setCharts] = useState<DashboardCharts | null>(null);
  const [recentClients, setRecentClients] = useState<Client[]>([]);
  const [upcomingFollowUps, setUpcomingFollowUps] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(
    async (selectedRange: string) => {
      setLoading(true);
      try {
        const [statsRes, chartsRes, clientsRes, followUpsRes] = await Promise.all([
          api.get<DashboardStats>(`/dashboard/stats?range=${selectedRange}`),
          api.get<DashboardCharts>(`/dashboard/charts?range=${selectedRange}`),
          api.get<{ clients: Client[] }>('/clients?sort=newest'),
          api.get<{ followUps: FollowUp[] }>('/followups'),
        ]);
        setStats(statsRes.data);
        setCharts(chartsRes.data);
        setRecentClients(clientsRes.data.clients.slice(0, 5));
        const pending = followUpsRes.data.followUps
          .filter((f) => !f.completed)
          .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
          .slice(0, 5);
        setUpcomingFollowUps(pending);
      } catch (err) {
        notify(extractErrorMessage(err, 'Failed to load dashboard data.'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadData(range);
  }, [range, loadData]);

  const axisColor = theme === 'dark' ? '#9AA0A6' : '#5F6368';
  const gridColor = theme === 'dark' ? 'rgba(154,160,166,0.16)' : 'rgba(60,64,67,0.10)';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#292A2D' : '#FFFFFF',
    borderColor: theme === 'dark' ? '#5F6368' : '#DADCE0',
    borderRadius: 8,
    fontSize: 12,
    color: theme === 'dark' ? '#E8EAED' : '#202124',
    boxShadow: '0 4px 16px rgba(60,64,67,0.16)',
  };

  const revenueSeries =
    charts?.series.map((item) => ({
      ...item,
      revenue: convertUsdValue(item.revenueUsd, currency, usdToInrRate),
    })) || [];

  const statusDistribution = (charts?.projectStatusDistribution || []).map((entry) => ({
    ...entry,
    color: GOOGLE_PIE_PALETTE[entry.key] || entry.color,
  }));

  const kpiCards = stats
    ? [
        { label: 'Total Clients', num: stats.totalClients, meta: 'Active & inactive', to: '/clients', bar: 'bg-[#4285F4]' },
        { label: 'Total Enquiries', num: stats.totalEnquiries, meta: `${stats.conversionRate}% converted`, to: '/enquiries', bar: 'bg-[#EA4335]' },
        { label: 'New Enquiries', num: stats.newEnquiries, meta: 'Awaiting review', to: '/enquiries', highlight: stats.newEnquiries > 0, bar: 'bg-[#FBBC04]' },
        { label: 'Active Projects', num: stats.activeProjects, meta: formatMoney(stats.totalPipelineUsd, currency, usdToInrRate, true), to: '/projects', bar: 'bg-[#34A853]' },
        { label: 'Completed Projects', num: stats.completedProjects, meta: formatMoney(stats.completedRevenueUsd, currency, usdToInrRate, true), to: '/projects', bar: 'bg-[#1E8E3E]' },
        { label: 'Overdue Projects', num: stats.overdueProjects, meta: 'Past deadline', to: '/projects', danger: stats.overdueProjects > 0, bar: 'bg-[#D93025]' },
        { label: 'Upcoming Deadlines', num: stats.upcomingDeadlines, meta: 'Next 21 days', to: '/projects', bar: 'bg-[#F9AB00]' },
        { label: 'Pending Follow-ups', num: stats.pendingFollowUps, meta: `${stats.overdueFollowUps} overdue`, to: '/followups', danger: stats.overdueFollowUps > 0, bar: 'bg-[#1A73E8]' },
      ]
    : [];

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        accentLabel="Overview"
        title="Executive Dashboard"
        description={`Live lifecycle overview calculated from workspace records · Amounts in ${currency} (${currency === 'INR' ? `1 USD = ₹${usdToInrRate}` : 'base USD'})`}
        actions={
          <div className="flex items-center p-1 rounded-lg border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] overflow-x-auto max-w-full">
            {DATE_RANGES.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setRange(opt.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  range === opt.key
                    ? 'bg-[#1A73E8] text-white'
                    : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {QUICK_ACTIONS.map(({ label, to, icon: Icon, bg, accent }) => (
          <Link
            key={label}
            to={to}
            className={`${CARD_CLS} px-4 py-3 flex items-center gap-3 hover:border-[#1A73E8]/50 dark:hover:border-[#8AB4F8]/50 hover:shadow-md transition-all group`}
          >
            <span className={`h-9 w-9 rounded-full ${bg} flex items-center justify-center shrink-0`}>
              <Icon className={`h-4 w-4 ${accent}`} />
            </span>
            <span className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] group-hover:text-[#1A73E8] dark:group-hover:text-[#8AB4F8] transition-colors truncate">
              {label}
            </span>
          </Link>
        ))}
      </div>

      {/* 8 Google KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {loading && !stats
          ? Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className={`${CARD_CLS} p-5 h-[112px]`}>
                <div className="h-3 w-24 rounded cf-skeleton mb-4" />
                <div className="h-7 w-16 rounded cf-skeleton" />
              </div>
            ))
          : kpiCards.map((card, idx) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03, duration: 0.25 }}
              >
                <Link
                  to={card.to}
                  className={`${CARD_CLS} relative overflow-hidden block p-5 hover:border-[#1A73E8]/45 dark:hover:border-[#8AB4F8]/45 hover:shadow-md transition-all h-full`}
                >
                  <span className={`absolute top-0 left-0 right-0 h-[3px] ${card.bar}`} />
                  <p className="text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                    {card.label}
                  </p>
                  <p
                    className={`mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums ${
                      card.danger
                        ? 'text-[#D93025] dark:text-[#F28B82]'
                        : card.highlight
                        ? 'text-[#E37400] dark:text-[#FDD663]'
                        : 'text-[#202124] dark:text-[#E8EAED]'
                    }`}
                  >
                    <AnimatedCounter value={card.num} />
                  </p>
                  <p className="mt-1.5 text-xs text-[#5F6368] dark:text-[#9AA0A6] font-mono tabular-nums">
                    {card.meta}
                  </p>
                </Link>
              </motion.div>
            ))}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
        <section className={`${CARD_CLS} lg:col-span-8 p-5`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
                Revenue Overview
              </h2>
              <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                Project budgets booked over time ({currency})
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-[#1A73E8] dark:text-[#8AB4F8] tabular-nums">
              {stats ? formatMoney(stats.totalPipelineUsd, currency, usdToInrRate) : '—'}
            </span>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries}>
                <defs>
                  <linearGradient id="googleRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1A73E8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1A73E8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    currency === 'INR'
                      ? `₹${Math.round(v / 100000)}L`
                      : `$${Math.round(v / 1000)}k`
                  }
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown) => [
                    new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
                      style: 'currency',
                      currency,
                      maximumFractionDigits: 0,
                    }).format(Number(value) || 0),
                    'Revenue',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1A73E8"
                  strokeWidth={2.5}
                  fill="url(#googleRevGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={`${CARD_CLS} lg:col-span-4 p-5 flex flex-col`}>
          <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
            Project Status Distribution
          </h2>
          <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-2">
            All projects across lifecycle stages
          </p>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusDistribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {statusDistribution.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {statusDistribution.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[#5F6368] dark:text-[#BDC1C6] truncate">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.name}
                </span>
                <span className="font-mono font-medium text-[#202124] dark:text-[#E8EAED] tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <section className={`${CARD_CLS} p-5`}>
          <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
            Monthly Enquiry Analytics
          </h2>
          <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-4">
            Enquiries received vs. converted to clients
          </p>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="enquiries" name="Enquiries" fill="#4285F4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="converted" name="Converted" fill="#34A853" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={`${CARD_CLS} p-5`}>
          <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
            Client Growth
          </h2>
          <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-4">
            Cumulative client roster expansion
          </p>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts?.series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="totalClients"
                  name="Total Clients"
                  stroke="#34A853"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#34A853', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Operational Widgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <section className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
              Recent Clients
            </h2>
            <Link
              to="/clients"
              className="text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] inline-flex items-center gap-1 hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
            {recentClients.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                No clients recorded yet.
              </p>
            ) : (
              recentClients.map((client) => (
                <Link
                  key={client.id}
                  to={`/clients/${client.id}`}
                  className="flex items-center justify-between gap-4 py-3 hover:opacity-80 transition-opacity"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-8 w-8 rounded-full bg-[#E8F0FE] dark:bg-[#8AB4F8]/16 flex items-center justify-center shrink-0">
                      <Building2 className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] truncate">
                        {client.companyName}
                      </p>
                      <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] truncate">
                        {client.contactPerson} · {client.industry}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusText status={client.status} />
                    <p className="text-[11px] font-mono text-[#5F6368] dark:text-[#9AA0A6] tabular-nums mt-0.5">
                      {formatMoney(client.totalBudgetUsd ?? 0, currency, usdToInrRate, true)}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
              Upcoming Follow-ups
            </h2>
            <Link
              to="/followups"
              className="text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] inline-flex items-center gap-1 hover:underline"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
            {upcomingFollowUps.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                All follow-ups are completed.
              </p>
            ) : (
              upcomingFollowUps.map((f) => {
                const overdue = f.scheduledDate.slice(0, 10) < todayIso;
                return (
                  <Link
                    key={f.id}
                    to="/followups"
                    className="flex items-center justify-between gap-4 py-3 hover:opacity-80 transition-opacity"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] truncate flex items-center gap-1.5">
                        {overdue && <AlertTriangle className="h-3.5 w-3.5 text-[#D93025] shrink-0" />}
                        <span className="truncate">{f.title}</span>
                      </p>
                      <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] truncate mt-0.5">
                        {f.relatedName || 'General'} · {humanizeLabel(f.type)}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs whitespace-nowrap shrink-0 tabular-nums ${
                        overdue
                          ? 'text-[#D93025] dark:text-[#F28B82] font-semibold'
                          : 'text-[#E37400] dark:text-[#FDD663]'
                      }`}
                    >
                      {formatDate(f.scheduledDate)}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
              Project Progress Overview
            </h2>
            <Link
              to="/projects"
              className="text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] inline-flex items-center gap-1 hover:underline"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-4">
            {(charts?.projectProgress || []).map((p) => (
              <Link key={p.id} to={`/projects/${p.id}`} className="block group">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] group-hover:text-[#1A73E8] dark:group-hover:text-[#8AB4F8] transition-colors truncate">
                    {p.title}
                  </span>
                  <span className="font-mono text-xs text-[#5F6368] dark:text-[#BDC1C6] tabular-nums shrink-0">
                    {p.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E8EAED] dark:bg-[#3C4043] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${p.progress}%` }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    className={`h-full rounded-full ${p.progress >= 100 ? 'bg-[#34A853]' : 'bg-[#1A73E8]'}`}
                  />
                </div>
                <p className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6] mt-1">
                  {p.clientName} · {formatMoney(p.estimatedBudgetUsd, currency, usdToInrRate, true)}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
              Upcoming Deadlines
            </h2>
            <Link
              to="/projects"
              className="text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] inline-flex items-center gap-1 hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
            {(charts?.upcomingDeadlines || []).map((item) => (
              <Link
                key={item.id}
                to={`/projects/${item.id}`}
                className="flex items-center justify-between gap-4 py-3 hover:opacity-80 transition-opacity"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] truncate flex items-center gap-2">
                    {item.overdue && <AlertTriangle className="h-3.5 w-3.5 text-[#D93025] shrink-0" />}
                    <span className="truncate">{item.title}</span>
                  </p>
                  <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] mt-0.5 truncate">
                    {item.clientName} · {humanizeLabel(item.priority)} priority
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`font-mono text-xs font-medium tabular-nums ${
                      item.overdue ? 'text-[#D93025] dark:text-[#F28B82]' : 'text-[#202124] dark:text-[#E8EAED]'
                    }`}
                  >
                    {formatDate(item.deadline)}
                  </p>
                  <p className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                    {item.progress}% done
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">
              Recent Enquiries
            </h2>
            <Link
              to="/enquiries"
              className="text-xs font-medium text-[#D93025] dark:text-[#F28B82] inline-flex items-center gap-1 hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
            {(charts?.recentEnquiries || []).map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] truncate">
                    {e.title}
                  </p>
                  <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] truncate mt-0.5">
                    {e.clientName} · {humanizeLabel(e.source)} · {formatMoney(e.budgetEstimateUsd, currency, usdToInrRate, true)}
                  </p>
                </div>
                <StatusText status={e.status} />
              </div>
            ))}
          </div>
        </section>

        <section className={`${CARD_CLS} p-5`}>
          <h2 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED] mb-4">
            Recent Activities
          </h2>
          <div className="divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
            {(charts?.recentActivities || []).map((act) => (
              <div key={act.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-[#202124] dark:text-[#E8EAED] leading-snug">
                    {act.summary}
                  </p>
                  <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] mt-0.5">
                    {act.actorName} · {humanizeLabel(act.entityType)}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#5F6368] dark:text-[#9AA0A6] whitespace-nowrap shrink-0">
                  {formatDate(act.createdAt, 'MMM d')}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
