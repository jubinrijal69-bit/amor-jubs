import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgeVerificationStatus,
  MatchSummary,
  PrivacySettings,
  PrivateMessage,
  PublicProfile,
  UserAccount,
} from '../src/types/app.ts';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  name: string;
  dob: string;
  age: number;
  gender: string;
  location: string;
  bio: string;
  interests: string[];
  avatarUrl: string;
  photos: string[];
  ageVerificationStatus: AgeVerificationStatus;
  verificationArtifactName?: string;
  verifiedAt?: string;
  privacy: PrivacySettings;
  createdAt: string;
  lastActiveAt: string;
  isSeeded?: boolean;
  likesNewMembers?: boolean;
}

export interface StoredLike {
  fromUserId: string;
  toUserId: string;
  action: 'like' | 'pass';
  createdAt: string;
}

export interface StoredMatch {
  id: string;
  userIds: [string, string];
  createdAt: string;
}

export interface StoredBlock {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export interface StoredReport {
  id: string;
  reporterId: string;
  reportedUserId: string;
  reason: string;
  details: string;
  context: 'discover' | 'random_chat' | 'private_message';
  createdAt: string;
}

interface StoreData {
  users: StoredUser[];
  likes: StoredLike[];
  matches: StoredMatch[];
  messages: PrivateMessage[];
  blocks: StoredBlock[];
  reports: StoredReport[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

const TOKEN_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function getUploadsDir(): string {
  ensureDataDirs();
  return UPLOADS_DIR;
}

export function calculateAge(dob: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (!match) return -1;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day
  ) {
    return -1;
  }
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  return age;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function createAuthToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAuthToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

const DEFAULT_PRIVACY: PrivacySettings = {
  showOnlineStatus: true,
  showLocation: true,
  discoverable: true,
  allowRandomChat: true,
  readReceipts: true,
};

function createSeedProfiles(): StoredUser[] {
  const now = new Date().toISOString();
  const placeholderPass = hashPassword(crypto.randomBytes(24).toString('hex'));

  return [
    {
      id: 'seed_elena',
      email: 'elena.seed@velour.local',
      passwordHash: placeholderPass.hash,
      passwordSalt: placeholderPass.salt,
      name: 'Elena Vance',
      dob: '1998-04-14',
      age: calculateAge('1998-04-14'),
      gender: 'Woman',
      location: 'New York, NY',
      bio: 'Architectural lighting designer who spends evenings hunting down natural wine bars, indie cinema retrospectives, and rooftop jazz.',
      interests: ['Architecture', 'Natural Wine', 'Film', 'Jazz', 'Gallery Walks'],
      avatarUrl: '/src/assets/images/profile_elena_1797517314826.jpg',
      photos: ['/src/assets/images/profile_elena_1797517314826.jpg'],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
      isSeeded: true,
      likesNewMembers: true,
    },
    {
      id: 'seed_marcus',
      email: 'marcus.seed@velour.local',
      passwordHash: placeholderPass.hash,
      passwordSalt: placeholderPass.salt,
      name: 'Marcus Thorne',
      dob: '1995-08-22',
      age: calculateAge('1995-08-22'),
      gender: 'Man',
      location: 'Brooklyn, NY',
      bio: 'Espresso obsessive, furniture woodworker, and weekend cyclist. Always up for a spontaneous gallery opening or late-night ramen.',
      interests: ['Specialty Coffee', 'Woodworking', 'Cycling', 'Design', 'Ramen'],
      avatarUrl: '/src/assets/images/profile_marcus_1797517315504.jpg',
      photos: ['/src/assets/images/profile_marcus_1797517315504.jpg'],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
      isSeeded: true,
      likesNewMembers: true,
    },
    {
      id: 'seed_sora',
      email: 'sora.seed@velour.local',
      passwordHash: placeholderPass.hash,
      passwordSalt: placeholderPass.salt,
      name: 'Sora Takahashi',
      dob: '2000-02-11',
      age: calculateAge('2000-02-11'),
      gender: 'Woman',
      location: 'San Francisco, CA',
      bio: 'Sound designer collecting rare Japanese city-pop vinyl and propagating too many monsteras. Looking for curious minds and warm humor.',
      interests: ['Vinyl Records', 'Botany', 'Sound Design', 'Hiking', 'Matcha'],
      avatarUrl: '/src/assets/images/profile_sora_1797517316398.jpg',
      photos: ['/src/assets/images/profile_sora_1797517316398.jpg'],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
      isSeeded: true,
      likesNewMembers: true,
    },
    {
      id: 'seed_julian',
      email: 'julian.seed@velour.local',
      passwordHash: placeholderPass.hash,
      passwordSalt: placeholderPass.salt,
      name: 'Julian Mercer',
      dob: '1997-11-03',
      age: calculateAge('1997-11-03'),
      gender: 'Man',
      location: 'Chicago, IL',
      bio: 'Documentary photographer with a soft spot for analog cameras, rainy evening walks, and cooking homemade pasta from scratch.',
      interests: ['35mm Film', 'Cooking', 'Travel', 'Live Music', 'Literature'],
      avatarUrl: '/src/assets/images/profile_julian_1797517317059.jpg',
      photos: ['/src/assets/images/profile_julian_1797517317059.jpg'],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
      isSeeded: true,
      likesNewMembers: false,
    },
    {
      id: 'seed_nadia',
      email: 'nadia.seed@velour.local',
      passwordHash: placeholderPass.hash,
      passwordSalt: placeholderPass.salt,
      name: 'Nadia Lindqvist',
      dob: '1999-06-19',
      age: calculateAge('1999-06-19'),
      gender: 'Woman',
      location: 'Austin, TX',
      bio: 'Marine conservation researcher splitting time between coastal fieldwork and sunlit patios. Tell me about the best meal you had this year.',
      interests: ['Oceanography', 'Sailing', 'Mediterranean Food', 'Photography', 'Ceramics'],
      avatarUrl: '/src/assets/images/profile_nadia_1797517317301.jpg',
      photos: ['/src/assets/images/profile_nadia_1797517317301.jpg'],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
      isSeeded: true,
      likesNewMembers: true,
    },
    {
      id: 'seed_devon',
      email: 'devon.seed@velour.local',
      passwordHash: placeholderPass.hash,
      passwordSalt: placeholderPass.salt,
      name: 'Devon Cole',
      dob: '1994-09-28',
      age: calculateAge('1994-09-28'),
      gender: 'Man',
      location: 'Seattle, WA',
      bio: 'Contemporary art curator and trail runner. Equal parts museum quietude and Pacific Northwest mountain ridges.',
      interests: ['Modern Art', 'Trail Running', 'Architecture', 'Tea', 'Vinyl Records'],
      avatarUrl: '/src/assets/images/profile_devon_1797517315598.jpg',
      photos: ['/src/assets/images/profile_devon_1797517315598.jpg'],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
      isSeeded: true,
      likesNewMembers: false,
    },
  ];
}

class DataStore {
  private data: StoreData;

  constructor() {
    ensureDataDirs();
    this.data = this.load();
  }

  private load(): StoreData {
    if (fs.existsSync(STORE_FILE)) {
      try {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        return {
          users: Array.isArray(parsed.users) ? parsed.users : createSeedProfiles(),
          likes: Array.isArray(parsed.likes) ? parsed.likes : [],
          matches: Array.isArray(parsed.matches) ? parsed.matches : [],
          messages: Array.isArray(parsed.messages) ? parsed.messages : [],
          blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
          reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        };
      } catch {
        // Fallback to clean seed if corrupted
      }
    }
    const seeded: StoreData = {
      users: createSeedProfiles(),
      likes: [],
      matches: [],
      messages: [],
      blocks: [],
      reports: [],
    };
    this.saveData(seeded);
    return seeded;
  }

  private saveData(data: StoreData): void {
    ensureDataDirs();
    const tmp = `${STORE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_FILE);
  }

  private persist(): void {
    this.saveData(this.data);
  }

  public getUserById(id: string): StoredUser | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  public getUserByEmail(email: string): StoredUser | undefined {
    const target = email.trim().toLowerCase();
    return this.data.users.find((u) => u.email.toLowerCase() === target);
  }

  public toPublicProfile(
    user: StoredUser,
    isLiveOnline: boolean,
    viewerId?: string,
  ): PublicProfile {
    const isSelf = viewerId === user.id;
    const onlineAllowed = isSelf || user.privacy.showOnlineStatus;
    const locationAllowed = isSelf || user.privacy.showLocation;

    return {
      id: user.id,
      name: user.name,
      age: user.age,
      gender: user.gender,
      location: locationAllowed ? user.location : 'Location private',
      bio: user.bio,
      interests: user.interests,
      avatarUrl: user.avatarUrl,
      photos: user.photos,
      isOnline: onlineAllowed ? isLiveOnline : false,
      lastActiveAt: onlineAllowed ? user.lastActiveAt : '',
      ageVerificationStatus: user.ageVerificationStatus,
      showOnlineStatus: user.privacy.showOnlineStatus,
      showLocation: user.privacy.showLocation,
    };
  }

  public toUserAccount(user: StoredUser, isLiveOnline: boolean): UserAccount {
    return {
      ...this.toPublicProfile(user, isLiveOnline, user.id),
      email: user.email,
      dob: user.dob,
      privacy: { ...user.privacy },
      createdAt: user.createdAt,
    };
  }

  public createUser(params: {
    email: string;
    password: string;
    name: string;
    dob: string;
    gender: string;
    location: string;
    bio: string;
    interests: string[];
  }): StoredUser {
    const age = calculateAge(params.dob);
    if (age < 18 || age > 105) {
      throw new Error('AGE_UNDER_18');
    }
    const normalizedEmail = params.email.trim().toLowerCase();
    if (this.getUserByEmail(normalizedEmail)) {
      throw new Error('EMAIL_EXISTS');
    }
    const { hash, salt } = hashPassword(params.password);
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      email: normalizedEmail,
      passwordHash: hash,
      passwordSalt: salt,
      name: params.name.trim(),
      dob: params.dob.trim(),
      age,
      gender: params.gender.trim() || 'Prefer not to say',
      location: params.location.trim() || 'New York, NY',
      bio: params.bio.trim(),
      interests: params.interests.slice(0, 10),
      avatarUrl: '',
      photos: [],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
    };
    this.data.users.push(user);
    this.persist();
    return user;
  }

  public createSandboxGuest(): StoredUser {
    const idSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(crypto.randomBytes(16).toString('hex'));
    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      email: `member.${idSuffix.toLowerCase()}@sandbox.velour.local`,
      passwordHash: hash,
      passwordSalt: salt,
      name: `Guest ${idSuffix}`,
      dob: '1997-05-15',
      age: calculateAge('1997-05-15'),
      gender: 'Non-binary',
      location: 'New York, NY',
      bio: 'Exploring Amor jubs — interested in live music, art openings, late-night coffee, and meaningful conversation.',
      interests: ['Live Music', 'Design', 'Coffee', 'Travel', 'Cinema'],
      avatarUrl: '',
      photos: [],
      ageVerificationStatus: 'sandbox_verified',
      verifiedAt: now,
      privacy: { ...DEFAULT_PRIVACY },
      createdAt: now,
      lastActiveAt: now,
    };
    this.data.users.push(user);
    // Create one initial warm match with Elena so Private Messaging is immediately testable
    const matchId = `match_${crypto.randomUUID()}`;
    this.data.matches.push({
      id: matchId,
      userIds: [user.id, 'seed_elena'],
      createdAt: now,
    });
    this.data.messages.push({
      id: `msg_${crypto.randomUUID()}`,
      matchId,
      senderId: 'seed_elena',
      recipientId: user.id,
      text: 'Hey there — glad we matched! Are you exploring the city this weekend?',
      createdAt: now,
      readAt: null,
    });
    this.persist();
    return user;
  }

  public completeAgeVerification(
    userId: string,
    method: 'sandbox_verified' | 'external_idv_verified',
    artifactName?: string,
  ): StoredUser | undefined {
    const user = this.getUserById(userId);
    if (!user) return undefined;
    if (user.age < 18) return undefined;
    user.ageVerificationStatus = method;
    user.verificationArtifactName = artifactName;
    user.verifiedAt = new Date().toISOString();
    this.persist();
    return user;
  }

  public updateProfile(
    userId: string,
    updates: Partial<
      Pick<StoredUser, 'name' | 'gender' | 'location' | 'bio' | 'interests' | 'dob' | 'avatarUrl' | 'photos'>
    >,
  ): StoredUser | undefined {
    const user = this.getUserById(userId);
    if (!user) return undefined;
    if (updates.dob !== undefined) {
      const nextAge = calculateAge(updates.dob);
      if (nextAge < 18 || nextAge > 105) {
        throw new Error('AGE_UNDER_18');
      }
      user.dob = updates.dob;
      user.age = nextAge;
    }
    if (updates.name !== undefined) user.name = updates.name.trim().slice(0, 60);
    if (updates.gender !== undefined) user.gender = updates.gender.trim().slice(0, 40);
    if (updates.location !== undefined) user.location = updates.location.trim().slice(0, 80);
    if (updates.bio !== undefined) user.bio = updates.bio.trim().slice(0, 500);
    if (updates.interests !== undefined) {
      user.interests = updates.interests
        .map((t) => t.trim().slice(0, 30))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (updates.photos !== undefined) {
      user.photos = updates.photos.slice(0, 6);
    }
    if (updates.avatarUrl !== undefined) {
      user.avatarUrl = updates.avatarUrl;
    }
    user.lastActiveAt = new Date().toISOString();
    this.persist();
    return user;
  }

  public updatePrivacy(userId: string, privacy: Partial<PrivacySettings>): StoredUser | undefined {
    const user = this.getUserById(userId);
    if (!user) return undefined;
    user.privacy = {
      ...user.privacy,
      ...privacy,
    };
    this.persist();
    return user;
  }

  public touchActive(userId: string): void {
    const user = this.getUserById(userId);
    if (!user) return;
    user.lastActiveAt = new Date().toISOString();
    this.persist();
  }

  public isBlockedBetween(userA: string, userB: string): boolean {
    return this.data.blocks.some(
      (b) =>
        (b.blockerId === userA && b.blockedId === userB) ||
        (b.blockerId === userB && b.blockedId === userA),
    );
  }

  public getBlockedUserIds(userId: string): Set<string> {
    const set = new Set<string>();
    for (const b of this.data.blocks) {
      if (b.blockerId === userId) set.add(b.blockedId);
      if (b.blockedId === userId) set.add(b.blockerId);
    }
    return set;
  }

  public blockUser(blockerId: string, blockedId: string): void {
    if (blockerId === blockedId) return;
    const exists = this.data.blocks.some(
      (b) => b.blockerId === blockerId && b.blockedId === blockedId,
    );
    if (!exists) {
      this.data.blocks.push({
        blockerId,
        blockedId,
        createdAt: new Date().toISOString(),
      });
      // Remove any active matches between the two users
      const matchIds = this.data.matches
        .filter((m) => m.userIds.includes(blockerId) && m.userIds.includes(blockedId))
        .map((m) => m.id);
      this.data.matches = this.data.matches.filter((m) => !matchIds.includes(m.id));
      this.data.messages = this.data.messages.filter((msg) => !matchIds.includes(msg.matchId));
      this.persist();
    }
  }

  public createReport(params: {
    reporterId: string;
    reportedUserId: string;
    reason: string;
    details: string;
    context: 'discover' | 'random_chat' | 'private_message';
  }): StoredReport {
    const report: StoredReport = {
      id: `rep_${crypto.randomUUID()}`,
      reporterId: params.reporterId,
      reportedUserId: params.reportedUserId,
      reason: params.reason.slice(0, 80),
      details: params.details.slice(0, 500),
      context: params.context,
      createdAt: new Date().toISOString(),
    };
    this.data.reports.push(report);
    this.persist();
    return report;
  }

  public getDiscoveryProfiles(
    viewerId: string,
    filters: {
      minAge: number;
      maxAge: number;
      location: string;
      interest: string;
      mode: 'browse' | 'random';
    },
    onlineUserIds: Set<string>,
  ): PublicProfile[] {
    const blocked = this.getBlockedUserIds(viewerId);
    const interacted = new Set(
      this.data.likes
        .filter((l) => l.fromUserId === viewerId)
        .map((l) => l.toUserId),
    );
    const matchedIds = new Set(
      this.data.matches
        .filter((m) => m.userIds.includes(viewerId))
        .flatMap((m) => m.userIds),
    );

    const locQuery = filters.location.trim().toLowerCase();
    const interestQuery = filters.interest.trim().toLowerCase();

    let list = this.data.users.filter((u) => {
      if (u.id === viewerId) return false;
      if (u.age < 18 || u.ageVerificationStatus === 'unverified') return false;
      if (!u.privacy.discoverable) return false;
      if (blocked.has(u.id)) return false;
      if (filters.mode === 'random' && interacted.has(u.id)) return false;
      if (matchedIds.has(u.id) && filters.mode === 'random') return false;
      if (u.age < filters.minAge || u.age > filters.maxAge) return false;
      if (locQuery && (!u.privacy.showLocation || !u.location.toLowerCase().includes(locQuery))) {
        return false;
      }
      if (
        interestQuery &&
        !u.interests.some((tag) => tag.toLowerCase().includes(interestQuery))
      ) {
        return false;
      }
      return true;
    });

    if (filters.mode === 'random') {
      list = [...list].sort(() => Math.random() - 0.5);
    }

    return list.map((u) =>
      this.toPublicProfile(u, u.isSeeded ? true : onlineUserIds.has(u.id), viewerId),
    );
  }

  public recordDiscoverAction(
    fromUserId: string,
    toUserId: string,
    action: 'like' | 'pass',
  ): { matched: boolean; matchId?: string; otherUser?: StoredUser } {
    if (fromUserId === toUserId || this.isBlockedBetween(fromUserId, toUserId)) {
      return { matched: false };
    }
    const target = this.getUserById(toUserId);
    if (!target || target.age < 18) {
      return { matched: false };
    }

    // Upsert user's action
    const existingIdx = this.data.likes.findIndex(
      (l) => l.fromUserId === fromUserId && l.toUserId === toUserId,
    );
    const now = new Date().toISOString();
    if (existingIdx >= 0) {
      this.data.likes[existingIdx] = { fromUserId, toUserId, action, createdAt: now };
    } else {
      this.data.likes.push({ fromUserId, toUserId, action, createdAt: now });
    }

    if (action !== 'like') {
      this.persist();
      return { matched: false };
    }

    const existingMatch = this.data.matches.find(
      (m) => m.userIds.includes(fromUserId) && m.userIds.includes(toUserId),
    );
    if (existingMatch) {
      this.persist();
      return { matched: true, matchId: existingMatch.id, otherUser: target };
    }

    const mutualLike =
      this.data.likes.some(
        (l) =>
          l.fromUserId === toUserId &&
          l.toUserId === fromUserId &&
          l.action === 'like',
      ) || Boolean(target.isSeeded && target.likesNewMembers);

    if (mutualLike) {
      const matchId = `match_${crypto.randomUUID()}`;
      this.data.matches.push({
        id: matchId,
        userIds: [fromUserId, toUserId],
        createdAt: now,
      });
      this.persist();
      return { matched: true, matchId, otherUser: target };
    }

    this.persist();
    return { matched: false };
  }

  public getMatchesForUser(userId: string, onlineUserIds: Set<string>): MatchSummary[] {
    const blocked = this.getBlockedUserIds(userId);
    const userMatches = this.data.matches.filter((m) => m.userIds.includes(userId));
    const summaries: MatchSummary[] = [];

    for (const m of userMatches) {
      const otherId = m.userIds[0] === userId ? m.userIds[1] : m.userIds[0];
      if (blocked.has(otherId)) continue;
      const other = this.getUserById(otherId);
      if (!other) continue;
      const thread = this.data.messages.filter((msg) => msg.matchId === m.id);
      const lastMessage = thread.length > 0 ? thread[thread.length - 1] : null;
      const unreadCount = thread.filter(
        (msg) => msg.recipientId === userId && msg.readAt === null,
      ).length;
      summaries.push({
        id: m.id,
        matchedAt: m.createdAt,
        otherUser: this.toPublicProfile(
          other,
          other.isSeeded ? true : onlineUserIds.has(other.id),
          userId,
        ),
        lastMessage,
        unreadCount,
      });
    }

    return summaries.sort((a, b) => {
      const aTime = a.lastMessage?.createdAt || a.matchedAt;
      const bTime = b.lastMessage?.createdAt || b.matchedAt;
      return bTime.localeCompare(aTime);
    });
  }

  public getMatchByIdForUser(matchId: string, userId: string): StoredMatch | undefined {
    const m = this.data.matches.find((item) => item.id === matchId);
    if (!m || !m.userIds.includes(userId)) return undefined;
    const otherId = m.userIds[0] === userId ? m.userIds[1] : m.userIds[0];
    if (this.isBlockedBetween(userId, otherId)) return undefined;
    return m;
  }

  public getMessagesForMatch(matchId: string, userId: string): PrivateMessage[] {
    const match = this.getMatchByIdForUser(matchId, userId);
    if (!match) return [];
    return this.data.messages.filter((msg) => msg.matchId === matchId);
  }

  public addPrivateMessage(params: {
    matchId: string;
    senderId: string;
    text: string;
    imageUrl?: string | null;
  }): PrivateMessage | null {
    const match = this.getMatchByIdForUser(params.matchId, params.senderId);
    if (!match) return null;
    const recipientId =
      match.userIds[0] === params.senderId ? match.userIds[1] : match.userIds[0];
    const msg: PrivateMessage = {
      id: `msg_${crypto.randomUUID()}`,
      matchId: params.matchId,
      senderId: params.senderId,
      recipientId,
      text: params.text.trim().slice(0, 2000),
      imageUrl: params.imageUrl || null,
      createdAt: new Date().toISOString(),
      readAt: null,
    };
    this.data.messages.push(msg);
    this.persist();
    return msg;
  }

  public markMessagesRead(matchId: string, readerId: string): string[] {
    const match = this.getMatchByIdForUser(matchId, readerId);
    if (!match) return [];
    const reader = this.getUserById(readerId);
    if (reader && !reader.privacy.readReceipts) {
      // Respect user privacy toggle for read receipts
      return [];
    }
    const now = new Date().toISOString();
    const updatedIds: string[] = [];
    for (const msg of this.data.messages) {
      if (msg.matchId === matchId && msg.recipientId === readerId && msg.readAt === null) {
        msg.readAt = now;
        updatedIds.push(msg.id);
      }
    }
    if (updatedIds.length > 0) {
      this.persist();
    }
    return updatedIds;
  }

  public deleteAccount(userId: string): boolean {
    const user = this.getUserById(userId);
    if (!user) return false;

    // Remove uploaded files owned by this user
    for (const photoPath of user.photos) {
      if (photoPath.startsWith('/api/uploads/')) {
        const filename = path.basename(photoPath);
        const resolved = path.resolve(UPLOADS_DIR, filename);
        if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
          try {
            fs.unlinkSync(resolved);
          } catch {
            // Best-effort cleanup
          }
        }
      }
    }

    const removedMatchIds = new Set(
      this.data.matches
        .filter((m) => m.userIds.includes(userId))
        .map((m) => m.id),
    );
    this.data.users = this.data.users.filter((u) => u.id !== userId);
    this.data.likes = this.data.likes.filter(
      (l) => l.fromUserId !== userId && l.toUserId !== userId,
    );
    this.data.matches = this.data.matches.filter((m) => !removedMatchIds.has(m.id));
    this.data.messages = this.data.messages.filter(
      (msg) => !removedMatchIds.has(msg.matchId),
    );
    this.data.blocks = this.data.blocks.filter(
      (b) => b.blockerId !== userId && b.blockedId !== userId,
    );
    this.persist();
    return true;
  }
}

export const store = new DataStore();
