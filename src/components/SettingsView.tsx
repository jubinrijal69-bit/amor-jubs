import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  ExternalServiceReadiness,
  PrivacySettings,
  UserAccount,
} from '../types/app';

interface SettingsViewProps {
  user: UserAccount;
  theme: 'light' | 'dark';
  readiness: ExternalServiceReadiness | null;
  onToggleTheme: () => void;
  onUserUpdated: (user: UserAccount) => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
}

const PRIVACY_OPTIONS: {
  key: keyof PrivacySettings;
  label: string;
  description: string;
}[] = [
  {
    key: 'showOnlineStatus',
    label: 'Show online status',
    description: 'Let other members see when you are actively connected.',
  },
  {
    key: 'showLocation',
    label: 'Show city & location',
    description: 'Display your city on Discover cards and Random Chat headers.',
  },
  {
    key: 'discoverable',
    label: 'Appear in Discover',
    description: 'Allow verified members to view and like your profile in Discover.',
  },
  {
    key: 'allowRandomChat',
    label: 'Allow Random Chat matching',
    description: 'Permit real-time pairing in the Random Chat queue.',
  },
  {
    key: 'readReceipts',
    label: 'Send read receipts',
    description: 'Show matches when you have read their private messages.',
  },
];

export function SettingsView({
  user,
  theme,
  readiness,
  onToggleTheme,
  onUserUpdated,
  onLogout,
  onAccountDeleted,
}: SettingsViewProps) {
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleTogglePrivacy(key: keyof PrivacySettings) {
    setSavingKey(key);
    setError(null);
    setNotice(null);
    try {
      const nextValue = !user.privacy[key];
      const res = await api.updatePrivacy({ [key]: nextValue });
      onUserUpdated(res.user);
      setNotice('Privacy preference updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update privacy.');
    } finally {
      setSavingKey(null);
    }
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (deleteConfirm !== 'DELETE') return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteAccount(deleteConfirm);
      onAccountDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-8 animate-settle">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          Settings &amp; Privacy
        </h1>
        <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
          Control your theme, visibility, external service connections, and account lifecycle
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
        >
          <Check size={16} />
          <span>{notice}</span>
        </div>
      )}

      {/* Appearance */}
      <section className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 sm:p-8 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Theme Appearance</h2>
          <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
            Switch between warm daylight mode and deep obsidian night mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="min-h-[44px] px-5 rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] text-sm font-semibold flex items-center gap-2 hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          <span>{theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</span>
        </button>
      </section>

      {/* Privacy Controls */}
      <section className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Privacy Controls</h2>
          <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
            Private email and date of birth are never exposed to other members.
          </p>
        </div>

        <div className="divide-y divide-[#EAE6E1] dark:divide-[#262322]">
          {PRIVACY_OPTIONS.map((item) => {
            const enabled = user.privacy[item.key];
            const busy = savingKey === item.key;
            return (
              <div
                key={item.key}
                className="py-4 flex items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">
                    {item.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  disabled={busy}
                  onClick={() => handleTogglePrivacy(item.key)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9385A] ${
                    enabled
                      ? 'bg-[#D9385A]'
                      : 'bg-[#D6CFC7] dark:bg-[#363130]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* External Service Readiness */}
      <section className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2">
          <Database size={18} className="text-[#D9385A]" />
          <h2 className="text-base font-semibold">
            External Services &amp; Production Configuration
          </h2>
        </div>

        <div className="space-y-4 text-sm">
          <div className="p-4 rounded-2xl bg-[#FAF9F7] dark:bg-[#0D0C0C] border border-[#EAE6E1] dark:border-[#262322] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Backend &amp; File Storage</span>
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {readiness?.firebaseConfigured
                  ? 'Firebase Connected'
                  : 'Local Express + Disk Storage'}
              </span>
            </div>
            <p className="text-xs text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
              {readiness?.firebaseNote ||
                'Firebase provisioning was declined; running on Express + WebSocket + local disk storage.'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF9F7] dark:bg-[#0D0C0C] border border-[#EAE6E1] dark:border-[#262322] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Safety &amp; Content Moderation</span>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <ShieldCheck size={13} />
                {readiness?.aiModerationConfigured
                  ? 'Deterministic + AI Active'
                  : 'Deterministic Filters Active'}
              </span>
            </div>
            <p className="text-xs text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
              {readiness?.aiModerationNote ||
                'Server-side anti-harassment and anti-scam filters are active.'}
            </p>
          </div>
        </div>
      </section>

      {/* Session & Permanent Deletion */}
      <section className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#EAE6E1] dark:border-[#262322]">
          <div>
            <h2 className="text-base font-semibold">Session</h2>
            <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">
              Signed in as {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] px-5 rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-sm font-semibold flex items-center gap-2 hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] transition-colors"
          >
            <LogOut size={16} />
            <span>Log Out</span>
          </button>
        </div>

        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              size={20}
              className="text-red-600 dark:text-red-400 shrink-0 mt-0.5"
            />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-red-700 dark:text-red-400">
                Delete Account Permanently
              </h3>
              <p className="text-xs text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                This permanently removes your profile, uploaded photos, matches, and private message history. Type <span className="font-mono-tabular font-semibold">DELETE</span> below to confirm.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="flex-1 min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <button
              type="submit"
              disabled={deleting || deleteConfirm !== 'DELETE'}
              className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-40"
            >
              <Trash2 size={16} />
              <span>{deleting ? 'Deleting...' : 'Delete Account'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
