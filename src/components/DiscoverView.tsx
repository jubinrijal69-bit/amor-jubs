import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  RefreshCw,
  Shuffle,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { DiscoveryFilters, MatchSummary, PublicProfile } from '../types/app';
import { ProfilePhoto } from './ProfilePhoto';
import { SafetyModal } from './SafetyModal';

interface DiscoverViewProps {
  matches: MatchSummary[];
  onMatchCreated: () => void;
  onOpenChat: (matchId: string) => void;
}

const FILTER_INTERESTS = [
  '',
  'Coffee',
  'Architecture',
  'Film',
  'Live Music',
  'Vinyl Records',
  'Travel',
  'Cooking',
  'Modern Art',
];

export function DiscoverView({
  matches,
  onMatchCreated,
  onOpenChat,
}: DiscoverViewProps) {
  const [filters, setFilters] = useState<DiscoveryFilters>({
    minAge: 18,
    maxAge: 55,
    location: '',
    interest: '',
    mode: 'random',
  });
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [matchPopup, setMatchPopup] = useState<{
    matchId: string;
    user: PublicProfile;
  } | null>(null);
  const [safetyTarget, setSafetyTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const loadProfiles = useCallback(async (activeFilters: DiscoveryFilters) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDiscover(activeFilters);
      setProfiles(res.profiles);
      setCurrentIndex(0);
      setPhotoIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profiles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfiles(filters);
  }, [filters, loadProfiles]);

  const activeProfile = profiles[currentIndex] || null;
  const activePhotos =
    activeProfile && activeProfile.photos.length > 0
      ? activeProfile.photos
      : activeProfile?.avatarUrl
        ? [activeProfile.avatarUrl]
        : [];

  async function handleAction(action: 'like' | 'pass') {
    if (!activeProfile || acting) return;
    setActing(true);
    setError(null);
    try {
      const res = await api.discoverAction(activeProfile.id, action);
      if (res.matched && res.matchId && res.matchedUser) {
        setMatchPopup({ matchId: res.matchId, user: res.matchedUser });
        onMatchCreated();
      }
      setPhotoIndex(0);
      setCurrentIndex((prev) => prev + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record action.');
    } finally {
      setActing(false);
    }
  }

  function handleCyclePhoto(dir: -1 | 1) {
    if (activePhotos.length <= 1) return;
    setPhotoIndex((prev) => (prev + dir + activePhotos.length) % activePhotos.length);
  }

  const filterControls = (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-[#6B6560] dark:text-[#9E9790]">
          Discovery Mode
        </span>
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F1ED] dark:bg-[#211E1E]">
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, mode: 'random' }))}
            className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              filters.mode === 'random'
                ? 'bg-white dark:bg-[#161414] text-[#161412] dark:text-[#F5F2EE] shadow-sm'
                : 'text-[#6B6560] dark:text-[#9E9790]'
            }`}
          >
            <Shuffle size={14} />
            <span>Random</span>
          </button>
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, mode: 'browse' }))}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              filters.mode === 'browse'
                ? 'bg-white dark:bg-[#161414] text-[#161412] dark:text-[#F5F2EE] shadow-sm'
                : 'text-[#6B6560] dark:text-[#9E9790]'
            }`}
          >
            Browse All
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#6B6560] dark:text-[#9E9790]">
            Age Range
          </span>
          <span className="font-mono-tabular font-medium">
            {filters.minAge} – {filters.maxAge}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="min-age" className="sr-only">
              Minimum Age
            </label>
            <input
              id="min-age"
              type="range"
              min={18}
              max={65}
              value={filters.minAge}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFilters((f) => ({
                  ...f,
                  minAge: v,
                  maxAge: Math.max(v, f.maxAge),
                }));
              }}
              className="w-full accent-[#D9385A]"
            />
          </div>
          <div>
            <label htmlFor="max-age" className="sr-only">
              Maximum Age
            </label>
            <input
              id="max-age"
              type="range"
              min={18}
              max={75}
              value={filters.maxAge}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFilters((f) => ({
                  ...f,
                  maxAge: v,
                  minAge: Math.min(v, f.minAge),
                }));
              }}
              className="w-full accent-[#D9385A]"
            />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="filter-location"
          className="block text-xs font-semibold text-[#6B6560] dark:text-[#9E9790]"
        >
          Location
        </label>
        <input
          id="filter-location"
          type="text"
          value={filters.location}
          onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
          placeholder="City or state..."
          className="w-full min-h-[42px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
        />
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-semibold text-[#6B6560] dark:text-[#9E9790]">
          Interest Filter
        </span>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_INTERESTS.map((item) => {
            const active = filters.interest === item;
            return (
              <button
                key={item || 'all'}
                type="button"
                onClick={() => setFilters((f) => ({ ...f, interest: item }))}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-[#D9385A] border-[#D9385A] text-white'
                    : 'bg-[#FAF9F7] dark:bg-[#0D0C0C] border-[#EAE6E1] dark:border-[#262322] text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE]'
                }`}
              >
                {item || 'All Interests'}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() =>
          setFilters({
            minAge: 18,
            maxAge: 55,
            location: '',
            interest: '',
            mode: 'browse',
          })
        }
        className="w-full min-h-[40px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-xs font-medium text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE] transition-colors"
      >
        Reset Filters
      </button>
    </div>
  );

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Discover
          </h1>
          <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
            Browse verified adults or shuffle randomly by location and interests
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadProfiles(filters)}
            className="min-h-[44px] px-4 rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-white dark:bg-[#161414] text-sm font-medium flex items-center gap-2 hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] transition-colors"
          >
            <RefreshCw size={15} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMobileFilters(true)}
            className="lg:hidden min-h-[44px] px-4 rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-white dark:bg-[#161414] text-sm font-medium flex items-center gap-2"
          >
            <SlidersHorizontal size={15} />
            <span>Filters</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Filters Column */}
        <aside className="hidden lg:block lg:col-span-3 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6">
          <h2 className="text-base font-semibold mb-4">Discovery Filters</h2>
          {filterControls}
        </aside>

        {/* Centerpiece Card Stack */}
        <section className="lg:col-span-6 flex flex-col items-center">
          {loading ? (
            <div className="w-full max-w-[440px] aspect-[3/4] rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center">
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
                Finding profiles...
              </p>
            </div>
          ) : !activeProfile ? (
            <div className="w-full max-w-[440px] rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-10 text-center space-y-4">
              <p className="font-display text-2xl font-semibold">
                You’ve seen everyone matching these filters
              </p>
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                Switch to Browse All mode or widen your age range and interest filters to explore more members.
              </p>
              <button
                type="button"
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    mode: 'browse',
                    location: '',
                    interest: '',
                    minAge: 18,
                    maxAge: 65,
                  }))
                }
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D9385A] text-white text-sm font-semibold hover:bg-[#BE2A4A] transition-colors"
              >
                Show All Profiles
              </button>
            </div>
          ) : (
            <div className="w-full max-w-[440px] space-y-4">
              <article className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] overflow-hidden shadow-sm">
                <div className="relative aspect-[3/4] bg-[#EFECE7] dark:bg-[#1E1B1B]">
                  <ProfilePhoto
                    src={activePhotos[photoIndex] || activeProfile.avatarUrl}
                    alt={`${activeProfile.name} profile photo`}
                    name={activeProfile.name}
                    className="w-full h-full object-cover"
                    iconSize={48}
                  />

                  {/* Photo indicator bars */}
                  {activePhotos.length > 1 && (
                    <div className="absolute top-3 inset-x-4 flex gap-1.5 z-10">
                      {activePhotos.map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            idx === photoIndex ? 'bg-white' : 'bg-white/40'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {activePhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCyclePhoto(-1)}
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-black/35 text-white flex items-center justify-center hover:bg-black/55 transition-colors"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCyclePhoto(1)}
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-black/35 text-white flex items-center justify-center hover:bg-black/55 transition-colors"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}

                  {/* Safety Report/Block trigger */}
                  <button
                    type="button"
                    onClick={() =>
                      setSafetyTarget({ id: activeProfile.id, name: activeProfile.name })
                    }
                    className="absolute top-5 right-4 min-h-[44px] min-w-[44px] rounded-full bg-black/45 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/65 transition-colors"
                    aria-label={`Report or block ${activeProfile.name}`}
                    title="Report or Block"
                  >
                    <Flag size={17} />
                  </button>

                  {/* Scrim overlay with primary details */}
                  <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="font-display text-3xl font-semibold tracking-tight">
                        {activeProfile.name}, {activeProfile.age}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/85">
                      <span>{activeProfile.gender}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} />
                        {activeProfile.location}
                      </span>
                      {activeProfile.isOnline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300 font-medium">Online now</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <UserCheck size={12} />
                        18+ Verified
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <p className="text-sm text-[#161412] dark:text-[#F5F2EE] leading-relaxed">
                    {activeProfile.bio || 'No bio added yet.'}
                  </p>
                  {activeProfile.interests.length > 0 && (
                    <p className="text-xs text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                      <span className="font-semibold text-[#161412] dark:text-[#F5F2EE]">
                        Interests:{' '}
                      </span>
                      {activeProfile.interests.join(' · ')}
                    </p>
                  )}
                </div>
              </article>

              {/* Thumb-friendly Pass / Like Action Bar */}
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  disabled={acting}
                  onClick={() => handleAction('pass')}
                  className="min-h-[54px] rounded-2xl border border-[#EAE6E1] dark:border-[#262322] bg-white dark:bg-[#161414] hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] text-[#6B6560] dark:text-[#9E9790] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <X size={20} />
                  <span>Pass</span>
                </button>
                <button
                  type="button"
                  disabled={acting}
                  onClick={() => handleAction('like')}
                  className="min-h-[54px] rounded-2xl bg-gradient-to-r from-[#D9385A] to-[#EA580C] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50 shadow-sm"
                >
                  <Heart size={20} />
                  <span>Like</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Matches Sidebar */}
        <aside className="lg:col-span-3 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Mutual Matches</h2>
            <span className="text-xs font-mono-tabular text-[#6B6560] dark:text-[#9E9790]">
              {matches.length}
            </span>
          </div>
          {matches.length === 0 ? (
            <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
              When someone likes you back, your match appears here for private chat.
            </p>
          ) : (
            <div className="divide-y divide-[#EAE6E1] dark:divide-[#262322]">
              {matches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenChat(m.id)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[#EAE6E1] dark:border-[#262322]">
                      <ProfilePhoto
                        src={m.otherUser.avatarUrl}
                        alt={m.otherUser.name}
                        name={m.otherUser.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {m.otherUser.name}, {m.otherUser.age}
                      </p>
                      <p className="text-xs text-[#6B6560] dark:text-[#9E9790] truncate">
                        {m.otherUser.isOnline ? 'Online · ' : ''}
                        {m.otherUser.location}
                      </p>
                    </div>
                  </div>
                  <MessageCircle size={16} className="text-[#D9385A] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Filters Bottom Sheet */}
      {showMobileFilters && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full rounded-t-3xl bg-white dark:bg-[#161414] border-t border-[#EAE6E1] dark:border-[#262322] p-6 max-h-[85vh] overflow-y-auto space-y-5">
            <div className="w-10 h-1.5 bg-[#D6CFC7] dark:bg-[#363130] rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Discovery Filters</h2>
              <button
                type="button"
                onClick={() => setShowMobileFilters(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                aria-label="Close filters"
              >
                <X size={20} />
              </button>
            </div>
            {filterControls}
            <button
              type="button"
              onClick={() => setShowMobileFilters(false)}
              className="w-full min-h-[48px] rounded-xl bg-[#D9385A] text-white font-semibold text-sm"
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}

      {/* Match Celebration Modal */}
      {matchPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-7 text-center space-y-5 shadow-2xl animate-settle">
            <div className="w-24 h-24 rounded-full overflow-hidden mx-auto border-2 border-[#D9385A]">
              <ProfilePhoto
                src={matchPopup.user.avatarUrl}
                alt={matchPopup.user.name}
                name={matchPopup.user.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#D9385A]">Mutual Match</p>
              <h2 className="font-display text-3xl font-semibold">
                You matched with {matchPopup.user.name}
              </h2>
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
                Start a private conversation or keep exploring profiles.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const id = matchPopup.matchId;
                  setMatchPopup(null);
                  onOpenChat(id);
                }}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#D9385A] to-[#EA580C] text-white text-sm font-semibold"
              >
                Send a Message
              </button>
              <button
                type="button"
                onClick={() => setMatchPopup(null)}
                className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-sm font-medium"
              >
                Keep Discovering
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safety Modal */}
      {safetyTarget && (
        <SafetyModal
          targetUserId={safetyTarget.id}
          targetName={safetyTarget.name}
          context="discover"
          onClose={() => setSafetyTarget(null)}
          onCompleted={(action) => {
            if (action === 'blocked') {
              setProfiles((prev) => prev.filter((p) => p.id !== safetyTarget.id));
              onMatchCreated();
            }
            setSafetyTarget(null);
          }}
        />
      )}
    </div>
  );
}
