import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Flag,
  ImagePlus,
  Images,
  Send,
  ShieldBan,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { MatchSummary, PrivateMessage, UserAccount } from '../types/app';
import { ProfilePhoto } from './ProfilePhoto';
import { SafetyModal } from './SafetyModal';

interface MessagesViewProps {
  user: UserAccount;
  matches: MatchSummary[];
  selectedMatchId: string | null;
  messagesByMatch: Record<string, PrivateMessage[]>;
  typingByMatch: Record<string, boolean>;
  onSelectMatch: (matchId: string | null) => void;
  onMessagesLoaded: (matchId: string, messages: PrivateMessage[]) => void;
  onMessageSent: (message: PrivateMessage) => void;
  onMarkRead: (matchId: string) => void;
  onSendTyping: (matchId: string, isTyping: boolean) => void;
  onMatchRemoved: () => void;
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MessagesView({
  user,
  matches,
  selectedMatchId,
  messagesByMatch,
  typingByMatch,
  onSelectMatch,
  onMessagesLoaded,
  onMessageSent,
  onMarkRead,
  onSendTyping,
  onMatchRemoved,
}: MessagesViewProps) {
  const [draft, setDraft] = useState('');
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safetyModal, setSafetyModal] = useState<{
    id: string;
    name: string;
    mode: 'report' | 'block';
  } | null>(null);

  const typingTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeMatch = matches.find((m) => m.id === selectedMatchId) || null;
  const activeMessages = activeMatch ? messagesByMatch[activeMatch.id] || [] : [];
  const partnerTyping = activeMatch ? Boolean(typingByMatch[activeMatch.id]) : false;

  useEffect(() => {
    if (!selectedMatchId && matches.length > 0 && window.innerWidth >= 1024) {
      onSelectMatch(matches[0].id);
    }
  }, [matches, selectedMatchId, onSelectMatch]);

  useEffect(() => {
    if (!selectedMatchId) return;
    let cancelled = false;
    setLoadingThread(true);
    setError(null);
    api
      .getMessages(selectedMatchId)
      .then((res) => {
        if (cancelled) return;
        onMessagesLoaded(selectedMatchId, res.messages);
        onMarkRead(selectedMatchId);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load messages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingThread(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMatchId, onMessagesLoaded, onMarkRead]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, partnerTyping]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  function handleDraftChange(val: string) {
    setDraft(val);
    if (!activeMatch) return;
    onSendTyping(activeMatch.id, val.trim().length > 0);
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      onSendTyping(activeMatch.id, false);
    }, 1500);
  }

  async function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMatch || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.sendMessage(activeMatch.id, { text: draft.trim() });
      onMessageSent(res.message);
      onSendTyping(activeMatch.id, false);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  }

  async function handleSendImageUrl(imageUrl: string) {
    if (!activeMatch || sending) return;
    setSending(true);
    setError(null);
    setShowPhotoPicker(false);
    try {
      const res = await api.sendMessage(activeMatch.id, {
        text: draft.trim(),
        imageUrl,
      });
      onMessageSent(res.message);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send image.');
    } finally {
      setSending(false);
    }
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeMatch) return;
    setUploadingImage(true);
    setError(null);
    try {
      const uploadRes = await api.uploadChatImage(activeMatch.id, file);
      const msgRes = await api.sendMessage(activeMatch.id, {
        text: draft.trim(),
        imageUrl: uploadRes.imageUrl,
      });
      onMessageSent(msgRes.message);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  }

  return (
    <div className="space-y-4 animate-settle">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          Messages
        </h1>
        <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
          One-to-one private chats with read receipts, timestamps, and approved image sharing
        </p>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px] max-h-[74vh]">
        {/* Left: Conversation List */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#EAE6E1] dark:border-[#262322] overflow-y-auto ${
            activeMatch ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="px-5 py-4 border-b border-[#EAE6E1] dark:border-[#262322] flex items-center justify-between">
            <h2 className="text-sm font-semibold">Conversations</h2>
            <span className="text-xs font-mono-tabular text-[#6B6560] dark:text-[#9E9790]">
              {matches.length}
            </span>
          </div>

          {matches.length === 0 ? (
            <div className="p-6 text-sm text-[#6B6560] dark:text-[#9E9790]">
              No matches yet. Like profiles in Discover to unlock private messaging.
            </div>
          ) : (
            <div className="divide-y divide-[#EAE6E1] dark:divide-[#262322]">
              {matches.map((m) => {
                const selected = m.id === activeMatch?.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatch(m.id)}
                    className={`w-full px-5 py-4 flex items-center gap-3 text-left transition-colors ${
                      selected
                        ? 'bg-[#FAF9F7] dark:bg-[#211E1E]'
                        : 'hover:bg-[#FAF9F7]/70 dark:hover:bg-[#1C1919]'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 border border-[#EAE6E1] dark:border-[#262322]">
                      <ProfilePhoto
                        src={m.otherUser.avatarUrl}
                        alt={m.otherUser.name}
                        name={m.otherUser.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold truncate">
                          {m.otherUser.name}, {m.otherUser.age}
                        </p>
                        {m.lastMessage && (
                          <span className="text-[11px] font-mono-tabular text-[#6B6560] dark:text-[#9E9790] shrink-0">
                            {formatTimestamp(m.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-[#6B6560] dark:text-[#9E9790] truncate">
                          {typingByMatch[m.id]
                            ? 'Typing...'
                            : m.lastMessage?.text ||
                              (m.lastMessage?.imageUrl
                                ? 'Shared a photo'
                                : 'Matched — start chatting')}
                        </p>
                        {m.unreadCount > 0 && (
                          <span className="text-[11px] font-semibold text-[#D9385A] shrink-0 tabular-nums">
                            {m.unreadCount} new
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Active Conversation */}
        <section
          className={`lg:col-span-8 flex flex-col min-h-0 ${
            activeMatch ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeMatch ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
                Select a match on the left to view your conversation history.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-5 py-3.5 border-b border-[#EAE6E1] dark:border-[#262322] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectMatch(null)}
                    className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl"
                    aria-label="Back to matches"
                  >
                    <ArrowLeft size={20} />
                  </button>
                  <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[#EAE6E1] dark:border-[#262322]">
                    <ProfilePhoto
                      src={activeMatch.otherUser.avatarUrl}
                      alt={activeMatch.otherUser.name}
                      name={activeMatch.otherUser.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {activeMatch.otherUser.name}, {activeMatch.otherUser.age}
                    </p>
                    <p className="text-xs text-[#6B6560] dark:text-[#9E9790] truncate">
                      {partnerTyping
                        ? 'Typing...'
                        : activeMatch.otherUser.isOnline
                          ? `Online · ${activeMatch.otherUser.location}`
                          : activeMatch.otherUser.location}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSafetyModal({
                        id: activeMatch.otherUser.id,
                        name: activeMatch.otherUser.name,
                        mode: 'block',
                      })
                    }
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center text-[#6B6560] hover:text-[#D9385A] transition-colors"
                    aria-label="Block user"
                    title="Block"
                  >
                    <ShieldBan size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSafetyModal({
                        id: activeMatch.otherUser.id,
                        name: activeMatch.otherUser.name,
                        mode: 'report',
                      })
                    }
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center text-[#6B6560] hover:text-[#D9385A] transition-colors"
                    aria-label="Report user"
                    title="Report"
                  >
                    <Flag size={16} />
                  </button>
                </div>
              </div>

              {/* Message History */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {loadingThread ? (
                  <p className="text-sm text-[#6B6560] dark:text-[#9E9790] text-center py-6">
                    Loading conversation...
                  </p>
                ) : activeMessages.length === 0 ? (
                  <p className="text-sm text-[#6B6560] dark:text-[#9E9790] text-center py-6">
                    You matched with {activeMatch.otherUser.name}. Send a message or share a photo to begin.
                  </p>
                ) : (
                  activeMessages.map((msg) => {
                    const mine = msg.senderId === user.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl overflow-hidden ${
                            mine
                              ? 'bg-[#D9385A] text-white rounded-br-sm'
                              : 'bg-[#F4F1ED] dark:bg-[#211E1E] text-[#161412] dark:text-[#F5F2EE] rounded-bl-sm'
                          }`}
                        >
                          {msg.imageUrl && (
                            <div className="max-w-[260px]">
                              <img
                                src={msg.imageUrl}
                                alt="Shared attachment"
                                referrerPolicy="no-referrer"
                                className="w-full max-h-[280px] object-cover"
                              />
                            </div>
                          )}
                          {msg.text && (
                            <p className="px-4 py-2.5 text-sm leading-relaxed">
                              {msg.text}
                            </p>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#6B6560] dark:text-[#9E9790]">
                          <span>{formatTimestamp(msg.createdAt)}</span>
                          {mine && (
                            <>
                              <span aria-hidden="true">·</span>
                              {msg.readAt ? (
                                <span className="inline-flex items-center gap-0.5 text-[#D9385A]">
                                  <CheckCheck size={13} />
                                  Read
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5">
                                  <Check size={13} />
                                  Sent
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {partnerTyping && (
                  <p className="text-xs text-[#6B6560] dark:text-[#9E9790] italic">
                    {activeMatch.otherUser.name} is typing...
                  </p>
                )}
                <div ref={bottomRef} />
              </div>

              {error && (
                <div className="mx-5 mb-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {/* Share Profile Photo Drawer */}
              {showPhotoPicker && (
                <div className="mx-4 mb-2 p-3 rounded-2xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      Share one of your profile photos
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPhotoPicker(false)}
                      className="text-[#6B6560]"
                      aria-label="Close photo picker"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  {user.photos.length === 0 ? (
                    <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">
                      Upload profile photos in My Profile or upload a new photo using the image button below.
                    </p>
                  ) : (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {user.photos.map((photo) => (
                        <button
                          key={photo}
                          type="button"
                          onClick={() => handleSendImageUrl(photo)}
                          className="w-16 h-20 rounded-xl overflow-hidden border border-[#EAE6E1] dark:border-[#262322] shrink-0 hover:ring-2 hover:ring-[#D9385A]"
                        >
                          <img
                            src={photo}
                            alt="Profile option"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={handleSendText}
                className="p-4 border-t border-[#EAE6E1] dark:border-[#262322] flex items-center gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleUploadImage}
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE] transition-colors"
                  title="Upload & send approved image"
                  aria-label="Upload image"
                >
                  <ImagePlus size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowPhotoPicker((v) => !v)}
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] flex items-center justify-center text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE] transition-colors"
                  title="Share from your profile photos"
                  aria-label="Share profile photo"
                >
                  <Images size={18} />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  maxLength={2000}
                  placeholder={uploadingImage ? 'Uploading image...' : 'Write a message...'}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="min-h-[44px] px-5 rounded-xl bg-[#D9385A] hover:bg-[#BE2A4A] text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-45"
                >
                  <Send size={16} />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {safetyModal && (
        <SafetyModal
          targetUserId={safetyModal.id}
          targetName={safetyModal.name}
          context="private_message"
          initialMode={safetyModal.mode}
          onClose={() => setSafetyModal(null)}
          onCompleted={(action) => {
            setSafetyModal(null);
            if (action === 'blocked') {
              onSelectMatch(null);
              onMatchRemoved();
            }
          }}
        />
      )}
    </div>
  );
}
