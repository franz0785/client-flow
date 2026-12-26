import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json';
import { getDb, saveDb, createId, toPublicUser } from './db.ts';
import type { PublicUser, UserRole } from './types.ts';

// Ephemeral fallback secret keeps preview safe without hardcoded literal secrets
const JWT_SECRET = process.env['JWT_SECRET'] || crypto.randomBytes(32).toString('hex');

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

export interface AuthRequest extends Request {
  user?: PublicUser;
}

interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export function signAppToken(user: PublicUser): string {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export async function verifyGoogleIdToken(idToken: string) {
  return adminAuth.verifyIdToken(idToken);
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  const db = getDb();

  // First try server-signed JWT
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
    const found = db.users.find((u) => u.id === decoded.sub && u.active);
    if (found) {
      req.user = toPublicUser(found);
      next();
      return;
    }
  } catch {
    // Fall through to Firebase ID token verification
  }

  // Next verify Firebase Google ID token (zero IAM required)
  try {
    const decoded = await verifyGoogleIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    if (!email) {
      res.status(401).json({ error: 'Google account did not provide an email address.' });
      return;
    }
    let found = db.users.find((u) => u.uid === decoded.uid || u.email.toLowerCase() === email);
    if (!found) {
      const now = new Date().toISOString();
      const isInitialAdmin = email === 'jayasuriya0480@gmail.com';
      found = {
        id: createId('usr'),
        uid: decoded.uid,
        name: decoded.name || email.split('@')[0],
        email,
        role: isInitialAdmin ? 'ADMIN' : 'TEAM_MEMBER',
        title: isInitialAdmin ? 'Workspace Owner' : 'Team Member',
        avatarUrl: decoded.picture || '/src/assets/images/avatar_dev_one_1798299768883.jpg',
        active: true,
        themePreference: 'dark',
        currencyPreference: 'USD',
        notificationPrefs: {
          emailAlerts: true,
          deadlineAlerts: true,
          followUpReminders: true,
          taskAssignments: true,
          milestoneUpdates: true,
        },
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(found);
      saveDb();
    } else if (!found.uid) {
      found.uid = decoded.uid;
      found.updatedAt = new Date().toISOString();
      saveDb();
    }

    if (!found.active) {
      res.status(403).json({ error: 'This account has been deactivated.' });
      return;
    }

    req.user = toPublicUser(found);
    next();
  } catch (err) {
    console.error('Auth verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
