import crypto from 'node:crypto';
import type { NextFunction, Request, Response, Router } from 'express';
import express from 'express';
import { getDb, saveDb, type UserRecord } from './store.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE = 'dp_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const twoFactorChallenges = new Map<string, { userId: string; expiresAt: number }>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signToken(payloadObj: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): Record<string, unknown> | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function setSessionCookie(res: Response, user: UserRecord): void {
  const token = signToken({
    uid: user.userId,
    uname: user.username,
    exp: Date.now() + SESSION_TTL_MS,
  });
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function getAuthenticatedUser(req: Request): UserRecord | null {
  const raw = req.cookies?.[SESSION_COOKIE];
  if (!raw || typeof raw !== 'string') return null;
  const parsed = verifyToken(raw);
  if (!parsed || typeof parsed.uid !== 'string') return null;
  const db = getDb();
  const user = db.users.find((u) => u.userId === parsed.uid && u.isActive);
  return user ?? null;
}

export function buildPermissionsMatrix(user: UserRecord) {
  const db = getDb();
  const isAdmin = user.roleIds.some((rid) => {
    const r = db.roles.find((role) => role.roleId === rid);
    return r?.roleName.toLowerCase() === 'admin';
  });

  if (isAdmin) {
    return db.resources.map((res) => ({
      resourceId: res.id,
      resourceName: res.name,
      resourceType: res.type || null,
      allowedPermissions: ['View', 'Create', 'Edit', 'Delete', 'Full Access'],
    }));
  }

  const permsMap = new Map<number, Set<string>>();
  for (const rp of db.rolePermissions) {
    if (!user.roleIds.includes(rp.roleId)) continue;
    let set = permsMap.get(rp.resourceId);
    if (!set) {
      set = new Set<string>();
      permsMap.set(rp.resourceId, set);
    }
    for (const p of rp.allowedPermissions) {
      set.add(p);
    }
  }

  return Array.from(permsMap.entries()).map(([resourceId, perms]) => {
    const resource = db.resources.find((r) => r.id === resourceId);
    return {
      resourceId,
      resourceName: resource?.name ?? String(resourceId),
      resourceType: resource?.type ?? null,
      allowedPermissions: Array.from(perms),
    };
  });
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const customHeader = req.get('x-requested-with');
  if (customHeader) {
    next();
    return;
  }

  const origin = req.get('origin');
  const referer = req.get('referer');
  const forwardedHost = req.get('x-forwarded-host') || req.get('host') || '';
  const allowedHosts = forwardedHost
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  const checkUrlMatchesHost = (rawUrl: string | undefined): boolean => {
    if (!rawUrl) return false;
    try {
      const u = new URL(rawUrl);
      return allowedHosts.includes(u.host.toLowerCase());
    } catch {
      return false;
    }
  };

  if (checkUrlMatchesHost(origin) || checkUrlMatchesHost(referer)) {
    next();
    return;
  }

  // Allow same-origin requests without Origin header only if explicitly same-host Sec-Fetch-Site
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite === 'same-origin') {
    next();
    return;
  }

  res.status(403).json({ success: false, message: 'Forbidden: cross-origin state change rejected.' });
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  (req as Request & { currentUser: UserRecord }).currentUser = user;
  next();
}

export function createAuthRouter(): Router {
  const router = express.Router();

  router.get('/bootstrap-status', (_req, res) => {
    const db = getDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const needsSetup = !envPasscode && !db.adminClaimed && db.users.length === 0;
    res.json({ success: true, needsSetup });
  });

  router.post('/bootstrap', (req, res) => {
    const db = getDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode || db.adminClaimed || db.users.length > 0) {
      res.status(403).json({ success: false, message: 'Administrator account is already configured.' });
      return;
    }

    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username || username.length > 100) {
      res.status(400).json({ success: false, message: 'Valid username is required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      return;
    }

    const newAdmin: UserRecord = {
      userId: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName: 'System Administrator',
      email: `${username}@dynopass.local`,
      passwordHash: hashPassword(password),
      isActive: true,
      isFranchiseUser: false,
      roleIds: ['role-admin'],
      storeIds: db.stores.map((s) => s.storeId),
      sections: ['HOME TEXTILE', 'STAPLES', 'HYDRATION', 'POS HARDWARE', 'CHILLED & UHT'],
      twoFactorEnabled: false,
      createdAt: new Date().toISOString(),
    };

    db.users.push(newAdmin);
    db.adminClaimed = true;
    saveDb();
    setSessionCookie(res, newAdmin);
    res.json({ success: true, data: { userId: newAdmin.userId, username: newAdmin.username } });
  });

  router.post('/login', (req, res) => {
    const db = getDb();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ success: false, message: 'Username and password are required.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    let user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());

    if (envPasscode && username.toLowerCase() === 'admin') {
      const aBuf = Buffer.from(password, 'utf8');
      const bBuf = Buffer.from(envPasscode, 'utf8');
      if (aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf)) {
        if (!user) {
          user = {
            userId: 'usr-admin',
            username: 'admin',
            fullName: 'System Administrator',
            email: 'admin@dynopass.local',
            passwordHash: hashPassword(envPasscode),
            isActive: true,
            isFranchiseUser: false,
            roleIds: ['role-admin'],
            storeIds: db.stores.map((s) => s.storeId),
            sections: ['HOME TEXTILE', 'STAPLES', 'HYDRATION', 'POS HARDWARE', 'CHILLED & UHT'],
            twoFactorEnabled: false,
            createdAt: new Date().toISOString(),
          };
          db.users.push(user);
          db.adminClaimed = true;
          saveDb();
        }
        setSessionCookie(res, user);
        res.json({ success: true });
        return;
      }
      res.status(401).json({ success: false, message: 'Invalid username or password' });
      return;
    }

    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ success: false, message: 'Invalid username or password' });
      return;
    }

    if (user.twoFactorEnabled) {
      const challengeToken = crypto.randomBytes(24).toString('hex');
      twoFactorChallenges.set(challengeToken, {
        userId: user.userId,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      res.json({ success: false, requiresTwoFactor: true, challengeToken });
      return;
    }

    setSessionCookie(res, user);
    res.json({ success: true });
  });

  router.post('/login/two-factor', (req, res) => {
    const challengeToken = String(req.body?.challengeToken || '');
    const code = String(req.body?.code || '').trim();
    const challenge = twoFactorChallenges.get(challengeToken);

    if (!challenge || Date.now() > challenge.expiresAt) {
      twoFactorChallenges.delete(challengeToken);
      res.status(400).json({
        success: false,
        challengeExpired: true,
        message: 'Two-factor session expired. Please sign in again.',
      });
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ success: false, message: 'Please enter a valid 6-digit code.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.userId === challenge.userId && u.isActive);
    if (!user) {
      res.status(401).json({ success: false, message: 'User not found or inactive.' });
      return;
    }

    twoFactorChallenges.delete(challengeToken);
    setSessionCookie(res, user);
    res.json({ success: true });
  });

  router.get('/GetLoggedinUser', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ success: false, message: 'Not authenticated' });
      return;
    }
    const db = getDb();
    const permissionsMatrix = buildPermissionsMatrix(user);
    const roles = db.roles.filter((r) => user.roleIds.includes(r.roleId));
    const stores = db.stores.filter((s) => user.storeIds.includes(s.storeId));

    res.json({
      success: true,
      data: {
        userId: user.userId,
        username: user.username,
        userName: user.username,
        fullName: user.fullName,
        email: user.email,
        isFranchiseUser: user.isFranchiseUser,
        permissionsMatrix,
        roles,
        stores,
      },
    });
  });

  router.get('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ success: true });
  });

  return router;
}
