import React, { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api.ts';
import { useApp } from '../contexts/AppContext.tsx';
import { humanizeLabel } from '../lib/format.ts';
import {
  PageHeader,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Modal,
  Avatar,
} from '../components/ui/Primitives.tsx';
import type { User, UserRole, CurrencyCode } from '../types/index.ts';

export function SettingsPage() {
  const {
    user,
    settings,
    theme,
    currency,
    setTheme,
    setCurrency,
    refreshUser,
    refreshSettings,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'profile' | 'password' | 'team' | 'preferences' | 'company'>('profile');
  const [profileForm, setProfileForm] = useState({ name: user?.name || '', title: user?.title || '' });
  const [notifPrefs, setNotifPrefs] = useState(
    user?.notificationPrefs || {
      emailAlerts: true,
      deadlineAlerts: true,
      followUpReminders: true,
      taskAssignments: true,
      milestoneUpdates: true,
    }
  );
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [companyForm, setCompanyForm] = useState(settings);
  const [users, setUsers] = useState<User[]>([]);
  const [newUserModal, setNewUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'TEAM_MEMBER' as UserRole,
    title: 'Team Member',
  });

  useEffect(() => {
    setProfileForm({ name: user?.name || '', title: user?.title || '' });
    if (user?.notificationPrefs) setNotifPrefs(user.notificationPrefs);
  }, [user]);

  useEffect(() => {
    setCompanyForm(settings);
  }, [settings]);

  useEffect(() => {
    if (tab === 'team') {
      api.get<{ users: User[] }>('/users').then((r) => setUsers(r.data.users)).catch(() => {});
    }
  }, [tab]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/auth/profile', profileForm);
      await refreshUser();
      notify('Profile updated.');
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to save profile.'), 'error');
    }
  };

  const savePreferences = async () => {
    try {
      await api.put('/auth/profile', { notificationPrefs: notifPrefs });
      await refreshUser();
      notify('Notification preferences saved.');
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to save preferences.'), 'error');
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/auth/password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      notify('Password updated.');
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to change password.'), 'error');
    }
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/settings', {
        companyName: companyForm.companyName,
        tagline: companyForm.tagline,
        email: companyForm.email,
        phone: companyForm.phone,
        website: companyForm.website,
        address: companyForm.address,
        defaultCurrency: companyForm.defaultCurrency,
        usdToInrRate: Number(companyForm.usdToInrRate),
        timezone: companyForm.timezone,
      });
      await refreshSettings();
      notify('Company settings updated.');
    } catch (err) {
      notify(extractErrorMessage(err, 'Only Admin or Manager can update company settings.'), 'error');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', newUserForm);
      notify('Team member added.');
      setNewUserModal(false);
      setNewUserForm({ name: '', email: '', password: '', role: 'TEAM_MEMBER', title: 'Team Member' });
      const res = await api.get<{ users: User[] }>('/users');
      setUsers(res.data.users);
    } catch (err) {
      notify(extractErrorMessage(err, 'Unable to add member.'), 'error');
    }
  };

  const handleRoleChange = async (memberId: string, role: UserRole) => {
    try {
      await api.put(`/users/${memberId}`, { role });
      setUsers((prev) => prev.map((u) => (u.id === memberId ? { ...u, role } : u)));
      notify('Role updated.');
    } catch (err) {
      notify(extractErrorMessage(err, 'Admin access required to update roles.'), 'error');
    }
  };

  const isAdmin = user?.role === 'ADMIN';
  const canEditCompany = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  return (
    <div>
      <PageHeader
        accentLabel="Settings"
        title="Settings"
        description="Manage your profile, security, team roles, theme, USD/INR rate, and BASIXERA TECH info."
      />

      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 mb-6 overflow-x-auto">
        {(
          [
            ['profile', 'Personal Profile'],
            ['password', 'Change Password'],
            ['team', 'Team & Roles'],
            ['preferences', 'Theme & Notifications'],
            ['company', 'Company & Currency'],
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

      {tab === 'profile' && (
        <form onSubmit={saveProfile} className={`${CARD_CLS} p-6 max-w-xl space-y-5`}>
          <div className="flex items-center gap-4">
            <Avatar src={user?.avatarUrl} name={user?.name || 'User'} size="lg" />
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-white">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.email} · {humanizeLabel(user?.role || '')}</p>
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Full Name</label>
            <input required value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Job Title</label>
            <input value={profileForm.title} onChange={(e) => setProfileForm({ ...profileForm, title: e.target.value })} className={INPUT_CLS} />
          </div>
          <button type="submit" className={BTN_PRIMARY}>Save Profile</button>
        </form>
      )}

      {tab === 'password' && (
        <form onSubmit={savePassword} className={`${CARD_CLS} p-6 max-w-xl space-y-4`}>
          <div>
            <label className={LABEL_CLS}>Current Password</label>
            <input required type="password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>New Password (min 8 characters)</label>
            <input required minLength={8} type="password" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className={INPUT_CLS} />
          </div>
          <button type="submit" className={BTN_PRIMARY}>Update Password</button>
        </form>
      )}

      {tab === 'team' && (
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Team Members & Roles</h2>
              <p className="text-xs text-slate-500">Admin manages workspace permissions; Managers oversee delivery.</p>
            </div>
            {isAdmin && (
              <button onClick={() => setNewUserModal(true)} className={`${BTN_PRIMARY} py-1.5 px-3 text-xs`}>
                <Plus className="h-3.5 w-3.5" /> Add Member
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((m) => (
              <div key={m.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={m.avatarUrl} name={m.name} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{m.name}</p>
                    <p className="text-xs text-slate-500 truncate">{m.email} · {m.title}</p>
                  </div>
                </div>
                {isAdmin ? (
                  <select
                    value={m.role}
                    onChange={(e) => void handleRoleChange(m.id, e.target.value as UserRole)}
                    className={`${INPUT_CLS} sm:w-44 text-xs py-1.5`}
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="MANAGER">Manager</option>
                    <option value="TEAM_MEMBER">Team Member</option>
                  </select>
                ) : (
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{humanizeLabel(m.role)}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'preferences' && (
        <div className={`${CARD_CLS} p-6 max-w-xl space-y-6`}>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Theme Preference</h2>
            <div className="flex gap-2">
              <button onClick={() => setTheme('light')} className={theme === 'light' ? BTN_PRIMARY : BTN_SECONDARY}>Light Mode</button>
              <button onClick={() => setTheme('dark')} className={theme === 'dark' ? BTN_PRIMARY : BTN_SECONDARY}>Dark Mode</button>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Display Currency</h2>
            <div className="flex gap-2">
              {(['USD', 'INR'] as CurrencyCode[]).map((c) => (
                <button key={c} onClick={() => setCurrency(c)} className={currency === c ? BTN_PRIMARY : BTN_SECONDARY}>
                  {c === 'USD' ? 'USD ($)' : 'INR (₹)'}
                </button>
              ))}
            </div>
          </div>
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Notification Preferences</h2>
            {(
              [
                ['emailAlerts', 'Email alerts for key updates'],
                ['deadlineAlerts', 'Upcoming project deadline warnings'],
                ['followUpReminders', 'Scheduled & overdue follow-up reminders'],
                ['taskAssignments', 'Task assignment alerts'],
                ['milestoneUpdates', 'Milestone completion notifications'],
              ] as const
            ).map(([k, lbl]) => (
              <label key={k} className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                <span>{lbl}</span>
                <input
                  type="checkbox"
                  checked={notifPrefs[k]}
                  onChange={(e) => setNotifPrefs({ ...notifPrefs, [k]: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#1A73E8]"
                />
              </label>
            ))}
            <button onClick={savePreferences} className={`${BTN_PRIMARY} mt-2`}>Save Notification Preferences</button>
          </div>
        </div>
      )}

      {tab === 'company' && (
        <form onSubmit={saveCompany} className={`${CARD_CLS} p-6 max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-4`}>
          <div>
            <label className={LABEL_CLS}>Company Name</label>
            <input disabled={!canEditCompany} value={companyForm.companyName} onChange={(e) => setCompanyForm({ ...companyForm, companyName: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Tagline</label>
            <input disabled={!canEditCompany} value={companyForm.tagline} onChange={(e) => setCompanyForm({ ...companyForm, tagline: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Support Email</label>
            <input disabled={!canEditCompany} type="email" value={companyForm.email} onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Phone</label>
            <input disabled={!canEditCompany} value={companyForm.phone} onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Address</label>
            <input disabled={!canEditCompany} value={companyForm.address} onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>USD → INR Conversion Rate</label>
            <input
              disabled={!canEditCompany}
              type="number"
              step="0.1"
              min="10"
              max="500"
              value={companyForm.usdToInrRate}
              onChange={(e) => setCompanyForm({ ...companyForm, usdToInrRate: Number(e.target.value) })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Default Workspace Currency</label>
            <select
              disabled={!canEditCompany}
              value={companyForm.defaultCurrency}
              onChange={(e) => setCompanyForm({ ...companyForm, defaultCurrency: e.target.value as CurrencyCode })}
              className={INPUT_CLS}
            >
              <option value="USD">USD ($)</option>
              <option value="INR">INR (₹)</option>
            </select>
          </div>
          {canEditCompany && (
            <div className="sm:col-span-2 pt-2">
              <button type="submit" className={BTN_PRIMARY}>Save Company Information</button>
            </div>
          )}
        </form>
      )}

      <Modal open={newUserModal} onClose={() => setNewUserModal(false)} title="Add Team Member" maxWidth="max-w-md">
        <form onSubmit={handleAddMember} className="space-y-4">
          <div><label className={LABEL_CLS}>Full Name *</label><input required value={newUserForm.name} onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })} className={INPUT_CLS} /></div>
          <div><label className={LABEL_CLS}>Email *</label><input required type="email" value={newUserForm.email} onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })} className={INPUT_CLS} /></div>
          <div><label className={LABEL_CLS}>Temporary Password *</label><input required minLength={8} type="password" value={newUserForm.password} onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })} className={INPUT_CLS} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={LABEL_CLS}>Role</label>
              <select value={newUserForm.role} onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value as UserRole })} className={INPUT_CLS}>
                <option value="ADMIN">Admin</option><option value="MANAGER">Manager</option><option value="TEAM_MEMBER">Team Member</option>
              </select>
            </div>
            <div><label className={LABEL_CLS}>Title</label><input value={newUserForm.title} onChange={(e) => setNewUserForm({ ...newUserForm, title: e.target.value })} className={INPUT_CLS} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewUserModal(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}>Create Member</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
