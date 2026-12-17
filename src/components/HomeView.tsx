import {
  ArrowRight,
  Compass,
  MessageCircle,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  ExternalServiceReadiness,
  MatchSummary,
  NavSection,
  PublicProfile,
  UserAccount,
} from '../types/app';
import { ProfilePhoto } from './ProfilePhoto';

interface HomeViewProps {
  user: UserAccount;
  matches: MatchSummary[];
  featuredProfiles: PublicProfile[];
  onlineCount: number;
  readiness: ExternalServiceReadiness | null;
  onNavigate: (section: NavSection, matchId?: string) => void;
}

export function HomeView({
  user,
  matches,
  featuredProfiles,
  onlineCount,
  readiness,
  onNavigate,
}: HomeViewProps) {
  const unreadTotal = matches.reduce((sum, m) => sum + m.unreadCount, 0);

  return (
    <div className="space-y-10 animate-settle">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-7 sm:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-[#6B6560] dark:text-[#9E9790]">
              <UserCheck size={16} className="text-[#D9385A]" />
              <span>Welcome back, {user.name}</span>
              <span aria-hidden="true">·</span>
              <span>{user.location}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight leading-[1.12] text-balance">
              Discover people nearby or jump into a live random conversation.
            </h1>
            <p className="text-base text-[#6B6560] dark:text-[#9E9790] leading-relaxed max-w-xl">
              Browse curated adult profiles with shared interests, match mutually, or connect instantly in moderated real-time text rooms.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#D9385A] to-[#EA580C] text-white text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <Compass size={18} />
              <span>Explore Discover</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('random-chat')}
              className="min-h-[48px] px-5 py-3 rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Radio size={18} className="text-[#D9385A]" />
              <span>Start Random Chat</span>
            </button>
          </div>
        </div>

        {/* Clean 3-stat & Readiness summary */}
        <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-7 sm:p-8 flex flex-col justify-between gap-6">
          <div className="grid grid-cols-3 gap-4 pb-6 border-b border-[#EAE6E1] dark:border-[#262322]">
            <div>
              <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">Matches</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {matches.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">Unread</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {unreadTotal}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">Live Sessions</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {Math.max(1, onlineCount)}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Recent Conversations</h2>
              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="text-xs font-medium text-[#D9385A] hover:underline flex items-center gap-1"
              >
                <span>View all</span>
                <ArrowRight size={13} />
              </button>
            </div>

            {matches.length === 0 ? (
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790] py-3">
                No matches yet. Like profiles in Discover to start private messaging.
              </p>
            ) : (
              <div className="divide-y divide-[#EAE6E1] dark:divide-[#262322]">
                {matches.slice(0, 3).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavigate('messages', m.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-[#EAE6E1] dark:border-[#262322]">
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
                          {m.lastMessage?.text || 'Matched — say hello'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs text-[#6B6560] dark:text-[#9E9790]">
                      {m.unreadCount > 0 && (
                        <span className="font-semibold text-[#D9385A] tabular-nums">
                          {m.unreadCount} new
                        </span>
                      )}
                      <MessageCircle size={16} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#EAE6E1] dark:border-[#262322] flex items-center justify-between gap-4 text-xs text-[#6B6560] dark:text-[#9E9790]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[#D9385A]" />
              {readiness?.aiModerationConfigured
                ? 'Deterministic + AI Safety Moderation'
                : 'Active Safety Filters'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="font-medium text-[#161412] dark:text-[#F5F2EE] hover:underline whitespace-nowrap"
            >
              Service Config
            </button>
          </div>
        </div>
      </section>

      {/* Featured Profiles Row */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              Members active in Discover
            </h2>
            <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
              Verified 18+ profiles open to connecting today
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-sm font-medium hover:bg-white dark:hover:bg-[#161414] transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <span>Open Discover</span>
            <ArrowRight size={15} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {featuredProfiles.slice(0, 4).map((profile) => (
            <button
              key={profile.id}
              type="button"
              onClick={() => onNavigate('discover')}
              className="group relative aspect-[3/4] rounded-3xl overflow-hidden border border-[#EAE6E1] dark:border-[#262322] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9385A]"
            >
              <ProfilePhoto
                src={profile.avatarUrl}
                alt={`${profile.name} portrait`}
                name={profile.name}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xl font-semibold truncate">
                    {profile.name}, {profile.age}
                  </p>
                </div>
                <p className="text-xs text-white/80 truncate">
                  {profile.location}
                  {profile.isOnline ? ' · Online' : ''}
                </p>
                <p className="text-xs text-white/75 truncate">
                  {profile.interests.slice(0, 3).join(' · ')}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
