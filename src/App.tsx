import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Home,
  MessageCircle,
  Radio,
  Settings,
  User,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { DiscoverView } from './components/DiscoverView';
import { HomeView } from './components/HomeView';
import { MessagesView } from './components/MessagesView';
import { ProfileView } from './components/ProfileView';
import { RandomChatView, type RandomChatState } from './components/RandomChatView';
import { SettingsView } from './components/SettingsView';
import { api, getAuthToken, setAuthToken } from './lib/api';
import type {
  ExternalServiceReadiness,
  MatchSummary,
  NavSection,
  PrivateMessage,
  PublicProfile,
  RandomChatMessage,
  UserAccount,
} from './types/app';

const INITIAL_RANDOM_STATE: RandomChatState = {
  status: 'idle',
  roomId: null,
  partner: null,
  messages: [],
  partnerTyping: false,
  endedReason: null,
  moderationError: null,
  queueLength: 0,
};

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('velour_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'dark';
  });

  const [user, setUser] = useState<UserAccount | null>(null);
  const [readiness, setReadiness] = useState<ExternalServiceReadiness | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [featuredProfiles, setFeaturedProfiles] = useState<PublicProfile[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [messagesByMatch, setMessagesByMatch] = useState<
    Record<string, PrivateMessage[]>
  >({});
  const [typingByMatch, setTypingByMatch] = useState<Record<string, boolean>>({});
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [randomState, setRandomState] = useState<RandomChatState>(INITIAL_RANDOM_STATE);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeSectionRef = useRef<NavSection>(activeSection);
  const selectedMatchRef = useRef<string | null>(selectedMatchId);

  useEffect(() => {
    activeSectionRef.current = activeSection;
  }, [activeSection]);

  useEffect(() => {
    selectedMatchRef.current = selectedMatchId;
  }, [selectedMatchId]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('velour_theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    api
      .getReadiness()
      .then(setReadiness)
      .catch(() => {
        // Ignore readiness fetch error on cold boot
      });
  }, []);

  const refreshMatches = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await api.getMatches();
      setMatches(res.matches);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const refreshFeatured = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await api.getDiscover({
        minAge: 18,
        maxAge: 65,
        location: '',
        interest: '',
        mode: 'browse',
      });
      setFeaturedProfiles(res.profiles);
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshMatches();
    refreshFeatured();
  }, [user?.id, refreshMatches, refreshFeatured]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // Real-time WebSocket lifecycle
  useEffect(() => {
    const token = getAuthToken();
    if (!user || !token) return;
    const currentUserId = user.id;

    let disposed = false;

    function connect() {
      if (disposed) return;
      const activeToken = getAuthToken();
      if (!activeToken) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: activeToken }));
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = data.type;

        if (type === 'auth:ok') {
          setWsConnected(true);
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          return;
        }

        if (type === 'presence:update') {
          const targetId = data.userId as string;
          const isOnline = Boolean(data.isOnline);
          setMatches((prev) =>
            prev.map((m) =>
              m.otherUser.id === targetId
                ? { ...m, otherUser: { ...m.otherUser, isOnline } }
                : m,
            ),
          );
          setFeaturedProfiles((prev) =>
            prev.map((p) => (p.id === targetId ? { ...p, isOnline } : p)),
          );
          return;
        }

        if (type === 'match:created') {
          refreshMatches();
          return;
        }

        if (type === 'dm:message') {
          const msg = data.message as PrivateMessage;
          setMessagesByMatch((prev) => {
            const list = prev[msg.matchId] || [];
            if (list.some((item) => item.id === msg.id)) return prev;
            return { ...prev, [msg.matchId]: [...list, msg] };
          });
          if (
            activeSectionRef.current === 'messages' &&
            selectedMatchRef.current === msg.matchId &&
            msg.recipientId === currentUserId
          ) {
            api.markRead(msg.matchId).catch(() => {});
          }
          refreshMatches();
          return;
        }

        if (type === 'dm:typing') {
          const matchId = data.matchId as string;
          const isTyping = Boolean(data.isTyping);
          setTypingByMatch((prev) => ({ ...prev, [matchId]: isTyping }));
          return;
        }

        if (type === 'dm:read') {
          const matchId = data.matchId as string;
          const ids = Array.isArray(data.messageIds)
            ? (data.messageIds as string[])
            : [];
          const readAt = (data.readAt as string) || new Date().toISOString();
          setMessagesByMatch((prev) => {
            const list = prev[matchId];
            if (!list) return prev;
            return {
              ...prev,
              [matchId]: list.map((m) =>
                ids.includes(m.id) ? { ...m, readAt } : m,
              ),
            };
          });
          return;
        }

        if (type === 'random:queued') {
          setRandomState({
            status: 'queued',
            roomId: null,
            partner: null,
            messages: [],
            partnerTyping: false,
            endedReason: null,
            moderationError: null,
            queueLength: typeof data.queueLength === 'number' ? data.queueLength : 1,
          });
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          return;
        }

        if (type === 'random:matched') {
          setRandomState({
            status: 'connected',
            roomId: data.roomId as string,
            partner: data.partner as PublicProfile,
            messages: [],
            partnerTyping: false,
            endedReason: null,
            moderationError: null,
            queueLength: 0,
          });
          return;
        }

        if (type === 'random:message') {
          const msg = data.message as RandomChatMessage;
          setRandomState((prev) => {
            if (prev.roomId !== msg.roomId) return prev;
            if (prev.messages.some((m) => m.id === msg.id)) return prev;
            return {
              ...prev,
              moderationError: null,
              messages: [...prev.messages, msg],
            };
          });
          return;
        }

        if (type === 'random:typing') {
          setRandomState((prev) =>
            prev.roomId === data.roomId
              ? { ...prev, partnerTyping: Boolean(data.isTyping) }
              : prev,
          );
          return;
        }

        if (type === 'random:ended') {
          const reason = data.reason as string;
          const label =
            reason === 'partner_next'
              ? 'Your chat partner moved on to someone new.'
              : reason === 'blocked'
                ? 'Chat ended due to safety action.'
                : 'Your chat partner left the conversation.';
          setRandomState((prev) => ({
            ...prev,
            status: 'ended',
            roomId: null,
            partnerTyping: false,
            endedReason: label,
          }));
          return;
        }

        if (type === 'random:left') {
          setRandomState(INITIAL_RANDOM_STATE);
          return;
        }

        if (type === 'random:error') {
          setRandomState((prev) => ({
            ...prev,
            status: 'ended',
            endedReason: (data.message as string) || 'Unable to join Random Chat.',
          }));
          return;
        }

        if (type === 'moderation:blocked') {
          setRandomState((prev) => ({
            ...prev,
            moderationError:
              (data.reason as string) ||
              'Message blocked by automated safety moderation.',
          }));
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user?.id, refreshMatches]);

  function handleAuthenticated(token: string, nextUser: UserAccount) {
    setAuthToken(token);
    setUser(nextUser);
    setActiveSection('home');
  }

  function handleLogout() {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setAuthToken(null);
    setUser(null);
    setMatches([]);
    setMessagesByMatch({});
    setSelectedMatchId(null);
    setRandomState(INITIAL_RANDOM_STATE);
  }

  const handleNavigate = useCallback(
    (section: NavSection, matchId?: string) => {
      setActiveSection(section);
      if (matchId) {
        setSelectedMatchId(matchId);
      }
    },
    [],
  );

  const handleMessagesLoaded = useCallback(
    (matchId: string, messages: PrivateMessage[]) => {
      setMessagesByMatch((prev) => ({ ...prev, [matchId]: messages }));
    },
    [],
  );

  const handleMessageSent = useCallback(
    (message: PrivateMessage) => {
      setMessagesByMatch((prev) => {
        const list = prev[message.matchId] || [];
        if (list.some((item) => item.id === message.id)) return prev;
        return { ...prev, [message.matchId]: [...list, message] };
      });
      refreshMatches();
    },
    [refreshMatches],
  );

  const handleMarkRead = useCallback(
    (matchId: string) => {
      api
        .markRead(matchId)
        .then(() => {
          setMatches((prev) =>
            prev.map((m) => (m.id === matchId ? { ...m, unreadCount: 0 } : m)),
          );
        })
        .catch(() => {});
    },
    [],
  );

  const handleSendDmTyping = useCallback(
    (matchId: string, isTyping: boolean) => {
      sendWs({ type: 'dm:typing', matchId, isTyping });
    },
    [sendWs],
  );

  if (!user) {
    return (
      <AuthGate
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        readiness={readiness}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const unreadTotal = matches.reduce((sum, m) => sum + m.unreadCount, 0);

  const navItems: { id: NavSection; label: string; shortLabel: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
    { id: 'discover', label: 'Discover', shortLabel: 'Discover', icon: Compass },
    { id: 'random-chat', label: 'Random Chat', shortLabel: 'Random', icon: Radio },
    {
      id: 'messages',
      label: unreadTotal > 0 ? `Messages (${unreadTotal})` : 'Messages',
      shortLabel: unreadTotal > 0 ? `Chat (${unreadTotal})` : 'Messages',
      icon: MessageCircle,
    },
    { id: 'profile', label: 'My Profile', shortLabel: 'Profile', icon: User },
  ];

  const activeTitleMap: Record<NavSection, string> = {
    home: 'Home',
    discover: 'Discover',
    'random-chat': 'Random Chat',
    messages: 'Messages',
    profile: 'My Profile',
    settings: 'Settings',
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] dark:bg-[#0D0C0C] text-[#161412] dark:text-[#F5F2EE] pb-20 md:pb-0">
      {/* Desktop Top Bar (Strict 3-zone contract) */}
      <header className="hidden md:flex items-center justify-between gap-8 px-6 lg:px-10 py-3.5 border-b border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7]/90 dark:bg-[#0D0C0C]/90 backdrop-blur-md sticky top-0 z-30">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          className="font-display text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0 text-left"
        >
          Amor jubs
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-[#D9385A] text-[#161412] dark:text-[#F5F2EE]'
                    : 'border-transparent text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (Settings) */}
        <button
          type="button"
          onClick={() => handleNavigate('settings')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
            activeSection === 'settings'
              ? 'bg-[#D9385A] border-[#D9385A] text-white'
              : 'border-[#EAE6E1] dark:border-[#262322] bg-white dark:bg-[#161414] hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B]'
          }`}
        >
          <Settings size={16} />
          <span>Settings</span>
        </button>
      </header>

      {/* Mobile Compact Sticky Top Bar (52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] px-4 flex items-center justify-between bg-[#FAF9F7]/90 dark:bg-[#0D0C0C]/90 backdrop-blur-md border-b border-[#EAE6E1] dark:border-[#262322]">
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          className="font-display text-xl font-semibold tracking-tight whitespace-nowrap shrink-0"
        >
          Amor jubs
        </button>
        <span className="text-sm font-semibold truncate px-2">
          {activeTitleMap[activeSection]}
        </span>
        <button
          type="button"
          onClick={() => handleNavigate('settings')}
          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
            activeSection === 'settings'
              ? 'text-[#D9385A]'
              : 'text-[#6B6560] dark:text-[#9E9790]'
          }`}
          aria-label="Settings"
        >
          <Settings size={20} />
        </button>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
        {activeSection === 'home' && (
          <HomeView
            user={user}
            matches={matches}
            featuredProfiles={featuredProfiles}
            onlineCount={onlineCount}
            readiness={readiness}
            onNavigate={handleNavigate}
          />
        )}

        {activeSection === 'discover' && (
          <DiscoverView
            matches={matches}
            onMatchCreated={() => {
              refreshMatches();
              refreshFeatured();
            }}
            onOpenChat={(matchId) => handleNavigate('messages', matchId)}
          />
        )}

        {activeSection === 'random-chat' && (
          <RandomChatView
            user={user}
            onlineCount={onlineCount}
            wsConnected={wsConnected}
            randomState={randomState}
            onJoinQueue={() => sendWs({ type: 'random:join' })}
            onNextPerson={() => sendWs({ type: 'random:next' })}
            onEndChat={() => {
              sendWs({ type: 'random:leave' });
              setRandomState(INITIAL_RANDOM_STATE);
            }}
            onSendMessage={(text) => sendWs({ type: 'random:message', text })}
            onSendTyping={(isTyping) =>
              sendWs({ type: 'random:typing', isTyping })
            }
            onGoToSettings={() => handleNavigate('settings')}
          />
        )}

        {activeSection === 'messages' && (
          <MessagesView
            user={user}
            matches={matches}
            selectedMatchId={selectedMatchId}
            messagesByMatch={messagesByMatch}
            typingByMatch={typingByMatch}
            onSelectMatch={setSelectedMatchId}
            onMessagesLoaded={handleMessagesLoaded}
            onMessageSent={handleMessageSent}
            onMarkRead={handleMarkRead}
            onSendTyping={handleSendDmTyping}
            onMatchRemoved={refreshMatches}
          />
        )}

        {activeSection === 'profile' && (
          <ProfileView user={user} onUserUpdated={setUser} />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            user={user}
            theme={theme}
            readiness={readiness}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            onAccountDeleted={handleLogout}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (64px) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#161414]/95 backdrop-blur-md border-t border-[#EAE6E1] dark:border-[#262322] grid grid-cols-5 items-center"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? 'text-[#D9385A]'
                  : 'text-[#6B6560] dark:text-[#9E9790]'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
              <span className="text-[10px] font-medium tracking-tight truncate max-w-[68px]">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
