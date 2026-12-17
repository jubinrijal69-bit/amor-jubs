export type AgeVerificationStatus =
  | 'unverified'
  | 'sandbox_verified'
  | 'external_idv_verified';

export interface PrivacySettings {
  showOnlineStatus: boolean;
  showLocation: boolean;
  discoverable: boolean;
  allowRandomChat: boolean;
  readReceipts: boolean;
}

export interface PublicProfile {
  id: string;
  name: string;
  age: number;
  gender: string;
  location: string;
  bio: string;
  interests: string[];
  avatarUrl: string;
  photos: string[];
  isOnline: boolean;
  lastActiveAt: string;
  ageVerificationStatus: AgeVerificationStatus;
  showOnlineStatus: boolean;
  showLocation: boolean;
}

export interface UserAccount extends PublicProfile {
  email: string;
  dob: string;
  privacy: PrivacySettings;
  createdAt: string;
  hasLikedCurrentUser?: boolean;
}

export interface MatchSummary {
  id: string;
  matchedAt: string;
  otherUser: PublicProfile;
  lastMessage: PrivateMessage | null;
  unreadCount: number;
}

export interface PrivateMessage {
  id: string;
  matchId: string;
  senderId: string;
  recipientId: string;
  text: string;
  imageUrl?: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface RandomChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export interface ExternalServiceReadiness {
  firebaseConfigured: boolean;
  firebaseNote: string;
  idvProviderConfigured: boolean;
  idvProviderNote: string;
  aiModerationConfigured: boolean;
  aiModerationNote: string;
  storageMode: 'local_disk' | 'firebase_storage';
}

export interface DiscoveryFilters {
  minAge: number;
  maxAge: number;
  location: string;
  interest: string;
  mode: 'browse' | 'random';
}

export type NavSection =
  | 'home'
  | 'discover'
  | 'random-chat'
  | 'messages'
  | 'profile'
  | 'settings';
