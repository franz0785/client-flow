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
export type CurrencyCode = 'USD' | 'INR';

export interface NotificationPrefs {
  emailAlerts: boolean;
  deadlineAlerts: boolean;
  followUpReminders: boolean;
  taskAssignments: boolean;
  milestoneUpdates: boolean;
}

export interface User {
  id: string;
  uid?: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  avatarUrl: string;
  active: boolean;
  themePreference: 'dark' | 'light';
  currencyPreference: CurrencyCode;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  updatedAt: string;
}

export interface Client {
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
  createdAt: string;
  updatedAt: string;
  projectCount?: number;
  activeProjectCount?: number;
  totalBudgetUsd?: number;
}

export interface Enquiry {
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
  createdAt: string;
  updatedAt: string;
}

export interface FollowUp {
  id: string;
  enquiryId?: string;
  clientId?: string;
  title: string;
  type: FollowUpType;
  discussionNotes: string;
  communicationSummary: string;
  nextAction: string;
  responsibleUserId: string;
  responsibleUser?: User | null;
  relatedName?: string;
  scheduledDate: string;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
}

export interface Project {
  id: string;
  title: string;
  clientId: string;
  clientName?: string;
  description: string;
  scope: string;
  serviceCategory: ServiceCategory;
  startDate: string;
  deadline: string;
  priority: Priority;
  estimatedBudgetUsd: number;
  assignedMemberIds: string[];
  members?: User[];
  status: ProjectStatus;
  progress: number;
  taskCount?: number;
  completedTaskCount?: number;
  overdue?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  projectTitle?: string;
  title: string;
  description: string;
  assignedUserId: string;
  assignedUser?: User | null;
  priority: Priority;
  startDate: string;
  dueDate: string;
  status: TaskStatus;
  completionDate?: string;
  createdAt: string;
}

export interface Milestone {
  id: string;
  projectId: string;
  projectTitle?: string;
  name: string;
  description: string;
  dueDate: string;
  status: MilestoneStatus;
  completionPercentage: number;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  projectId?: string;
  clientId?: string;
  projectTitle?: string;
  clientName?: string;
  originalName: string;
  fileType: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName?: string;
  uploadedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: string;
  title: string;
  message: string;
  targetPath: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  entityType: string;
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
  defaultCurrency: CurrencyCode;
  usdToInrRate: number;
  timezone: string;
  updatedAt: string;
}

export interface DashboardStats {
  totalClients: number;
  totalEnquiries: number;
  newEnquiries: number;
  activeProjects: number;
  completedProjects: number;
  overdueProjects: number;
  upcomingDeadlines: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  totalPipelineUsd: number;
  completedRevenueUsd: number;
  conversionRate: number;
}

export interface DashboardCharts {
  series: {
    label: string;
    revenueUsd: number;
    enquiries: number;
    converted: number;
    clients: number;
    totalClients: number;
  }[];
  projectStatusDistribution: {
    name: string;
    key: string;
    value: number;
    color: string;
  }[];
  recentActivities: ActivityLog[];
  upcomingDeadlines: {
    id: string;
    title: string;
    clientName: string;
    deadline: string;
    priority: Priority;
    status: ProjectStatus;
    progress: number;
    overdue: boolean;
  }[];
  recentEnquiries: Enquiry[];
  projectProgress: {
    id: string;
    title: string;
    clientName: string;
    progress: number;
    status: ProjectStatus;
    estimatedBudgetUsd: number;
    deadline: string;
  }[];
}
