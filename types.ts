export type UserRole = 'ADMIN' | 'MANAGER' | 'TEAM_MEMBER';
export type ClientStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type EnquirySource =
  | 'WEBSITE'
  | 'LINKEDIN'
  | 'REFERRAL'
  | 'EMAIL'
  | 'SOCIAL_MEDIA'
  | 'DIRECT_CONTACT'
  | 'OTHER';
export type EnquiryStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'FOLLOW_UP_REQUIRED'
  | 'PROPOSAL_SENT'
  | 'CONVERTED'
  | 'REJECTED';
export type FollowUpType =
  | 'PHONE_CALL'
  | 'EMAIL'
  | 'ONLINE_MEETING'
  | 'IN_PERSON_MEETING'
  | 'WHATSAPP'
  | 'OTHER';
export type ServiceCategory =
  | 'WEBSITE_DEVELOPMENT'
  | 'UI_UX_DESIGN'
  | 'SOFTWARE_DEVELOPMENT'
  | 'AI_SOLUTIONS'
  | 'MOBILE_APPLICATION'
  | 'OTHER';
export type ProjectStatus =
  | 'PLANNING'
  | 'IN_PROGRESS'
  | 'UNDER_REVIEW'
  | 'COMPLETED'
  | 'ON_HOLD';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskStatus = 'TO_DO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'COMPLETED';
export type MilestoneStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'DELAYED';
export type NotificationCategory =
  | 'DEADLINE'
  | 'OVERDUE'
  | 'ENQUIRY'
  | 'FOLLOW_UP'
  | 'TASK'
  | 'MILESTONE'
  | 'SYSTEM';

export interface NotificationPrefs {
  emailAlerts: boolean;
  deadlineAlerts: boolean;
  followUpReminders: boolean;
  taskAssignments: boolean;
  milestoneUpdates: boolean;
}

export interface UserRecord {
  id: string;
  uid?: string;
  name: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  title: string;
  avatarUrl: string;
  active: boolean;
  themePreference: 'dark' | 'light';
  currencyPreference: 'USD' | 'INR';
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<UserRecord, 'passwordHash'>;

export interface ClientRecord {
  id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  website: string;
  industry: string;
  location: string;
  address: string;
  requiredServices: string[];
  description: string;
  status: ClientStatus;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryRecord {
  id: string;
  title: string;
  clientName: string;
  contactPerson: string;
  email: string;
  phone: string;
  requestedService: ServiceCategory;
  source: EnquirySource;
  budgetRange: string;
  budgetEstimateUsd: number;
  description: string;
  enquiryDate: string;
  expectedStartDate: string;
  status: EnquiryStatus;
  convertedClientId?: string;
  convertedProjectId?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpRecord {
  id: string;
  enquiryId?: string;
  clientId?: string;
  title: string;
  type: FollowUpType;
  discussionNotes: string;
  communicationSummary: string;
  nextAction: string;
  responsibleUserId: string;
  scheduledDate: string;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  title: string;
  clientId: string;
  description: string;
  scope: string;
  serviceCategory: ServiceCategory;
  startDate: string;
  deadline: string;
  priority: Priority;
  estimatedBudgetUsd: number;
  assignedMemberIds: string[];
  status: ProjectStatus;
  progress: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  id: string;
  projectId: string;
  title: string;
  description: string;
  assignedUserId: string;
  priority: Priority;
  startDate: string;
  dueDate: string;
  status: TaskStatus;
  completionDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MilestoneRecord {
  id: string;
  projectId: string;
  name: string;
  description: string;
  dueDate: string;
  status: MilestoneStatus;
  completionPercentage: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  projectId?: string;
  clientId?: string;
  originalName: string;
  storageKey: string;
  mimeType: string;
  fileType: string;
  sizeBytes: number;
  uploadedById: string;
  uploadedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  targetPath: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  entityType: 'CLIENT' | 'ENQUIRY' | 'FOLLOW_UP' | 'PROJECT' | 'TASK' | 'MILESTONE' | 'DOCUMENT' | 'USER' | 'SETTINGS';
  entityId: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface CompanySettings {
  companyName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  defaultCurrency: 'USD' | 'INR';
  usdToInrRate: number;
  timezone: string;
  updatedAt: string;
}

export interface ClientFlowDatabase {
  users: UserRecord[];
  clients: ClientRecord[];
  enquiries: EnquiryRecord[];
  followUps: FollowUpRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  milestones: MilestoneRecord[];
  documents: DocumentRecord[];
  notifications: NotificationRecord[];
  activityLogs: ActivityLogRecord[];
  settings: CompanySettings;
}
