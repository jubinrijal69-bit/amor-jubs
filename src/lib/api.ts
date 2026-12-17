import type {
  DiscoveryFilters,
  ExternalServiceReadiness,
  MatchSummary,
  PrivacySettings,
  PrivateMessage,
  PublicProfile,
  UserAccount,
} from '../types/app';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(url, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    const error = new Error(errMsg) as Error & { code?: string; status?: number };
    error.status = res.status;
    if (typeof data.code === 'string') {
      error.code = data.code;
    }
    throw error;
  }
  return data as T;
}

export const api = {
  getReadiness(): Promise<ExternalServiceReadiness> {
    return requestJson('/api/readiness');
  },

  register(payload: {
    email: string;
    password: string;
    name: string;
    dob: string;
    gender: string;
    location: string;
    bio: string;
    interests: string[];
  }): Promise<{ token: string; user: UserAccount }> {
    return requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: UserAccount }> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loginSandboxGuest(): Promise<{ token: string; user: UserAccount }> {
    return requestJson('/api/auth/sandbox-guest', {
      method: 'POST',
    });
  },

  getMe(): Promise<{ user: UserAccount }> {
    return requestJson('/api/auth/me');
  },

  verifyAge(formData: FormData): Promise<{
    user: UserAccount;
    verificationMethod: 'sandbox_verified' | 'external_idv_verified';
  }> {
    return requestJson('/api/auth/verify-age', {
      method: 'POST',
      body: formData,
    });
  },

  updateProfile(payload: {
    name?: string;
    gender?: string;
    location?: string;
    bio?: string;
    interests?: string[];
    dob?: string;
    avatarUrl?: string;
    photos?: string[];
  }): Promise<{ user: UserAccount }> {
    return requestJson('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  uploadProfilePhoto(
    file: File,
    setAsAvatar = false,
  ): Promise<{ photoUrl: string; user: UserAccount }> {
    const fd = new FormData();
    fd.append('photo', file);
    fd.append('setAsAvatar', String(setAsAvatar));
    return requestJson('/api/profile/photos', {
      method: 'POST',
      body: fd,
    });
  },

  deleteProfilePhoto(photoUrl: string): Promise<{ user: UserAccount }> {
    return requestJson('/api/profile/photos', {
      method: 'DELETE',
      body: JSON.stringify({ photoUrl }),
    });
  },

  updatePrivacy(privacy: Partial<PrivacySettings>): Promise<{ user: UserAccount }> {
    return requestJson('/api/privacy', {
      method: 'PUT',
      body: JSON.stringify(privacy),
    });
  },

  deleteAccount(confirmation: string): Promise<{ deleted: boolean }> {
    return requestJson('/api/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation }),
    });
  },

  getDiscover(filters: DiscoveryFilters): Promise<{ profiles: PublicProfile[] }> {
    const params = new URLSearchParams({
      minAge: String(filters.minAge),
      maxAge: String(filters.maxAge),
      location: filters.location,
      interest: filters.interest,
      mode: filters.mode,
    });
    return requestJson(`/api/discover?${params.toString()}`);
  },

  discoverAction(
    targetUserId: string,
    action: 'like' | 'pass',
  ): Promise<{
    matched: boolean;
    matchId?: string;
    matchedUser?: PublicProfile;
  }> {
    return requestJson('/api/discover/action', {
      method: 'POST',
      body: JSON.stringify({ targetUserId, action }),
    });
  },

  getMatches(): Promise<{ matches: MatchSummary[] }> {
    return requestJson('/api/matches');
  },

  getMessages(matchId: string): Promise<{ messages: PrivateMessage[] }> {
    return requestJson(`/api/messages/${encodeURIComponent(matchId)}`);
  },

  sendMessage(
    matchId: string,
    payload: { text?: string; imageUrl?: string | null },
  ): Promise<{ message: PrivateMessage }> {
    return requestJson(`/api/messages/${encodeURIComponent(matchId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  uploadChatImage(matchId: string, file: File): Promise<{ imageUrl: string }> {
    const fd = new FormData();
    fd.append('image', file);
    return requestJson(`/api/messages/${encodeURIComponent(matchId)}/image`, {
      method: 'POST',
      body: fd,
    });
  },

  markRead(matchId: string): Promise<{ updatedIds: string[] }> {
    return requestJson(`/api/messages/${encodeURIComponent(matchId)}/read`, {
      method: 'POST',
    });
  },

  blockUser(targetUserId: string): Promise<{ blocked: boolean }> {
    return requestJson('/api/safety/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  },

  reportUser(payload: {
    targetUserId: string;
    reason: string;
    details: string;
    context: 'discover' | 'random_chat' | 'private_message';
    alsoBlock: boolean;
  }): Promise<{ reportId: string }> {
    return requestJson('/api/safety/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
