import { useEffect, useRef, useState } from 'react';
import {
  Flag,
  PhoneOff,
  Radio,
  Send,
  ShieldBan,
  SkipForward,
  UserCheck,
} from 'lucide-react';
import type { PublicProfile, RandomChatMessage, UserAccount } from '../types/app';
import { ProfilePhoto } from './ProfilePhoto';
import { SafetyModal } from './SafetyModal';

export interface RandomChatState {
  status: 'idle' | 'queued' | 'connected' | 'ended';
  roomId: string | null;
  partner: PublicProfile | null;
  messages: RandomChatMessage[];
  partnerTyping: boolean;
  endedReason: string | null;
  moderationError: string | null;
  queueLength: number;
}

interface RandomChatViewProps {
  user: UserAccount;
  onlineCount: number;
  wsConnected: boolean;
  randomState: RandomChatState;
  onJoinQueue: () => void;
  onNextPerson: () => void;
  onEndChat: () => void;
  onSendMessage: (text: string) => void;
  onSendTyping: (isTyping: boolean) => void;
  onGoToSettings: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function RandomChatView({
  user,
  onlineCount,
  wsConnected,
  randomState,
  onJoinQueue,
  onNextPerson,
  onEndChat,
  onSendMessage,
  onSendTyping,
  onGoToSettings,
}: RandomChatViewProps) {
  const [draft, setDraft] = useState('');
  const [safetyModal, setSafetyModal] = useState<{
    id: string;
    name: string;
    mode: 'report' | 'block';
  } | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [randomState.messages.length, randomState.partnerTyping]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  function handleDraftChange(value: string) {
    setDraft(value);
    if (randomState.status !== 'connected') return;
    onSendTyping(value.trim().length > 0);
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      onSendTyping(false);
    }, 1500);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || randomState.status !== 'connected') return;
    onSendMessage(text);
    onSendTyping(false);
    setDraft('');
  }

  const randomDisabledByPrivacy = !user.privacy.allowRandomChat;

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Random Chat
          </h1>
          <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
            Real-time moderated 1-on-1 conversations with verified 18+ members online
          </p>
        </div>

        <div className="text-xs text-[#6B6560] dark:text-[#9E9790] flex items-center gap-2">
          <span>{wsConnected ? 'Live server connected' : 'Reconnecting...'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{onlineCount} active online</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Main Random Chat Workspace */}
        <section className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] flex flex-col min-h-[540px] max-h-[72vh] overflow-hidden">
          {randomDisabledByPrivacy ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <p className="font-display text-2xl font-semibold">
                Random Chat is paused in your privacy settings
              </p>
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790] max-w-md">
                Enable “Allow Random Chat matching” in Settings whenever you are ready to connect with new people.
              </p>
              <button
                type="button"
                onClick={onGoToSettings}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D9385A] text-white text-sm font-semibold"
              >
                Open Privacy Settings
              </button>
            </div>
          ) : randomState.status === 'idle' || randomState.status === 'ended' ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-[#D9385A]/10 text-[#D9385A] flex items-center justify-center">
                <Radio size={28} />
              </div>
              <div className="space-y-2 max-w-md">
                <h2 className="font-display text-2xl font-semibold">
                  {randomState.status === 'ended'
                    ? randomState.endedReason || 'Conversation ended'
                    : 'Ready to meet someone new?'}
                </h2>
                <p className="text-sm text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                  You will be paired in real time with another online 18+ verified member. You can skip to the next person or end the chat anytime.
                </p>
              </div>
              <button
                type="button"
                disabled={!wsConnected}
                onClick={onJoinQueue}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#D9385A] to-[#EA580C] text-white text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                <Radio size={18} />
                <span>
                  {randomState.status === 'ended'
                    ? 'Find Next Person'
                    : 'Find Someone Online'}
                </span>
              </button>
            </div>
          ) : randomState.status === 'queued' ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-5">
              <div className="w-14 h-14 rounded-full border-2 border-[#D9385A] border-t-transparent animate-spin" />
              <div className="space-y-2 max-w-md">
                <h2 className="font-display text-2xl font-semibold">
                  Searching for an available member...
                </h2>
                <p className="text-sm text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                  You are live in the Random Chat matchmaking queue. To test two-way real-time pairing right now, open this app in a second browser window or private tab and sign in as a Sandbox Member.
                </p>
              </div>
              <button
                type="button"
                onClick={onEndChat}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-sm font-medium hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] transition-colors"
              >
                Cancel Search
              </button>
            </div>
          ) : (
            <>
              {/* Connected Partner Header */}
              <div className="px-5 py-3.5 border-b border-[#EAE6E1] dark:border-[#262322] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-[#EAE6E1] dark:border-[#262322]">
                    <ProfilePhoto
                      src={randomState.partner?.avatarUrl}
                      alt={randomState.partner?.name || 'Chat partner'}
                      name={randomState.partner?.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm truncate">
                        {randomState.partner?.name}, {randomState.partner?.age}
                      </p>
                      <UserCheck size={14} className="text-[#D9385A] shrink-0" />
                    </div>
                    <p className="text-xs text-[#6B6560] dark:text-[#9E9790] truncate">
                      {randomState.partner?.isOnline ? 'Online · ' : ''}
                      {randomState.partner?.location}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onNextPerson}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#FAF9F7] dark:bg-[#0D0C0C] border border-[#EAE6E1] dark:border-[#262322] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] transition-colors"
                  >
                    <SkipForward size={14} />
                    <span>Next Person</span>
                  </button>
                  <button
                    type="button"
                    onClick={onEndChat}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-xs font-semibold text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE] flex items-center gap-1.5 transition-colors"
                  >
                    <PhoneOff size={14} />
                    <span>End</span>
                  </button>
                  {randomState.partner && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSafetyModal({
                            id: randomState.partner!.id,
                            name: randomState.partner!.name,
                            mode: 'block',
                          })
                        }
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center text-[#6B6560] hover:text-[#D9385A] transition-colors"
                        aria-label="Block person"
                        title="Block"
                      >
                        <ShieldBan size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSafetyModal({
                            id: randomState.partner!.id,
                            name: randomState.partner!.name,
                            mode: 'report',
                          })
                        }
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center text-[#6B6560] hover:text-[#D9385A] transition-colors"
                        aria-label="Report person"
                        title="Report"
                      >
                        <Flag size={15} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                <div className="text-center text-xs text-[#6B6560] dark:text-[#9E9790] py-2">
                  Connected with {randomState.partner?.name}. Keep conversations respectful and safe.
                </div>

                {randomState.messages.map((m) => {
                  const mine = m.senderId === user.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-[#D9385A] text-white rounded-br-sm'
                            : 'bg-[#F4F1ED] dark:bg-[#211E1E] text-[#161412] dark:text-[#F5F2EE] rounded-bl-sm'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="mt-1 text-[11px] font-mono-tabular text-[#6B6560] dark:text-[#9E9790]">
                        {formatTime(m.createdAt)}
                      </span>
                    </div>
                  );
                })}

                {randomState.partnerTyping && (
                  <p className="text-xs text-[#6B6560] dark:text-[#9E9790] italic">
                    {randomState.partner?.name} is typing...
                  </p>
                )}
                <div ref={listEndRef} />
              </div>

              {randomState.moderationError && (
                <div className="mx-5 mb-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
                  {randomState.moderationError}
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSubmit}
                className="p-4 border-t border-[#EAE6E1] dark:border-[#262322] flex items-center gap-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  maxLength={1500}
                  placeholder="Write a message..."
                  className="flex-1 min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="min-h-[44px] px-5 rounded-xl bg-[#D9385A] hover:bg-[#BE2A4A] text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-45"
                >
                  <Send size={16} />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>

        {/* Partner Info & Safety Rules Column */}
        <aside className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 space-y-6">
          {randomState.status === 'connected' && randomState.partner ? (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">About {randomState.partner.name}</h2>
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                {randomState.partner.bio || 'No bio provided.'}
              </p>
              {randomState.partner.interests.length > 0 && (
                <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">
                  <span className="font-semibold text-[#161412] dark:text-[#F5F2EE]">
                    Interests:{' '}
                  </span>
                  {randomState.partner.interests.join(' · ')}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <h2 className="text-base font-semibold">How Random Chat Works</h2>
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                Random Chat connects two online 18+ members instantaneously over encrypted WebSockets. Messages are ephemeral and moderated in real time against scams and harassment.
              </p>
            </div>
          )}

          <div className="pt-5 border-t border-[#EAE6E1] dark:border-[#262322] space-y-2.5 text-xs text-[#6B6560] dark:text-[#9E9790]">
            <p className="font-semibold text-[#161412] dark:text-[#F5F2EE]">
              Community Safety Standards
            </p>
            <p>Never share financial details, private addresses, or external payment links.</p>
            <p>Use Block or Report anytime — blocked users can never pair with you again.</p>
          </div>
        </aside>
      </div>

      {safetyModal && (
        <SafetyModal
          targetUserId={safetyModal.id}
          targetName={safetyModal.name}
          context="random_chat"
          initialMode={safetyModal.mode}
          onClose={() => setSafetyModal(null)}
          onCompleted={() => {
            setSafetyModal(null);
            onEndChat();
          }}
        />
      )}
    </div>
  );
}
