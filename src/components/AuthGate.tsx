import { useState } from 'react';
import { ArrowRight, Moon, ShieldCheck, Sun, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import type { ExternalServiceReadiness, UserAccount } from '../types/app';
import { ProfilePhoto } from './ProfilePhoto';

interface AuthGateProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  readiness: ExternalServiceReadiness | null;
  onAuthenticated: (token: string, user: UserAccount) => void;
}

const SUGGESTED_INTERESTS = [
  'Live Music',
  'Architecture',
  'Coffee',
  'Film',
  'Travel',
  'Cooking',
  'Art Galleries',
  'Hiking',
  'Vinyl Records',
  'Fitness',
  'Design',
  'Literature',
];

function computeClientAge(dob: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const today = new Date();
  let age = today.getFullYear() - year;
  const md = today.getMonth() + 1 - month;
  if (md < 0 || (md === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return age;
}

export function AuthGate({
  theme,
  onToggleTheme,
  readiness,
  onAuthenticated,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Woman');
  const [location, setLocation] = useState('New York, NY');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>(['Coffee', 'Film', 'Travel']);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agePreview = computeClientAge(dob);
  const underAgeBlocked = dob.length === 10 && agePreview !== null && agePreview < 18;

  function toggleInterest(tag: string) {
    setInterests((prev) =>
      prev.includes(tag)
        ? prev.filter((item) => item !== tag)
        : prev.length < 8
          ? [...prev, tag]
          : prev,
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === 'register' && underAgeBlocked) {
      setError('Strict 18+ policy: You must be at least 18 years old to register.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await api.register({
          email,
          password,
          name,
          dob,
          gender,
          location,
          bio,
          interests,
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSandboxGuest() {
    setError(null);
    setGuestLoading(true);
    try {
      const res = await api.loginSandboxGuest();
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start guest session.');
    } finally {
      setGuestLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] dark:bg-[#0D0C0C] text-[#161412] dark:text-[#F5F2EE]">
      {/* Minimal 3-zone top bar */}
      <header className="flex items-center justify-between gap-8 px-6 lg:px-10 py-4 border-b border-[#EAE6E1] dark:border-[#262322]">
        <span className="font-display text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0">
          Amor jubs
        </span>
        <div className="hidden md:flex items-center gap-6 text-sm text-[#6B6560] dark:text-[#9E9790]">
          <span>Adults 18+ Only</span>
          <span aria-hidden="true">·</span>
          <span>Real-Time Random Chat</span>
          <span aria-hidden="true">·</span>
          <span>Safety Moderated</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-white dark:bg-[#161414] flex items-center gap-2 text-sm font-medium hover:bg-[#F4F1ED] dark:hover:bg-[#211E1E] transition-colors whitespace-nowrap shrink-0"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-10 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        {/* Editorial showcase column */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <p className="text-sm font-medium text-[#D9385A]">
              18+ Dating &amp; Real-Time Social Club
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-balance">
              Meet people with intention, or spark a spontaneous conversation.
            </h1>
            <p className="text-base text-[#6B6560] dark:text-[#9E9790] leading-relaxed max-w-xl">
              Discover verified adults nearby, match over shared interests, and talk live in real-time random or private chats protected by active safety moderation.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#EAE6E1] dark:border-[#262322]">
              <ProfilePhoto
                src="/src/assets/images/profile_elena_1797517314826.jpg"
                alt="Elena Vance portrait"
                name="Elena Vance"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                <p className="font-medium text-sm truncate">Elena, 28</p>
                <p className="text-xs text-white/80 truncate">New York</p>
              </div>
            </div>

            <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#EAE6E1] dark:border-[#262322] translate-y-3">
              <ProfilePhoto
                src="/src/assets/images/profile_marcus_1797517315504.jpg"
                alt="Marcus Thorne portrait"
                name="Marcus Thorne"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                <p className="font-medium text-sm truncate">Marcus, 31</p>
                <p className="text-xs text-white/80 truncate">Brooklyn</p>
              </div>
            </div>

            <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#EAE6E1] dark:border-[#262322]">
              <ProfilePhoto
                src="/src/assets/images/profile_sora_1797517316398.jpg"
                alt="Sora Takahashi portrait"
                name="Sora Takahashi"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                <p className="font-medium text-sm truncate">Sora, 26</p>
                <p className="text-xs text-white/80 truncate">San Francisco</p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#EAE6E1] dark:border-[#262322] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#6B6560] dark:text-[#9E9790]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={15} className="text-[#D9385A]" />
              Mandatory 18+ age gate before messaging
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {readiness?.firebaseConfigured
                ? 'Firebase Cloud Sync'
                : 'Local Express + WebSocket Persistence'}
            </span>
          </div>
        </section>

        {/* Auth Card */}
        <section className="lg:col-span-5 flex flex-col justify-center">
          <div className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F1ED] dark:bg-[#211E1E]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#161414] text-[#161412] dark:text-[#F5F2EE] shadow-sm'
                    : 'text-[#6B6560] dark:text-[#9E9790]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#161414] text-[#161412] dark:text-[#F5F2EE] shadow-sm'
                    : 'text-[#6B6560] dark:text-[#9E9790]'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-sm font-medium">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-sm font-medium">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
              </div>

              {mode === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="reg-name" className="block text-sm font-medium">
                        Display Name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={60}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="reg-dob" className="block text-sm font-medium">
                        Date of Birth (18+)
                      </label>
                      <input
                        id="reg-dob"
                        type="date"
                        required
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                      />
                      {underAgeBlocked && (
                        <p className="text-xs text-red-600 dark:text-red-400">
                          You must be 18 or older to join Amor jubs.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="reg-gender" className="block text-sm font-medium">
                        Gender
                      </label>
                      <select
                        id="reg-gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                      >
                        <option value="Woman">Woman</option>
                        <option value="Man">Man</option>
                        <option value="Non-binary">Non-binary</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="reg-location" className="block text-sm font-medium">
                        City / Location
                      </label>
                      <input
                        id="reg-location"
                        type="text"
                        required
                        maxLength={80}
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="New York, NY"
                        className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-bio" className="block text-sm font-medium">
                      Short Bio
                    </label>
                    <textarea
                      id="reg-bio"
                      rows={2}
                      maxLength={500}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="What brings you here and what are you passionate about?"
                      className="w-full rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                    />
                  </div>

                  <div className="space-y-2">
                    <span className="block text-sm font-medium">
                      Interests ({interests.length}/8)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_INTERESTS.map((tag) => {
                        const active = interests.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleInterest(tag)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              active
                                ? 'bg-[#D9385A] border-[#D9385A] text-white'
                                : 'bg-[#FAF9F7] dark:bg-[#0D0C0C] border-[#EAE6E1] dark:border-[#262322] text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE]'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading || (mode === 'register' && underAgeBlocked)}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#D9385A] to-[#EA580C] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                <span>
                  {loading
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </span>
                <ArrowRight size={16} />
              </button>
            </form>

            <div className="pt-4 border-t border-[#EAE6E1] dark:border-[#262322] space-y-3">
              <button
                type="button"
                disabled={guestLoading}
                onClick={handleSandboxGuest}
                className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <UserPlus size={16} className="text-[#D9385A]" />
                <span>
                  {guestLoading
                    ? 'Creating Sandbox Session...'
                    : 'Enter with Instant Sandbox Member'}
                </span>
              </button>
              <p className="text-xs text-[#6B6560] dark:text-[#9E9790] text-center leading-relaxed">
                Creates an isolated 18+ preview account so you can immediately test Discovery, Matching, and two-window Real-Time Random Chat.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
