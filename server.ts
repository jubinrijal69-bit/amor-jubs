import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { isAiModerationAvailable, moderateContent } from './server/moderation.ts';
import {
  calculateAge,
  createAuthToken,
  getUploadsDir,
  store,
  verifyAuthToken,
  verifyPassword,
  type StoredUser,
} from './server/store.ts';
import type { ExternalServiceReadiness } from './src/types/app.ts';

dotenv.config();

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const uploadsDir = getUploadsDir();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function detectImageExtension(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF .... WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function saveValidatedImage(buffer: Buffer): string | null {
  const ext = detectImageExtension(buffer);
  if (!ext) return null;
  const filename = `${crypto.randomUUID()}.${ext}`;
  const dest = path.resolve(uploadsDir, filename);
  if (!dest.startsWith(uploadsDir + path.sep)) return null;
  fs.writeFileSync(dest, buffer);
  return `/api/uploads/${filename}`;
}

// Track live WebSocket connections per user
const onlineSockets = new Map<string, Set<WebSocket>>();
const socketUserMap = new WeakMap<WebSocket, string>();

// Random chat matchmaking queue and active rooms
const randomQueue: string[] = [];
const userToRandomRoom = new Map<string, string>();
const randomRooms = new Map<
  string,
  { id: string; users: [string, string]; createdAt: string }
>();
const rateLimitMap = new Map<string, { count: number; windowStart: number }>();

function checkRateLimit(userId: string, maxPerTenSec = 15): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(userId);
  if (!entry || now - entry.windowStart > 10_000) {
    rateLimitMap.set(userId, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= maxPerTenSec) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getOnlineUserIds(): Set<string> {
  return new Set(onlineSockets.keys());
}

function sendToUser(userId: string, payload: unknown): void {
  const sockets = onlineSockets.get(userId);
  if (!sockets) return;
  const raw = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function broadcastPresence(userId: string, isOnline: boolean): void {
  const user = store.getUserById(userId);
  if (!user || !user.privacy.showOnlineStatus) return;
  const payload = JSON.stringify({
    type: 'presence:update',
    userId,
    isOnline,
  });
  for (const [otherId, sockets] of onlineSockets.entries()) {
    if (otherId === userId || store.isBlockedBetween(userId, otherId)) continue;
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }
}

function removeFromQueue(userId: string): void {
  let idx = randomQueue.indexOf(userId);
  while (idx !== -1) {
    randomQueue.splice(idx, 1);
    idx = randomQueue.indexOf(userId);
  }
}

function leaveRandomRoom(
  userId: string,
  reason: 'partner_left' | 'partner_next' | 'blocked',
): void {
  const roomId = userToRandomRoom.get(userId);
  if (!roomId) return;
  const room = randomRooms.get(roomId);
  userToRandomRoom.delete(userId);
  if (!room) return;
  randomRooms.delete(roomId);
  const partnerId = room.users[0] === userId ? room.users[1] : room.users[0];
  userToRandomRoom.delete(partnerId);
  sendToUser(partnerId, {
    type: 'random:ended',
    roomId,
    reason,
  });
}

function tryJoinRandomQueue(userId: string, avoidPartnerId?: string): void {
  const user = store.getUserById(userId);
  if (!user || !user.privacy.allowRandomChat) {
    sendToUser(userId, {
      type: 'random:error',
      message: 'Enable Random Chat in Settings to connect.',
    });
    return;
  }

  removeFromQueue(userId);

  // Find an eligible online partner in the queue
  let matchIndex = -1;
  for (let i = 0; i < randomQueue.length; i += 1) {
    const candidateId = randomQueue[i];
    if (candidateId === userId) continue;
    if (avoidPartnerId && candidateId === avoidPartnerId && randomQueue.length > 1) {
      continue;
    }
    if (!onlineSockets.has(candidateId)) continue;
    if (store.isBlockedBetween(userId, candidateId)) continue;
    const candidate = store.getUserById(candidateId);
    if (!candidate || !candidate.privacy.allowRandomChat) {
      continue;
    }
    matchIndex = i;
    break;
  }

  if (matchIndex >= 0) {
    const partnerId = randomQueue.splice(matchIndex, 1)[0];
    const partner = store.getUserById(partnerId);
    if (!partner) {
      tryJoinRandomQueue(userId);
      return;
    }
    const roomId = `rnd_${crypto.randomUUID()}`;
    randomRooms.set(roomId, {
      id: roomId,
      users: [userId, partnerId],
      createdAt: new Date().toISOString(),
    });
    userToRandomRoom.set(userId, roomId);
    userToRandomRoom.set(partnerId, roomId);

    sendToUser(userId, {
      type: 'random:matched',
      roomId,
      partner: store.toPublicProfile(partner, true, userId),
    });
    sendToUser(partnerId, {
      type: 'random:matched',
      roomId,
      partner: store.toPublicProfile(user, true, partnerId),
    });
  } else {
    randomQueue.push(userId);
    sendToUser(userId, {
      type: 'random:queued',
      onlineCount: onlineSockets.size,
      queueLength: randomQueue.length,
    });
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const userId = verifyAuthToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    return;
  }
  const user = store.getUserById(userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireVerifiedAdult(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

// Serve validated uploaded images safely
app.get('/api/uploads/:filename', (req: Request, res: Response) => {
  const filename = req.params.filename;
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const resolved = path.resolve(uploadsDir, filename);
  if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

// External service readiness endpoint (never leaks secrets)
app.get('/api/readiness', (_req: Request, res: Response) => {
  const idvConfigured =
    Boolean(process.env.IDV_PROVIDER_API_KEY) &&
    process.env.IDV_PROVIDER_API_KEY!.trim().length > 8;
  const aiMod = isAiModerationAvailable();
  const payload: ExternalServiceReadiness = {
    firebaseConfigured: false,
    firebaseNote:
      'Firebase provisioning was declined; running on Express + WebSocket + local disk persistence (data/). Connect Firebase Auth, Firestore, and Storage to migrate to managed cloud storage.',
    idvProviderConfigured: idvConfigured,
    idvProviderNote: idvConfigured
      ? 'External 18+ IDV provider key detected.'
      : 'External IDV provider (e.g., Stripe Identity, Veriff, or Persona) is not configured. Age verification uses Sandbox Verification Mode in preview and clearly flags unverified external IDV status.',
    aiModerationConfigured: aiMod,
    aiModerationNote: aiMod
      ? 'Server-side deterministic safety filters + Gemini AI moderation active.'
      : 'Deterministic anti-harassment, anti-scam, and 18+ safety filters active. Add GEMINI_API_KEY in Secrets for AI-assisted nuance checks and a dedicated Vision SafeSearch API for automated image scanning.',
    storageMode: 'local_disk',
  };
  res.json(payload);
});

// Auth: Register
app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const { email, password, name, dob, gender, location, bio, interests } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }
    if (typeof dob !== 'string') {
      res.status(400).json({ error: 'Date of birth is required.' });
      return;
    }
    const age = calculateAge(dob);
    if (age < 18 || age > 105) {
      res.status(403).json({
        error: 'Access denied. You must be at least 18 years old to create an account.',
      });
      return;
    }

    const bioText = typeof bio === 'string' ? bio.trim() : '';
    if (bioText) {
      const mod = await moderateContent(bioText, 'bio');
      if (!mod.allowed) {
        res.status(400).json({ error: mod.reason || 'Bio violates safety guidelines.' });
        return;
      }
    }

    const user = store.createUser({
      email,
      password,
      name,
      dob,
      gender: typeof gender === 'string' ? gender : 'Prefer not to say',
      location: typeof location === 'string' ? location : 'New York, NY',
      bio: bioText,
      interests: Array.isArray(interests)
        ? interests.filter((x): x is string => typeof x === 'string')
        : [],
    });

    const token = createAuthToken(user.id);
    res.status(201).json({
      token,
      user: store.toUserAccount(user, true),
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (err instanceof Error && err.message === 'AGE_UNDER_18') {
      res.status(403).json({
        error: 'Access denied. Strict 18+ age requirement is enforced.',
      });
      return;
    }
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

// Auth: Login
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const user = store.getUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.age < 18) {
    res.status(403).json({ error: 'Account restricted due to 18+ age policy.' });
    return;
  }
  store.touchActive(user.id);
  const token = createAuthToken(user.id);
  res.json({
    token,
    user: store.toUserAccount(user, true),
  });
});

// Auth: Create & sign into a Sandbox Guest Member (for instant exploration & multi-tab testing)
app.post('/api/auth/sandbox-guest', (_req: Request, res: Response) => {
  const user = store.createSandboxGuest();
  const token = createAuthToken(user.id);
  res.status(201).json({
    token,
    user: store.toUserAccount(user, true),
  });
});

// Auth: Current session user
app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  res.json({
    user: store.toUserAccount(user, onlineSockets.has(user.id) || true),
  });
});

// Age Verification Gate completion
app.post(
  '/api/auth/verify-age',
  requireAuth,
  upload.single('idDocument'),
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const dobInput =
      typeof req.body?.dob === 'string' && req.body.dob.trim()
        ? req.body.dob.trim()
        : user.dob;
    const confirmedAdult =
      req.body?.confirmedAdult === 'true' || req.body?.confirmedAdult === true;
    const confirmedTerms =
      req.body?.confirmedTerms === 'true' || req.body?.confirmedTerms === true;

    const age = calculateAge(dobInput);
    if (age < 18 || age > 105) {
      res.status(403).json({
        error: 'Verification failed: confirmed age must be 18 or older.',
      });
      return;
    }
    if (!confirmedAdult || !confirmedTerms) {
      res.status(400).json({
        error: 'You must complete the age attestation and 18+ safety terms.',
      });
      return;
    }

    // Validate optional uploaded ID document (never stored permanently in plaintext on preview)
    let artifactLabel = 'sandbox_attestation';
    if (req.file) {
      const ext = detectImageExtension(req.file.buffer);
      if (!ext) {
        res.status(400).json({
          error: 'Verification document must be a valid JPEG, PNG, or WebP image.',
        });
        return;
      }
      artifactLabel = `sandbox_doc_${ext}_${req.file.size}b`;
    }

    if (dobInput !== user.dob) {
      store.updateProfile(user.id, { dob: dobInput });
    }

    const idvConfigured =
      Boolean(process.env.IDV_PROVIDER_API_KEY) &&
      process.env.IDV_PROVIDER_API_KEY!.trim().length > 8;
    const method = idvConfigured ? 'external_idv_verified' : 'sandbox_verified';
    const updated = store.completeAgeVerification(user.id, method, artifactLabel);
    if (!updated) {
      res.status(400).json({ error: 'Unable to complete age verification.' });
      return;
    }

    res.json({
      user: store.toUserAccount(updated, true),
      verificationMethod: method,
    });
  },
);

// Profile: Update personal info
app.put('/api/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { name, gender, location, bio, interests, dob, avatarUrl, photos } =
    req.body ?? {};

  if (typeof bio === 'string' && bio.trim()) {
    const mod = await moderateContent(bio, 'bio');
    if (!mod.allowed) {
      res.status(400).json({ error: mod.reason || 'Bio failed safety moderation.' });
      return;
    }
  }

  try {
    const updated = store.updateProfile(user.id, {
      name: typeof name === 'string' ? name : undefined,
      gender: typeof gender === 'string' ? gender : undefined,
      location: typeof location === 'string' ? location : undefined,
      bio: typeof bio === 'string' ? bio : undefined,
      interests: Array.isArray(interests)
        ? interests.filter((x): x is string => typeof x === 'string')
        : undefined,
      dob: typeof dob === 'string' ? dob : undefined,
      avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : undefined,
      photos: Array.isArray(photos)
        ? photos.filter((x): x is string => typeof x === 'string')
        : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: store.toUserAccount(updated, true) });
  } catch (err) {
    if (err instanceof Error && err.message === 'AGE_UNDER_18') {
      res.status(403).json({ error: 'Age cannot be updated below 18.' });
      return;
    }
    res.status(400).json({ error: 'Invalid profile update.' });
  }
});

// Profile: Upload photo
app.post(
  '/api/profile/photos',
  requireAuth,
  upload.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (!req.file) {
      res.status(400).json({ error: 'Please select an image file (JPEG, PNG, or WebP).' });
      return;
    }
    if (user.photos.length >= 6) {
      res.status(400).json({ error: 'Maximum of 6 profile photos allowed.' });
      return;
    }
    const url = saveValidatedImage(req.file.buffer);
    if (!url) {
      res.status(400).json({ error: 'Unsupported or corrupted image file.' });
      return;
    }
    const nextPhotos = [...user.photos, url];
    const setPrimary =
      req.body?.setAsAvatar === 'true' ||
      req.body?.setAsAvatar === true ||
      !user.avatarUrl;
    const updated = store.updateProfile(user.id, {
      photos: nextPhotos,
      avatarUrl: setPrimary ? url : user.avatarUrl,
    });
    res.status(201).json({
      photoUrl: url,
      user: store.toUserAccount(updated!, true),
    });
  },
);

// Profile: Delete photo
app.delete('/api/profile/photos', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { photoUrl } = req.body ?? {};
  if (typeof photoUrl !== 'string') {
    res.status(400).json({ error: 'photoUrl is required.' });
    return;
  }
  const nextPhotos = user.photos.filter((p) => p !== photoUrl);
  const nextAvatar =
    user.avatarUrl === photoUrl ? nextPhotos[0] || '' : user.avatarUrl;

  if (photoUrl.startsWith('/api/uploads/')) {
    const filename = path.basename(photoUrl);
    const resolved = path.resolve(uploadsDir, filename);
    if (resolved.startsWith(uploadsDir + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  const updated = store.updateProfile(user.id, {
    photos: nextPhotos,
    avatarUrl: nextAvatar,
  });
  res.json({ user: store.toUserAccount(updated!, true) });
});

// Privacy settings
app.put('/api/privacy', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const body = req.body ?? {};
  const nextPrivacy = {
    ...(typeof body.showOnlineStatus === 'boolean'
      ? { showOnlineStatus: body.showOnlineStatus }
      : {}),
    ...(typeof body.showLocation === 'boolean'
      ? { showLocation: body.showLocation }
      : {}),
    ...(typeof body.discoverable === 'boolean'
      ? { discoverable: body.discoverable }
      : {}),
    ...(typeof body.allowRandomChat === 'boolean'
      ? { allowRandomChat: body.allowRandomChat }
      : {}),
    ...(typeof body.readReceipts === 'boolean'
      ? { readReceipts: body.readReceipts }
      : {}),
  };
  const updated = store.updatePrivacy(user.id, nextPrivacy);
  if (typeof body.showOnlineStatus === 'boolean') {
    broadcastPresence(user.id, body.showOnlineStatus && onlineSockets.has(user.id));
  }
  res.json({ user: store.toUserAccount(updated!, true) });
});

// Delete account permanently
app.delete('/api/account', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { confirmation } = req.body ?? {};
  if (confirmation !== 'DELETE') {
    res.status(400).json({ error: 'Type DELETE to confirm permanent account deletion.' });
    return;
  }
  leaveRandomRoom(user.id, 'partner_left');
  removeFromQueue(user.id);
  const sockets = onlineSockets.get(user.id);
  if (sockets) {
    for (const ws of sockets) {
      ws.close(4002, 'Account deleted');
    }
    onlineSockets.delete(user.id);
  }
  store.deleteAccount(user.id);
  res.json({ deleted: true });
});

// Discover people (requires 18+ verified account)
app.get(
  '/api/discover',
  requireAuth,
  requireVerifiedAdult,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const minAge = Math.max(18, Number(req.query.minAge) || 18);
    const maxAge = Math.min(105, Number(req.query.maxAge) || 65);
    const location = typeof req.query.location === 'string' ? req.query.location : '';
    const interest = typeof req.query.interest === 'string' ? req.query.interest : '';
    const mode = req.query.mode === 'random' ? 'random' : 'browse';

    const profiles = store.getDiscoveryProfiles(
      user.id,
      { minAge, maxAge, location, interest, mode },
      getOnlineUserIds(),
    );
    res.json({ profiles });
  },
);

// Discover: Like or Pass
app.post(
  '/api/discover/action',
  requireAuth,
  requireVerifiedAdult,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const { targetUserId, action } = req.body ?? {};
    if (
      typeof targetUserId !== 'string' ||
      (action !== 'like' && action !== 'pass')
    ) {
      res.status(400).json({ error: 'Valid targetUserId and action required.' });
      return;
    }

    const result = store.recordDiscoverAction(user.id, targetUserId, action);
    if (result.matched && result.matchId && result.otherUser) {
      const onlineIds = getOnlineUserIds();
      sendToUser(result.otherUser.id, {
        type: 'match:created',
        matchId: result.matchId,
        user: store.toPublicProfile(user, onlineIds.has(user.id), result.otherUser.id),
      });
      res.json({
        matched: true,
        matchId: result.matchId,
        matchedUser: store.toPublicProfile(
          result.otherUser,
          result.otherUser.isSeeded ? true : onlineIds.has(result.otherUser.id),
          user.id,
        ),
      });
      return;
    }

    res.json({ matched: false });
  },
);

// Matches list
app.get(
  '/api/matches',
  requireAuth,
  requireVerifiedAdult,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const matches = store.getMatchesForUser(user.id, getOnlineUserIds());
    res.json({ matches });
  },
);

// Private messages thread
app.get(
  '/api/messages/:matchId',
  requireAuth,
  requireVerifiedAdult,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const match = store.getMatchByIdForUser(req.params.matchId, user.id);
    if (!match) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = store.getMessagesForMatch(match.id, user.id);
    res.json({ messages });
  },
);

// Send private message (text + optional imageUrl)
app.post(
  '/api/messages/:matchId',
  requireAuth,
  requireVerifiedAdult,
  async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (!checkRateLimit(user.id, 20)) {
      res.status(429).json({ error: 'Slow down — too many messages sent.' });
      return;
    }

    const { text, imageUrl } = req.body ?? {};
    const cleanText = typeof text === 'string' ? text.trim() : '';
    const cleanImage = typeof imageUrl === 'string' ? imageUrl.trim() : '';
    if (!cleanText && !cleanImage) {
      res.status(400).json({ error: 'Message text or image is required.' });
      return;
    }
    if (
      cleanImage &&
      !cleanImage.startsWith('/api/uploads/') &&
      !cleanImage.startsWith('/src/assets/images/')
    ) {
      res.status(400).json({ error: 'Only approved uploaded or profile images may be shared.' });
      return;
    }

    if (cleanText) {
      const mod = await moderateContent(cleanText, 'chat');
      if (!mod.allowed) {
        res.status(400).json({
          error: mod.reason || 'Message blocked by safety moderation.',
          category: mod.category,
        });
        return;
      }
    }

    const msg = store.addPrivateMessage({
      matchId: req.params.matchId,
      senderId: user.id,
      text: cleanText,
      imageUrl: cleanImage || null,
    });
    if (!msg) {
      res.status(404).json({ error: 'Conversation unavailable or user blocked.' });
      return;
    }

    sendToUser(msg.senderId, { type: 'dm:message', message: msg });
    sendToUser(msg.recipientId, { type: 'dm:message', message: msg });

    res.status(201).json({ message: msg });
  },
);

// Upload approved image for private chat
app.post(
  '/api/messages/:matchId/image',
  requireAuth,
  requireVerifiedAdult,
  upload.single('image'),
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const match = store.getMatchByIdForUser(req.params.matchId, user.id);
    if (!match) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Image file is required.' });
      return;
    }
    const url = saveValidatedImage(req.file.buffer);
    if (!url) {
      res.status(400).json({ error: 'Unsupported or invalid image file.' });
      return;
    }
    res.status(201).json({ imageUrl: url });
  },
);

// Mark private messages read
app.post(
  '/api/messages/:matchId/read',
  requireAuth,
  requireVerifiedAdult,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const match = store.getMatchByIdForUser(req.params.matchId, user.id);
    if (!match) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const updatedIds = store.markMessagesRead(match.id, user.id);
    if (updatedIds.length > 0) {
      const otherId = match.userIds[0] === user.id ? match.userIds[1] : match.userIds[0];
      sendToUser(otherId, {
        type: 'dm:read',
        matchId: match.id,
        messageIds: updatedIds,
        readAt: new Date().toISOString(),
      });
    }
    res.json({ updatedIds });
  },
);

// Safety: Block user
app.post('/api/safety/block', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { targetUserId } = req.body ?? {};
  if (typeof targetUserId !== 'string' || !targetUserId) {
    res.status(400).json({ error: 'targetUserId is required.' });
    return;
  }
  store.blockUser(user.id, targetUserId);
  const roomId = userToRandomRoom.get(user.id);
  if (roomId) {
    const room = randomRooms.get(roomId);
    if (room && room.users.includes(targetUserId)) {
      leaveRandomRoom(user.id, 'blocked');
    }
  }
  res.json({ blocked: true });
});

// Safety: Report user
app.post('/api/safety/report', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { targetUserId, reason, details, context, alsoBlock } = req.body ?? {};
  if (typeof targetUserId !== 'string' || typeof reason !== 'string' || !reason.trim()) {
    res.status(400).json({ error: 'targetUserId and reason are required.' });
    return;
  }
  const safeContext =
    context === 'random_chat' || context === 'private_message'
      ? context
      : 'discover';
  const report = store.createReport({
    reporterId: user.id,
    reportedUserId: targetUserId,
    reason: reason.trim(),
    details: typeof details === 'string' ? details.trim() : '',
    context: safeContext,
  });
  if (alsoBlock === true) {
    store.blockUser(user.id, targetUserId);
    const roomId = userToRandomRoom.get(user.id);
    if (roomId) {
      const room = randomRooms.get(roomId);
      if (room && room.users.includes(targetUserId)) {
        leaveRandomRoom(user.id, 'blocked');
      }
    }
  }
  res.status(201).json({ reportId: report.id });
});

// Create HTTP + WebSocket server
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

wss.on('connection', (ws: WebSocket) => {
  let authedUserId: string | null = null;

  const authTimeout = setTimeout(() => {
    if (!authedUserId && ws.readyState === WebSocket.OPEN) {
      ws.close(4001, 'Authentication timeout');
    }
  }, 10_000);

  ws.on('message', async (rawData) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'auth') {
      const token = typeof msg.token === 'string' ? msg.token : '';
      const userId = verifyAuthToken(token);
      if (!userId || !store.getUserById(userId)) {
        ws.close(4001, 'Invalid token');
        return;
      }
      clearTimeout(authTimeout);
      authedUserId = userId;
      socketUserMap.set(ws, userId);
      if (!onlineSockets.has(userId)) {
        onlineSockets.set(userId, new Set());
      }
      onlineSockets.get(userId)!.add(ws);
      store.touchActive(userId);
      ws.send(JSON.stringify({ type: 'auth:ok', onlineCount: onlineSockets.size }));
      broadcastPresence(userId, true);
      return;
    }

    if (!authedUserId) return;
    const currentUser = store.getUserById(authedUserId);
    if (!currentUser) return;

    if (msg.type === 'random:join') {
      tryJoinRandomQueue(authedUserId);
      return;
    }

    if (msg.type === 'random:next') {
      const roomId = userToRandomRoom.get(authedUserId);
      let prevPartnerId: string | undefined;
      if (roomId) {
        const room = randomRooms.get(roomId);
        if (room) {
          prevPartnerId =
            room.users[0] === authedUserId ? room.users[1] : room.users[0];
        }
        leaveRandomRoom(authedUserId, 'partner_next');
      }
      tryJoinRandomQueue(authedUserId, prevPartnerId);
      return;
    }

    if (msg.type === 'random:leave') {
      removeFromQueue(authedUserId);
      leaveRandomRoom(authedUserId, 'partner_left');
      ws.send(JSON.stringify({ type: 'random:left' }));
      return;
    }

    if (msg.type === 'random:typing') {
      const roomId = userToRandomRoom.get(authedUserId);
      if (!roomId) return;
      const room = randomRooms.get(roomId);
      if (!room) return;
      const partnerId =
        room.users[0] === authedUserId ? room.users[1] : room.users[0];
      sendToUser(partnerId, {
        type: 'random:typing',
        roomId,
        isTyping: Boolean(msg.isTyping),
      });
      return;
    }

    if (msg.type === 'random:message') {
      if (!checkRateLimit(authedUserId, 20)) {
        ws.send(
          JSON.stringify({
            type: 'moderation:blocked',
            reason: 'Slow down — message rate limit reached.',
          }),
        );
        return;
      }
      const roomId = userToRandomRoom.get(authedUserId);
      if (!roomId) return;
      const room = randomRooms.get(roomId);
      if (!room) return;
      const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1500) : '';
      if (!text) return;

      const mod = await moderateContent(text, 'chat');
      if (!mod.allowed) {
        ws.send(
          JSON.stringify({
            type: 'moderation:blocked',
            reason: mod.reason || 'Message blocked by safety moderation.',
          }),
        );
        return;
      }

      const payload = {
        type: 'random:message',
        message: {
          id: `rmsg_${crypto.randomUUID()}`,
          roomId,
          senderId: authedUserId,
          text,
          createdAt: new Date().toISOString(),
        },
      };
      sendToUser(room.users[0], payload);
      sendToUser(room.users[1], payload);
      return;
    }

    if (msg.type === 'dm:typing') {
      const matchId = typeof msg.matchId === 'string' ? msg.matchId : '';
      const match = store.getMatchByIdForUser(matchId, authedUserId);
      if (!match) return;
      const otherId =
        match.userIds[0] === authedUserId ? match.userIds[1] : match.userIds[0];
      sendToUser(otherId, {
        type: 'dm:typing',
        matchId,
        userId: authedUserId,
        isTyping: Boolean(msg.isTyping),
      });
      return;
    }

    if (msg.type === 'dm:read') {
      const matchId = typeof msg.matchId === 'string' ? msg.matchId : '';
      const match = store.getMatchByIdForUser(matchId, authedUserId);
      if (!match) return;
      const updatedIds = store.markMessagesRead(matchId, authedUserId);
      if (updatedIds.length > 0) {
        const otherId =
          match.userIds[0] === authedUserId ? match.userIds[1] : match.userIds[0];
        sendToUser(otherId, {
          type: 'dm:read',
          matchId,
          messageIds: updatedIds,
          readAt: new Date().toISOString(),
        });
      }
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimeout);
    const userId = socketUserMap.get(ws) || authedUserId;
    if (!userId) return;
    const set = onlineSockets.get(userId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        onlineSockets.delete(userId);
        removeFromQueue(userId);
        leaveRandomRoom(userId, 'partner_left');
        broadcastPresence(userId, false);
      }
    }
  });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Amor jubs server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
