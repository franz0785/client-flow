import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  getDb,
  saveDb,
  createId,
  toPublicUser,
  logActivity,
  pushNotification,
  UPLOADS_DIR,
} from './db.ts';
import {
  requireAuth,
  requireRoles,
  signAppToken,
  verifyGoogleIdToken,
  type AuthRequest,
} from './auth.ts';
import type { ProjectRecord, TaskRecord, EnquiryStatus, ServiceCategory } from './types.ts';

export const apiRouter = Router();

// --- Multer Upload Config (Strict type & size allowlist, UUID filenames) ---
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.xlsx', '.png', '.jpg', '.jpeg', '.zip']);
const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Unsupported file type. Allowed: PDF, DOCX, XLSX, PNG, JPG, ZIP.'));
      return;
    }
    cb(null, true);
  },
});

// --- Helpers ---
function recalculateProjectProgress(projectId: string) {
  const db = getDb();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return;
  const projectTasks = db.tasks.filter((t) => t.projectId === projectId);
  if (projectTasks.length === 0) return;
  const completedCount = projectTasks.filter((t) => t.status === 'COMPLETED').length;
  const inReviewCount = projectTasks.filter((t) => t.status === 'IN_REVIEW').length;
  const inProgressCount = projectTasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const score =
    (completedCount * 100 + inReviewCount * 80 + inProgressCount * 45) / projectTasks.length;
  project.progress = Math.min(100, Math.round(score));
  if (completedCount === projectTasks.length) {
    project.status = 'COMPLETED';
    project.progress = 100;
  }
  project.updatedAt = new Date().toISOString();
}

function getRangeCutoff(range: string | undefined): Date {
  const now = new Date();
  const cutoff = new Date(now);
  switch (range) {
    case '7d':
      cutoff.setDate(now.getDate() - 7);
      break;
    case '30d':
      cutoff.setDate(now.getDate() - 30);
      break;
    case '90d':
      cutoff.setDate(now.getDate() - 90);
      break;
    case '1y':
    default:
      cutoff.setFullYear(now.getFullYear() - 1);
      break;
  }
  return cutoff;
}

function isOverdueProject(p: ProjectRecord, todayIsoDate: string): boolean {
  return p.status !== 'COMPLETED' && p.status !== 'ON_HOLD' && p.deadline < todayIsoDate;
}

function isWithinNextDays(dateStr: string, days: number): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const limit = new Date(today);
  limit.setDate(today.getDate() + days);
  const d = new Date(dateStr);
  return d >= today && d <= limit;
}

function safeDownloadPath(storageKey: string): string | null {
  const base = path.resolve(UPLOADS_DIR);
  const resolved = path.resolve(base, path.basename(storageKey));
  if (!resolved.startsWith(base + path.sep)) {
    return null;
  }
  return resolved;
}

function zodError(res: Response, err: z.ZodError) {
  const message = err.issues.map((i) => `${i.path.join('.') || 'field'}: ${i.message}`).join(', ');
  res.status(400).json({ error: message });
}

// =========================================================================
// AUTH ROUTES
// =========================================================================
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

apiRouter.post('/auth/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !user.passwordHash || !user.active) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const publicUser = toPublicUser(user);
  const token = signAppToken(publicUser);
  res.json({ token, user: publicUser });
});

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  title: z.string().max(80).optional(),
});

apiRouter.post('/auth/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = {
    id: createId('usr'),
    name: parsed.data.name.trim(),
    email,
    passwordHash,
    role: 'TEAM_MEMBER' as const,
    title: parsed.data.title?.trim() || 'Team Member',
    avatarUrl: '/src/assets/images/avatar_dev_one_1798299768883.jpg',
    active: true,
    themePreference: 'dark' as const,
    currencyPreference: db.settings.defaultCurrency,
    notificationPrefs: {
      emailAlerts: true,
      deadlineAlerts: true,
      followUpReminders: true,
      taskAssignments: true,
      milestoneUpdates: true,
    },
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(user);
  logActivity(user, 'USER', user.id, 'Registered', `New team member ${user.name} joined ClientFlow`);
  saveDb();

  const publicUser = toPublicUser(user);
  const token = signAppToken(publicUser);
  res.status(201).json({ token, user: publicUser });
});

apiRouter.post('/auth/google', async (req: Request, res: Response) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    res.status(400).json({ error: 'Missing Google ID token.' });
    return;
  }

  try {
    const decoded = await verifyGoogleIdToken(idToken);
    const email = (decoded.email || '').toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Google account has no email address.' });
      return;
    }

    const db = getDb();
    let user = db.users.find((u) => u.uid === decoded.uid || u.email.toLowerCase() === email);
    const now = new Date().toISOString();
    if (!user) {
      const isOwner = email === 'jayasuriya0480@gmail.com';
      user = {
        id: createId('usr'),
        uid: decoded.uid,
        name: decoded.name || email.split('@')[0],
        email,
        role: isOwner ? 'ADMIN' : 'TEAM_MEMBER',
        title: isOwner ? 'Workspace Owner' : 'Team Member',
        avatarUrl: decoded.picture || '/src/assets/images/avatar_admin_demo_1798299768592.jpg',
        active: true,
        themePreference: 'dark',
        currencyPreference: db.settings.defaultCurrency,
        notificationPrefs: {
          emailAlerts: true,
          deadlineAlerts: true,
          followUpReminders: true,
          taskAssignments: true,
          milestoneUpdates: true,
        },
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      logActivity(user, 'USER', user.id, 'Joined', `${user.name} signed in via Google`);
      saveDb();
    } else if (!user.uid) {
      user.uid = decoded.uid;
      if (decoded.picture && !user.avatarUrl) user.avatarUrl = decoded.picture;
      user.updatedAt = now;
      saveDb();
    }

    if (!user.active) {
      res.status(403).json({ error: 'Account is deactivated.' });
      return;
    }

    const publicUser = toPublicUser(user);
    const token = signAppToken(publicUser);
    res.json({ token, user: publicUser });
  } catch (err) {
    console.error('Google sign-in verification error:', err);
    res.status(401).json({ error: 'Unable to verify Google Sign-In session.' });
  }
});

apiRouter.post('/auth/forgot-password', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  // Always return a generic confirmation message to avoid email enumeration
  res.json({
    message:
      'If an account matches that email address, password reset instructions have been queued by your workspace administrator.',
  });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  res.json({
    user: req.user,
    settings: db.settings,
  });
});

const profileUpdateSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  title: z.string().max(80).optional(),
  themePreference: z.enum(['dark', 'light']).optional(),
  currencyPreference: z.enum(['USD', 'INR']).optional(),
  notificationPrefs: z
    .object({
      emailAlerts: z.boolean(),
      deadlineAlerts: z.boolean(),
      followUpReminders: z.boolean(),
      taskAssignments: z.boolean(),
      milestoneUpdates: z.boolean(),
    })
    .optional(),
});

apiRouter.put('/auth/profile', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (parsed.data.name !== undefined) user.name = parsed.data.name.trim();
  if (parsed.data.title !== undefined) user.title = parsed.data.title.trim();
  if (parsed.data.themePreference !== undefined) user.themePreference = parsed.data.themePreference;
  if (parsed.data.currencyPreference !== undefined)
    user.currencyPreference = parsed.data.currencyPreference;
  if (parsed.data.notificationPrefs !== undefined)
    user.notificationPrefs = parsed.data.notificationPrefs;
  user.updatedAt = new Date().toISOString();

  saveDb();
  res.json({ user: toPublicUser(user) });
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});

apiRouter.put('/auth/password', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = passwordChangeSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (!user.passwordHash) {
    res.status(400).json({ error: 'Password changes are not applicable to Google-only accounts.' });
    return;
  }

  const ok = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!ok) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  user.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ message: 'Password updated successfully.' });
});

// =========================================================================
// DASHBOARD ANALYTICS
// =========================================================================
apiRouter.get('/dashboard/stats', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const range = typeof req.query.range === 'string' ? req.query.range : '1y';
  const cutoff = getRangeCutoff(range);
  const cutoffIso = cutoff.toISOString();
  const todayStr = new Date().toISOString().slice(0, 10);

  const scopedClients = db.clients.filter((c) => c.status !== 'ARCHIVED');
  const scopedEnquiries = db.enquiries.filter((e) => e.createdAt >= cutoffIso);
  const scopedProjects = db.projects.filter((p) => p.createdAt >= cutoffIso);

  const totalClients = scopedClients.length;
  const totalEnquiries = scopedEnquiries.length;
  const newEnquiries = scopedEnquiries.filter((e) => e.status === 'NEW').length;
  const activeProjects = scopedProjects.filter(
    (p) => p.status === 'IN_PROGRESS' || p.status === 'UNDER_REVIEW' || p.status === 'PLANNING'
  ).length;
  const completedProjects = scopedProjects.filter((p) => p.status === 'COMPLETED').length;
  const overdueProjects = db.projects.filter((p) => isOverdueProject(p, todayStr)).length;
  const upcomingDeadlines = db.projects.filter(
    (p) => p.status !== 'COMPLETED' && isWithinNextDays(p.deadline, 21)
  ).length;
  const pendingFollowUps = db.followUps.filter((f) => !f.completed).length;
  const overdueFollowUps = db.followUps.filter(
    (f) => !f.completed && f.scheduledDate.slice(0, 10) < todayStr
  ).length;
  const totalPipelineUsd = scopedProjects.reduce((sum, p) => sum + p.estimatedBudgetUsd, 0);
  const completedRevenueUsd = scopedProjects
    .filter((p) => p.status === 'COMPLETED')
    .reduce((sum, p) => sum + p.estimatedBudgetUsd, 0);
  const conversionRate =
    totalEnquiries > 0
      ? Math.round((scopedEnquiries.filter((e) => e.status === 'CONVERTED').length / totalEnquiries) * 100)
      : 0;

  res.json({
    totalClients,
    totalEnquiries,
    newEnquiries,
    activeProjects,
    completedProjects,
    overdueProjects,
    upcomingDeadlines,
    pendingFollowUps,
    overdueFollowUps,
    totalPipelineUsd,
    completedRevenueUsd,
    conversionRate,
  });
});

apiRouter.get('/dashboard/charts', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const range = typeof req.query.range === 'string' ? req.query.range : '1y';
  const cutoff = getRangeCutoff(range);
  const cutoffIso = cutoff.toISOString();
  const todayStr = new Date().toISOString().slice(0, 10);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const bucketCount = range === '7d' ? 7 : range === '30d' ? 6 : range === '90d' ? 3 : 8;

  const monthlyMap = new Map<
    string,
    { label: string; revenueUsd: number; enquiries: number; converted: number; clients: number }
  >();

  const now = new Date();
  for (let i = bucketCount - 1; i >= 0; i--) {
    const d = new Date(now);
    let key: string;
    let label: string;
    if (range === '7d') {
      d.setDate(now.getDate() - i);
      key = d.toISOString().slice(0, 10);
      label = d.toLocaleDateString('en-US', { weekday: 'short' });
    } else if (range === '30d') {
      d.setDate(now.getDate() - i * 5);
      key = `w${i}`;
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } else {
      d.setMonth(now.getMonth() - i);
      key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      label = `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
    }
    monthlyMap.set(key, { label, revenueUsd: 0, enquiries: 0, converted: 0, clients: 0 });
  }

  const bucketKey = (isoDate: string): string | null => {
    const d = new Date(isoDate);
    if (range === '7d') {
      const k = d.toISOString().slice(0, 10);
      return monthlyMap.has(k) ? k : null;
    }
    if (range === '30d') {
      const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0 || diffDays > 30) return null;
      const idx = Math.min(bucketCount - 1, Math.floor(diffDays / 5));
      return `w${idx}`;
    }
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return monthlyMap.has(k) ? k : null;
  };

  for (const p of db.projects) {
    const k = bucketKey(p.createdAt);
    if (k) {
      const b = monthlyMap.get(k)!;
      b.revenueUsd += p.estimatedBudgetUsd;
    }
  }
  for (const e of db.enquiries) {
    const k = bucketKey(e.createdAt);
    if (k) {
      const b = monthlyMap.get(k)!;
      b.enquiries += 1;
      if (e.status === 'CONVERTED') b.converted += 1;
    }
  }
  for (const c of db.clients) {
    const k = bucketKey(c.createdAt);
    if (k) {
      monthlyMap.get(k)!.clients += 1;
    }
  }

  // Cumulative client growth
  let runningClients = db.clients.filter((c) => c.createdAt < cutoffIso).length;
  const series = Array.from(monthlyMap.values()).map((item) => {
    runningClients += item.clients;
    return {
      ...item,
      totalClients: runningClients,
    };
  });

  // Project status distribution (from live records)
  const statusCounts: Record<string, number> = {
    PLANNING: 0,
    IN_PROGRESS: 0,
    UNDER_REVIEW: 0,
    COMPLETED: 0,
    ON_HOLD: 0,
  };
  for (const p of db.projects) {
    statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
  }

  const projectStatusDistribution = [
    { name: 'Planning', key: 'PLANNING', value: statusCounts.PLANNING, color: '#64748B' },
    { name: 'In Progress', key: 'IN_PROGRESS', value: statusCounts.IN_PROGRESS, color: '#8B5CF6' },
    { name: 'Under Review', key: 'UNDER_REVIEW', value: statusCounts.UNDER_REVIEW, color: '#22D3EE' },
    { name: 'Completed', key: 'COMPLETED', value: statusCounts.COMPLETED, color: '#10B981' },
    { name: 'On Hold', key: 'ON_HOLD', value: statusCounts.ON_HOLD, color: '#F59E0B' },
  ];

  // Recent activities, deadlines, enquiries, project progress overview
  const recentActivities = db.activityLogs.slice(0, 8);
  const clientById = new Map(db.clients.map((c) => [c.id, c]));

  const upcomingDeadlines = db.projects
    .filter((p) => p.status !== 'COMPLETED')
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      title: p.title,
      clientName: clientById.get(p.clientId)?.companyName || 'Unknown',
      deadline: p.deadline,
      priority: p.priority,
      status: p.status,
      progress: p.progress,
      overdue: isOverdueProject(p, todayStr),
    }));

  const recentEnquiries = [...db.enquiries]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  const projectProgress = [...db.projects]
    .filter((p) => p.status !== 'COMPLETED' && p.status !== 'ON_HOLD')
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      title: p.title,
      clientName: clientById.get(p.clientId)?.companyName || 'Unknown',
      progress: p.progress,
      status: p.status,
      estimatedBudgetUsd: p.estimatedBudgetUsd,
      deadline: p.deadline,
    }));

  res.json({
    series,
    projectStatusDistribution,
    recentActivities,
    upcomingDeadlines,
    recentEnquiries,
    projectProgress,
  });
});

// =========================================================================
// CLIENTS
// =========================================================================
const clientSchema = z.object({
  companyName: z.string().min(2).max(160),
  contactPerson: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(40).default(''),
  website: z.string().max(240).default(''),
  industry: z.string().max(80).default('Technology'),
  location: z.string().max(120).default(''),
  address: z.string().max(240).default(''),
  requiredServices: z.array(z.string()).default([]),
  description: z.string().max(1000).default(''),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
});

apiRouter.get('/clients', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

  let list = [...db.clients];
  if (status !== 'ALL') {
    list = list.filter((c) => c.status === status);
  }
  if (search) {
    list = list.filter(
      (c) =>
        c.companyName.toLowerCase().includes(search) ||
        c.contactPerson.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        c.industry.toLowerCase().includes(search) ||
        c.location.toLowerCase().includes(search)
    );
  }

  switch (sort) {
    case 'name_asc':
      list.sort((a, b) => a.companyName.localeCompare(b.companyName));
      break;
    case 'name_desc':
      list.sort((a, b) => b.companyName.localeCompare(a.companyName));
      break;
    case 'oldest':
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      break;
    default:
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const enriched = list.map((c) => {
    const projects = db.projects.filter((p) => p.clientId === c.id);
    return {
      ...c,
      projectCount: projects.length,
      activeProjectCount: projects.filter((p) => p.status !== 'COMPLETED' && p.status !== 'ON_HOLD').length,
      totalBudgetUsd: projects.reduce((sum, p) => sum + p.estimatedBudgetUsd, 0),
    };
  });

  res.json({ clients: enriched });
});

apiRouter.get('/clients/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const client = db.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }

  const enquiries = db.enquiries.filter(
    (e) =>
      e.convertedClientId === client.id ||
      e.clientName.toLowerCase() === client.companyName.toLowerCase()
  );
  const projects = db.projects.filter((p) => p.clientId === client.id);
  const projectIds = new Set(projects.map((p) => p.id));
  const enquiryIds = new Set(enquiries.map((e) => e.id));
  const followUps = db.followUps.filter(
    (f) => f.clientId === client.id || (f.enquiryId && enquiryIds.has(f.enquiryId))
  );
  const documents = db.documents.filter(
    (d) => d.clientId === client.id || (d.projectId && projectIds.has(d.projectId))
  );
  const activity = db.activityLogs.filter(
    (a) =>
      a.entityId === client.id ||
      projectIds.has(a.entityId) ||
      enquiryIds.has(a.entityId) ||
      a.summary.toLowerCase().includes(client.companyName.toLowerCase())
  );

  res.json({ client, enquiries, projects, followUps, documents, activity });
});

apiRouter.post('/clients', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = clientSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const now = new Date().toISOString();
  const record = {
    id: createId('cli'),
    ...parsed.data,
    createdById: req.user!.id,
    createdAt: now,
    updatedAt: now,
  };
  db.clients.unshift(record);
  logActivity(req.user!, 'CLIENT', record.id, 'Created', `Added client "${record.companyName}"`);
  saveDb();
  res.status(201).json({ client: record });
});

apiRouter.put('/clients/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = clientSchema.partial().safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const client = db.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }

  Object.assign(client, parsed.data, { updatedAt: new Date().toISOString() });
  logActivity(req.user!, 'CLIENT', client.id, 'Updated', `Updated client "${client.companyName}"`);
  saveDb();
  res.json({ client });
});

apiRouter.delete('/clients/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const client = db.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }

  if (req.query.hard === 'true') {
    db.clients = db.clients.filter((c) => c.id !== req.params.id);
    logActivity(req.user!, 'CLIENT', client.id, 'Deleted', `Removed client "${client.companyName}"`);
  } else {
    client.status = 'ARCHIVED';
    client.updatedAt = new Date().toISOString();
    logActivity(req.user!, 'CLIENT', client.id, 'Archived', `Archived client "${client.companyName}"`);
  }
  saveDb();
  res.json({ success: true });
});

// =========================================================================
// ENQUIRIES
// =========================================================================
const enquirySchema = z.object({
  title: z.string().min(2).max(160),
  clientName: z.string().min(2).max(160),
  contactPerson: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(40).default(''),
  requestedService: z.enum([
    'WEBSITE_DEVELOPMENT',
    'UI_UX_DESIGN',
    'SOFTWARE_DEVELOPMENT',
    'AI_SOLUTIONS',
    'MOBILE_APPLICATION',
    'OTHER',
  ]),
  source: z.enum([
    'WEBSITE',
    'LINKEDIN',
    'REFERRAL',
    'EMAIL',
    'SOCIAL_MEDIA',
    'DIRECT_CONTACT',
    'OTHER',
  ]),
  budgetRange: z.string().max(80).default('$10k – $25k'),
  budgetEstimateUsd: z.coerce.number().min(0).max(50000000).default(15000),
  description: z.string().max(1500).default(''),
  enquiryDate: z.string().min(8).max(30),
  expectedStartDate: z.string().max(30).default(''),
  status: z
    .enum(['NEW', 'CONTACTED', 'FOLLOW_UP_REQUIRED', 'PROPOSAL_SENT', 'CONVERTED', 'REJECTED'])
    .default('NEW'),
});

apiRouter.get('/enquiries', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const source = typeof req.query.source === 'string' ? req.query.source : 'ALL';

  let list = [...db.enquiries];
  if (status !== 'ALL') list = list.filter((e) => e.status === status);
  if (source !== 'ALL') list = list.filter((e) => e.source === source);
  if (search) {
    list = list.filter(
      (e) =>
        e.title.toLowerCase().includes(search) ||
        e.clientName.toLowerCase().includes(search) ||
        e.contactPerson.toLowerCase().includes(search) ||
        e.email.toLowerCase().includes(search)
    );
  }
  list.sort((a, b) => b.enquiryDate.localeCompare(a.enquiryDate) || b.createdAt.localeCompare(a.createdAt));
  res.json({ enquiries: list });
});

apiRouter.post('/enquiries', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const now = new Date().toISOString();
  const record = {
    id: createId('enq'),
    ...parsed.data,
    createdById: req.user!.id,
    createdAt: now,
    updatedAt: now,
  };
  db.enquiries.unshift(record);
  logActivity(
    req.user!,
    'ENQUIRY',
    record.id,
    'Created',
    `New enquiry "${record.title}" from ${record.clientName}`
  );
  pushNotification(
    req.user!.id,
    'ENQUIRY',
    'New enquiry logged',
    `${record.clientName} submitted "${record.title}".`,
    '/enquiries'
  );
  saveDb();
  res.status(201).json({ enquiry: record });
});

apiRouter.put('/enquiries/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = enquirySchema.partial().safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const enquiry = db.enquiries.find((e) => e.id === req.params.id);
  if (!enquiry) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }

  Object.assign(enquiry, parsed.data, { updatedAt: new Date().toISOString() });
  logActivity(req.user!, 'ENQUIRY', enquiry.id, 'Updated', `Updated enquiry "${enquiry.title}" (${enquiry.status})`);
  saveDb();
  res.json({ enquiry });
});

apiRouter.delete('/enquiries/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const enquiry = db.enquiries.find((e) => e.id === req.params.id);
  if (!enquiry) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  db.enquiries = db.enquiries.filter((e) => e.id !== req.params.id);
  logActivity(req.user!, 'ENQUIRY', enquiry.id, 'Deleted', `Deleted enquiry "${enquiry.title}"`);
  saveDb();
  res.json({ success: true });
});

const convertSchema = z.object({
  createProject: z.boolean().default(true),
  projectTitle: z.string().max(160).optional(),
  projectDeadline: z.string().max(30).optional(),
  estimatedBudgetUsd: z.coerce.number().min(0).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
});

apiRouter.post('/enquiries/:id/convert', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = convertSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const enquiry = db.enquiries.find((e) => e.id === req.params.id);
  if (!enquiry) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  if (enquiry.status === 'CONVERTED' && enquiry.convertedClientId) {
    res.status(409).json({ error: 'This enquiry has already been converted.' });
    return;
  }

  const now = new Date().toISOString();
  let client = db.clients.find(
    (c) => c.companyName.toLowerCase() === enquiry.clientName.toLowerCase()
  );

  if (!client) {
    client = {
      id: createId('cli'),
      companyName: enquiry.clientName,
      contactPerson: enquiry.contactPerson,
      email: enquiry.email,
      phone: enquiry.phone,
      website: '',
      industry: 'Technology',
      location: '',
      address: '',
      requiredServices: [enquiry.requestedService.replaceAll('_', ' ')],
      description: enquiry.description,
      status: 'ACTIVE',
      createdById: req.user!.id,
      createdAt: now,
      updatedAt: now,
    };
    db.clients.unshift(client);
  }

  let project: ProjectRecord | undefined;
  if (parsed.data.createProject) {
    const fallbackDeadline = new Date();
    fallbackDeadline.setDate(fallbackDeadline.getDate() + 45);
    project = {
      id: createId('prj'),
      title: parsed.data.projectTitle?.trim() || enquiry.title,
      clientId: client.id,
      description: enquiry.description,
      scope: `Converted from enquiry ${enquiry.id}.`,
      serviceCategory: enquiry.requestedService,
      startDate: enquiry.expectedStartDate || now.slice(0, 10),
      deadline: parsed.data.projectDeadline || fallbackDeadline.toISOString().slice(0, 10),
      priority: parsed.data.priority,
      estimatedBudgetUsd: parsed.data.estimatedBudgetUsd ?? enquiry.budgetEstimateUsd,
      assignedMemberIds: [req.user!.id],
      status: 'PLANNING',
      progress: 0,
      createdById: req.user!.id,
      createdAt: now,
      updatedAt: now,
    };
    db.projects.unshift(project);
  }

  enquiry.status = 'CONVERTED';
  enquiry.convertedClientId = client.id;
  if (project) enquiry.convertedProjectId = project.id;
  enquiry.updatedAt = now;

  logActivity(
    req.user!,
    'ENQUIRY',
    enquiry.id,
    'Converted',
    `Converted enquiry "${enquiry.title}" into client "${client.companyName}"${project ? ` and project "${project.title}"` : ''}`
  );
  pushNotification(
    req.user!.id,
    'ENQUIRY',
    'Enquiry converted',
    `${client.companyName} is now an active client${project ? ` with kickoff project "${project.title}"` : ''}.`,
    project ? `/projects/${project.id}` : `/clients/${client.id}`
  );
  saveDb();
  res.json({ enquiry, client, project });
});

// =========================================================================
// FOLLOW-UPS
// =========================================================================
const followUpSchema = z.object({
  enquiryId: z.string().optional(),
  clientId: z.string().optional(),
  title: z.string().min(2).max(160),
  type: z.enum(['PHONE_CALL', 'EMAIL', 'ONLINE_MEETING', 'IN_PERSON_MEETING', 'WHATSAPP', 'OTHER']),
  discussionNotes: z.string().max(1500).default(''),
  communicationSummary: z.string().max(1000).default(''),
  nextAction: z.string().max(500).default(''),
  responsibleUserId: z.string().min(1),
  scheduledDate: z.string().min(8),
  completed: z.boolean().default(false),
});

apiRouter.get('/followups', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const userMap = new Map(db.users.map((u) => [u.id, toPublicUser(u)]));
  const clientMap = new Map(db.clients.map((c) => [c.id, c.companyName]));
  const enquiryMap = new Map(db.enquiries.map((e) => [e.id, e.clientName]));

  const followUps = [...db.followUps]
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((f) => ({
      ...f,
      responsibleUser: userMap.get(f.responsibleUserId) || null,
      relatedName: f.clientId
        ? clientMap.get(f.clientId) || 'Client'
        : f.enquiryId
        ? enquiryMap.get(f.enquiryId) || 'Enquiry'
        : 'General',
    }));

  res.json({ followUps });
});

apiRouter.post('/followups', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = followUpSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const now = new Date().toISOString();
  const record = {
    id: createId('flw'),
    ...parsed.data,
    completedAt: parsed.data.completed ? now : undefined,
    createdAt: now,
    updatedAt: now,
  };
  db.followUps.unshift(record);
  logActivity(req.user!, 'FOLLOW_UP', record.id, 'Scheduled', `Scheduled follow-up "${record.title}"`);
  pushNotification(
    record.responsibleUserId,
    'FOLLOW_UP',
    'Follow-up assigned',
    `${record.title} is scheduled for ${record.scheduledDate.slice(0, 10)}.`,
    '/followups'
  );
  saveDb();
  res.status(201).json({ followUp: record });
});

apiRouter.put('/followups/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = followUpSchema.partial().safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const followUp = db.followUps.find((f) => f.id === req.params.id);
  if (!followUp) {
    res.status(404).json({ error: 'Follow-up not found.' });
    return;
  }

  const wasCompleted = followUp.completed;
  Object.assign(followUp, parsed.data, { updatedAt: new Date().toISOString() });
  if (!wasCompleted && followUp.completed) {
    followUp.completedAt = new Date().toISOString();
    logActivity(req.user!, 'FOLLOW_UP', followUp.id, 'Completed', `Completed follow-up "${followUp.title}"`);
  } else {
    logActivity(req.user!, 'FOLLOW_UP', followUp.id, 'Updated', `Updated follow-up "${followUp.title}"`);
  }
  saveDb();
  res.json({ followUp });
});

apiRouter.delete('/followups/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const exists = db.followUps.some((f) => f.id === req.params.id);
  if (!exists) {
    res.status(404).json({ error: 'Follow-up not found.' });
    return;
  }
  db.followUps = db.followUps.filter((f) => f.id !== req.params.id);
  saveDb();
  res.json({ success: true });
});

// =========================================================================
// PROJECTS
// =========================================================================
const projectSchema = z.object({
  title: z.string().min(2).max(160),
  clientId: z.string().min(1),
  description: z.string().max(1500).default(''),
  scope: z.string().max(1500).default(''),
  serviceCategory: z.enum([
    'WEBSITE_DEVELOPMENT',
    'UI_UX_DESIGN',
    'SOFTWARE_DEVELOPMENT',
    'AI_SOLUTIONS',
    'MOBILE_APPLICATION',
    'OTHER',
  ]),
  startDate: z.string().min(8),
  deadline: z.string().min(8),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  estimatedBudgetUsd: z.coerce.number().min(0).max(50000000),
  assignedMemberIds: z.array(z.string()).default([]),
  status: z.enum(['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ON_HOLD']).default('PLANNING'),
  progress: z.coerce.number().min(0).max(100).default(0),
});

apiRouter.get('/projects', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
  const priority = typeof req.query.priority === 'string' ? req.query.priority : 'ALL';
  const todayStr = new Date().toISOString().slice(0, 10);

  const clientMap = new Map(db.clients.map((c) => [c.id, c]));
  const userMap = new Map(db.users.map((u) => [u.id, toPublicUser(u)]));

  let list = [...db.projects];
  if (status === 'OVERDUE') {
    list = list.filter((p) => isOverdueProject(p, todayStr));
  } else if (status !== 'ALL') {
    list = list.filter((p) => p.status === status);
  }
  if (category !== 'ALL') list = list.filter((p) => p.serviceCategory === category);
  if (priority !== 'ALL') list = list.filter((p) => p.priority === priority);
  if (search) {
    list = list.filter((p) => {
      const clientName = clientMap.get(p.clientId)?.companyName || '';
      return (
        p.title.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        clientName.toLowerCase().includes(search)
      );
    });
  }

  list.sort((a, b) => a.deadline.localeCompare(b.deadline));

  const enriched = list.map((p) => ({
    ...p,
    clientName: clientMap.get(p.clientId)?.companyName || 'Unknown',
    members: p.assignedMemberIds.map((id) => userMap.get(id)).filter(Boolean),
    taskCount: db.tasks.filter((t) => t.projectId === p.id).length,
    completedTaskCount: db.tasks.filter((t) => t.projectId === p.id && t.status === 'COMPLETED').length,
    overdue: isOverdueProject(p, todayStr),
  }));

  res.json({ projects: enriched });
});

apiRouter.get('/projects/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  const client = db.clients.find((c) => c.id === project.clientId) || null;
  const userMap = new Map(db.users.map((u) => [u.id, toPublicUser(u)]));
  const members = project.assignedMemberIds.map((id) => userMap.get(id)).filter(Boolean);
  const tasks = db.tasks
    .filter((t) => t.projectId === project.id)
    .map((t) => ({ ...t, assignedUser: userMap.get(t.assignedUserId) || null }));
  const milestones = db.milestones
    .filter((m) => m.projectId === project.id)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const documents = db.documents.filter((d) => d.projectId === project.id);
  const taskIds = new Set(tasks.map((t) => t.id));
  const milestoneIds = new Set(milestones.map((m) => m.id));
  const activity = db.activityLogs.filter(
    (a) =>
      a.entityId === project.id ||
      taskIds.has(a.entityId) ||
      milestoneIds.has(a.entityId) ||
      a.summary.toLowerCase().includes(project.title.toLowerCase())
  );

  res.json({ project, client, members, tasks, milestones, documents, activity });
});

apiRouter.post('/projects', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  if (!db.clients.some((c) => c.id === parsed.data.clientId)) {
    res.status(400).json({ error: 'Selected client does not exist.' });
    return;
  }
  const now = new Date().toISOString();
  const record: ProjectRecord = {
    id: createId('prj'),
    ...parsed.data,
    createdById: req.user!.id,
    createdAt: now,
    updatedAt: now,
  };
  db.projects.unshift(record);
  logActivity(req.user!, 'PROJECT', record.id, 'Created', `Created project "${record.title}"`);
  saveDb();
  res.status(201).json({ project: record });
});

apiRouter.put('/projects/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  Object.assign(project, parsed.data, { updatedAt: new Date().toISOString() });
  logActivity(req.user!, 'PROJECT', project.id, 'Updated', `Updated project "${project.title}" (${project.status})`);
  saveDb();
  res.json({ project });
});

apiRouter.delete('/projects/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  db.projects = db.projects.filter((p) => p.id !== req.params.id);
  db.tasks = db.tasks.filter((t) => t.projectId !== req.params.id);
  db.milestones = db.milestones.filter((m) => m.projectId !== req.params.id);
  logActivity(req.user!, 'PROJECT', project.id, 'Deleted', `Deleted project "${project.title}"`);
  saveDb();
  res.json({ success: true });
});

// =========================================================================
// TASKS & MILESTONES
// =========================================================================
const taskSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().min(2).max(160),
  description: z.string().max(1200).default(''),
  assignedUserId: z.string().min(1),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  startDate: z.string().min(8),
  dueDate: z.string().min(8),
  status: z.enum(['TO_DO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED']).default('TO_DO'),
});

apiRouter.get('/tasks', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const assignedUserId = typeof req.query.assignedUserId === 'string' ? req.query.assignedUserId : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const userMap = new Map(db.users.map((u) => [u.id, toPublicUser(u)]));
  const projectMap = new Map(db.projects.map((p) => [p.id, p.title]));

  let list = [...db.tasks];
  if (projectId) list = list.filter((t) => t.projectId === projectId);
  if (status !== 'ALL') list = list.filter((t) => t.status === status);
  if (assignedUserId) list = list.filter((t) => t.assignedUserId === assignedUserId);
  if (search) {
    list = list.filter(
      (t) =>
        t.title.toLowerCase().includes(search) ||
        t.description.toLowerCase().includes(search) ||
        (projectMap.get(t.projectId) || '').toLowerCase().includes(search)
    );
  }
  list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  res.json({
    tasks: list.map((t) => ({
      ...t,
      projectTitle: projectMap.get(t.projectId) || 'Unknown Project',
      assignedUser: userMap.get(t.assignedUserId) || null,
    })),
  });
});

apiRouter.post('/tasks', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  if (!db.projects.some((p) => p.id === parsed.data.projectId)) {
    res.status(400).json({ error: 'Selected project does not exist.' });
    return;
  }
  const now = new Date().toISOString();
  const record: TaskRecord = {
    id: createId('tsk'),
    ...parsed.data,
    completionDate: parsed.data.status === 'COMPLETED' ? now.slice(0, 10) : undefined,
    createdAt: now,
    updatedAt: now,
  };
  db.tasks.unshift(record);
  recalculateProjectProgress(record.projectId);
  logActivity(req.user!, 'TASK', record.id, 'Created', `Created task "${record.title}"`);
  pushNotification(
    record.assignedUserId,
    'TASK',
    'New task assigned',
    `You have been assigned "${record.title}".`,
    `/projects/${record.projectId}`
  );
  saveDb();
  res.status(201).json({ task: record });
});

apiRouter.put('/tasks/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = taskSchema.partial().safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const task = db.tasks.find((t) => t.id === req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  Object.assign(task, parsed.data, { updatedAt: new Date().toISOString() });
  if (parsed.data.status === 'COMPLETED' && !task.completionDate) {
    task.completionDate = new Date().toISOString().slice(0, 10);
  } else if (parsed.data.status && parsed.data.status !== 'COMPLETED') {
    task.completionDate = undefined;
  }
  recalculateProjectProgress(task.projectId);
  logActivity(req.user!, 'TASK', task.id, 'Updated', `Updated task "${task.title}" → ${task.status}`);
  saveDb();
  res.json({ task });
});

apiRouter.delete('/tasks/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const task = db.tasks.find((t) => t.id === req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const projectId = task.projectId;
  db.tasks = db.tasks.filter((t) => t.id !== req.params.id);
  recalculateProjectProgress(projectId);
  saveDb();
  res.json({ success: true });
});

const milestoneSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(2).max(160),
  description: z.string().max(1000).default(''),
  dueDate: z.string().min(8),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'DELAYED']).default('PENDING'),
  completionPercentage: z.coerce.number().min(0).max(100).default(0),
});

apiRouter.get('/milestones', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const projectMap = new Map(db.projects.map((p) => [p.id, p.title]));
  const list = (projectId ? db.milestones.filter((m) => m.projectId === projectId) : db.milestones)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((m) => ({ ...m, projectTitle: projectMap.get(m.projectId) || 'Project' }));
  res.json({ milestones: list });
});

apiRouter.post('/milestones', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = milestoneSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const now = new Date().toISOString();
  const record = {
    id: createId('mls'),
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };
  db.milestones.push(record);
  logActivity(req.user!, 'MILESTONE', record.id, 'Created', `Added milestone "${record.name}"`);
  saveDb();
  res.status(201).json({ milestone: record });
});

apiRouter.put('/milestones/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = milestoneSchema.partial().safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const milestone = db.milestones.find((m) => m.id === req.params.id);
  if (!milestone) {
    res.status(404).json({ error: 'Milestone not found.' });
    return;
  }

  const prevStatus = milestone.status;
  Object.assign(milestone, parsed.data, { updatedAt: new Date().toISOString() });
  if (milestone.status === 'COMPLETED') {
    milestone.completionPercentage = 100;
    if (prevStatus !== 'COMPLETED') {
      pushNotification(
        req.user!.id,
        'MILESTONE',
        'Milestone completed',
        `Milestone "${milestone.name}" reached 100%.`,
        `/projects/${milestone.projectId}`
      );
      logActivity(req.user!, 'MILESTONE', milestone.id, 'Completed', `Completed milestone "${milestone.name}"`);
    }
  }
  saveDb();
  res.json({ milestone });
});

apiRouter.delete('/milestones/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.milestones = db.milestones.filter((m) => m.id !== req.params.id);
  saveDb();
  res.json({ success: true });
});

// =========================================================================
// DOCUMENTS (Validated Multer uploads with strict path confinement)
// =========================================================================
apiRouter.get('/documents', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const projectMap = new Map(db.projects.map((p) => [p.id, p.title]));
  const clientMap = new Map(db.clients.map((c) => [c.id, c.companyName]));
  const userMap = new Map(db.users.map((u) => [u.id, u.name]));

  let list = [...db.documents];
  if (projectId) list = list.filter((d) => d.projectId === projectId);
  if (clientId) list = list.filter((d) => d.clientId === clientId);
  if (search) list = list.filter((d) => d.originalName.toLowerCase().includes(search));
  list.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

  res.json({
    documents: list.map((d) => ({
      ...d,
      projectTitle: d.projectId ? projectMap.get(d.projectId) || '' : '',
      clientName: d.clientId ? clientMap.get(d.clientId) || '' : '',
      uploadedByName: userMap.get(d.uploadedById) || 'Unknown',
    })),
  });
});

apiRouter.post(
  '/documents/upload',
  requireAuth,
  (req: AuthRequest, res: Response, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'File upload failed.' });
        return;
      }
      next();
    });
  },
  (req: AuthRequest, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }

    const db = getDb();
    const projectId = typeof req.body.projectId === 'string' && req.body.projectId ? req.body.projectId : undefined;
    const clientId = typeof req.body.clientId === 'string' && req.body.clientId ? req.body.clientId : undefined;
    const ext = path.extname(req.file.originalname).replace('.', '').toUpperCase() || 'FILE';

    const record = {
      id: createId('doc'),
      projectId,
      clientId,
      originalName: req.file.originalname.slice(0, 200),
      storageKey: req.file.filename,
      mimeType: req.file.mimetype,
      fileType: ext,
      sizeBytes: req.file.size,
      uploadedById: req.user!.id,
      uploadedAt: new Date().toISOString(),
    };
    db.documents.unshift(record);
    logActivity(req.user!, 'DOCUMENT', record.id, 'Uploaded', `Uploaded "${record.originalName}"`);
    saveDb();
    res.status(201).json({ document: record });
  }
);

apiRouter.get('/documents/:id/download', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const safePath = safeDownloadPath(doc.storageKey);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'File no longer exists on server storage.' });
    return;
  }
  res.download(safePath, doc.originalName);
});

apiRouter.delete('/documents/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const safePath = safeDownloadPath(doc.storageKey);
  if (safePath && fs.existsSync(safePath)) {
    fs.unlinkSync(safePath);
  }
  db.documents = db.documents.filter((d) => d.id !== req.params.id);
  logActivity(req.user!, 'DOCUMENT', doc.id, 'Deleted', `Deleted document "${doc.originalName}"`);
  saveDb();
  res.json({ success: true });
});

// =========================================================================
// REPORTS
// =========================================================================
apiRouter.get('/reports/:type', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const type = req.params.type;
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : 'ALL';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const todayStr = new Date().toISOString().slice(0, 10);

  const clientMap = new Map(db.clients.map((c) => [c.id, c]));
  const userMap = new Map(db.users.map((u) => [u.id, u.name]));

  const inDateRange = (iso: string) => {
    const d = iso.slice(0, 10);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  if (type === 'client-growth') {
    const rows = db.clients
      .filter((c) => inDateRange(c.createdAt))
      .filter((c) => clientId === 'ALL' || c.id === clientId)
      .filter((c) => status === 'ALL' || c.status === status)
      .filter(
        (c) =>
          !search ||
          c.companyName.toLowerCase().includes(search) ||
          c.industry.toLowerCase().includes(search)
      )
      .map((c) => {
        const projects = db.projects.filter((p) => p.clientId === c.id);
        return {
          id: c.id,
          companyName: c.companyName,
          contactPerson: c.contactPerson,
          industry: c.industry,
          location: c.location,
          status: c.status,
          projects: projects.length,
          budgetUsd: projects.reduce((s, p) => s + p.estimatedBudgetUsd, 0),
          createdDate: c.createdAt.slice(0, 10),
        };
      });
    res.json({ type, rows, summary: { count: rows.length, totalBudgetUsd: rows.reduce((s, r) => s + r.budgetUsd, 0) } });
    return;
  }

  if (type === 'enquiry-conversion') {
    const rows = db.enquiries
      .filter((e) => inDateRange(e.enquiryDate))
      .filter((e) => status === 'ALL' || e.status === (status as EnquiryStatus))
      .filter((e) => category === 'ALL' || e.requestedService === (category as ServiceCategory))
      .filter(
        (e) =>
          !search ||
          e.title.toLowerCase().includes(search) ||
          e.clientName.toLowerCase().includes(search)
      )
      .map((e) => ({
        id: e.id,
        title: e.title,
        clientName: e.clientName,
        source: e.source,
        service: e.requestedService,
        status: e.status,
        budgetUsd: e.budgetEstimateUsd,
        enquiryDate: e.enquiryDate,
      }));
    const converted = rows.filter((r) => r.status === 'CONVERTED').length;
    res.json({
      type,
      rows,
      summary: {
        count: rows.length,
        converted,
        conversionRate: rows.length ? Math.round((converted / rows.length) * 100) : 0,
        totalBudgetUsd: rows.reduce((s, r) => s + r.budgetUsd, 0),
      },
    });
    return;
  }

  if (type === 'project-completion' || type === 'project-status' || type === 'overdue-projects') {
    let projects = db.projects.filter((p) => inDateRange(p.startDate));
    if (type === 'project-completion') projects = projects.filter((p) => p.status === 'COMPLETED');
    if (type === 'overdue-projects') projects = projects.filter((p) => isOverdueProject(p, todayStr));
    if (clientId !== 'ALL') projects = projects.filter((p) => p.clientId === clientId);
    if (status !== 'ALL') projects = projects.filter((p) => p.status === status);
    if (category !== 'ALL') projects = projects.filter((p) => p.serviceCategory === category);
    if (search) {
      projects = projects.filter(
        (p) =>
          p.title.toLowerCase().includes(search) ||
          (clientMap.get(p.clientId)?.companyName || '').toLowerCase().includes(search)
      );
    }
    const rows = projects.map((p) => ({
      id: p.id,
      title: p.title,
      clientName: clientMap.get(p.clientId)?.companyName || 'Unknown',
      category: p.serviceCategory,
      priority: p.priority,
      status: p.status,
      progress: p.progress,
      budgetUsd: p.estimatedBudgetUsd,
      deadline: p.deadline,
    }));
    res.json({
      type,
      rows,
      summary: {
        count: rows.length,
        avgProgress: rows.length ? Math.round(rows.reduce((s, r) => s + r.progress, 0) / rows.length) : 0,
        totalBudgetUsd: rows.reduce((s, r) => s + r.budgetUsd, 0),
      },
    });
    return;
  }

  if (type === 'team-tasks') {
    const projectMap = new Map(db.projects.map((p) => [p.id, p]));
    const rows = db.tasks
      .filter((t) => inDateRange(t.startDate))
      .filter((t) => status === 'ALL' || t.status === status)
      .filter((t) => {
        const p = projectMap.get(t.projectId);
        if (clientId !== 'ALL' && p?.clientId !== clientId) return false;
        if (category !== 'ALL' && p?.serviceCategory !== category) return false;
        return true;
      })
      .filter(
        (t) =>
          !search ||
          t.title.toLowerCase().includes(search) ||
          (userMap.get(t.assignedUserId) || '').toLowerCase().includes(search)
      )
      .map((t) => ({
        id: t.id,
        title: t.title,
        projectTitle: projectMap.get(t.projectId)?.title || 'Unknown',
        assignee: userMap.get(t.assignedUserId) || 'Unassigned',
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
      }));
    res.json({
      type,
      rows,
      summary: {
        count: rows.length,
        completed: rows.filter((r) => r.status === 'COMPLETED').length,
      },
    });
    return;
  }

  if (type === 'follow-ups') {
    const rows = db.followUps
      .filter((f) => inDateRange(f.scheduledDate))
      .filter(
        (f) =>
          !search ||
          f.title.toLowerCase().includes(search) ||
          (userMap.get(f.responsibleUserId) || '').toLowerCase().includes(search)
      )
      .map((f) => ({
        id: f.id,
        title: f.title,
        type: f.type,
        owner: userMap.get(f.responsibleUserId) || 'Unassigned',
        scheduledDate: f.scheduledDate.slice(0, 10),
        status: f.completed
          ? 'COMPLETED'
          : f.scheduledDate.slice(0, 10) < todayStr
          ? 'OVERDUE'
          : 'PENDING',
        nextAction: f.nextAction,
      }));
    res.json({
      type,
      rows,
      summary: {
        count: rows.length,
        completed: rows.filter((r) => r.status === 'COMPLETED').length,
        overdue: rows.filter((r) => r.status === 'OVERDUE').length,
      },
    });
    return;
  }

  res.status(400).json({ error: 'Unknown report type.' });
});

// =========================================================================
// GLOBAL SEARCH
// =========================================================================
apiRouter.get('/search', requireAuth, (req: AuthRequest, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  if (!q) {
    res.json({ clients: [], enquiries: [], projects: [], tasks: [] });
    return;
  }
  const db = getDb();
  res.json({
    clients: db.clients
      .filter((c) => c.companyName.toLowerCase().includes(q) || c.contactPerson.toLowerCase().includes(q))
      .slice(0, 5)
      .map((c) => ({ id: c.id, title: c.companyName, subtitle: `${c.contactPerson} · ${c.industry}`, path: `/clients/${c.id}` })),
    enquiries: db.enquiries
      .filter((e) => e.title.toLowerCase().includes(q) || e.clientName.toLowerCase().includes(q))
      .slice(0, 5)
      .map((e) => ({ id: e.id, title: e.title, subtitle: `${e.clientName} · ${e.status}`, path: `/enquiries` })),
    projects: db.projects
      .filter((p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
      .slice(0, 5)
      .map((p) => ({ id: p.id, title: p.title, subtitle: `${p.status} · ${p.progress}%`, path: `/projects/${p.id}` })),
    tasks: db.tasks
      .filter((t) => t.title.toLowerCase().includes(q))
      .slice(0, 5)
      .map((t) => ({ id: t.id, title: t.title, subtitle: `${t.status} · Due ${t.dueDate}`, path: `/projects/${t.projectId}` })),
  });
});

// =========================================================================
// NOTIFICATIONS
// =========================================================================
apiRouter.get('/notifications', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const mine = db.notifications
    .filter((n) => n.userId === req.user!.id || req.user!.role === 'ADMIN')
    .slice(0, 30);
  res.json({ notifications: mine, unreadCount: mine.filter((n) => !n.read).length });
});

apiRouter.put('/notifications/:id/read', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const ntf = db.notifications.find((n) => n.id === req.params.id);
  if (ntf) {
    ntf.read = true;
    saveDb();
  }
  res.json({ success: true });
});

apiRouter.put('/notifications/read-all', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (n.userId === req.user!.id || req.user!.role === 'ADMIN') {
      n.read = true;
    }
  }
  saveDb();
  res.json({ success: true });
});

// =========================================================================
// TEAM & SETTINGS
// =========================================================================
apiRouter.get('/users', requireAuth, (_req: AuthRequest, res: Response) => {
  const db = getDb();
  res.json({ users: db.users.map(toPublicUser) });
});

const createUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  role: z.enum(['ADMIN', 'MANAGER', 'TEAM_MEMBER']),
  title: z.string().max(80).default('Team Member'),
});

apiRouter.post('/users', requireAuth, requireRoles('ADMIN'), async (req: AuthRequest, res: Response) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'A user with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const user = {
    id: createId('usr'),
    name: parsed.data.name.trim(),
    email,
    passwordHash: await bcrypt.hash(parsed.data.password, 10),
    role: parsed.data.role,
    title: parsed.data.title.trim(),
    avatarUrl: '/src/assets/images/avatar_dev_one_1798299768883.jpg',
    active: true,
    themePreference: 'dark' as const,
    currencyPreference: db.settings.defaultCurrency,
    notificationPrefs: {
      emailAlerts: true,
      deadlineAlerts: true,
      followUpReminders: true,
      taskAssignments: true,
      milestoneUpdates: true,
    },
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(user);
  logActivity(req.user!, 'USER', user.id, 'Created', `Added team member ${user.name} (${user.role})`);
  saveDb();
  res.status(201).json({ user: toPublicUser(user) });
});

const updateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'TEAM_MEMBER']).optional(),
  title: z.string().max(80).optional(),
  active: z.boolean().optional(),
});

apiRouter.put('/users/:id', requireAuth, requireRoles('ADMIN'), (req: AuthRequest, res: Response) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  Object.assign(user, parsed.data, { updatedAt: new Date().toISOString() });
  logActivity(req.user!, 'USER', user.id, 'Updated', `Updated role/profile for ${user.name}`);
  saveDb();
  res.json({ user: toPublicUser(user) });
});

apiRouter.get('/settings', requireAuth, (_req: AuthRequest, res: Response) => {
  res.json({ settings: getDb().settings });
});

const settingsSchema = z.object({
  companyName: z.string().min(2).max(120).optional(),
  tagline: z.string().max(160).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  website: z.string().max(240).optional(),
  address: z.string().max(240).optional(),
  defaultCurrency: z.enum(['USD', 'INR']).optional(),
  usdToInrRate: z.coerce.number().min(10).max(500).optional(),
  timezone: z.string().max(80).optional(),
});

apiRouter.put('/settings', requireAuth, requireRoles('ADMIN', 'MANAGER'), (req: AuthRequest, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) return zodError(res, parsed.error);

  const db = getDb();
  Object.assign(db.settings, parsed.data, { updatedAt: new Date().toISOString() });
  logActivity(req.user!, 'SETTINGS', 'company', 'Updated', 'Updated BASIXERA TECH company settings');
  saveDb();
  res.json({ settings: db.settings });
});
