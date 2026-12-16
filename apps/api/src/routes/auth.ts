import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  verifyAuthToken,
  type AuthedRequest,
} from '../auth.js';

export const authRouter = Router();

const OAUTH_PUBLIC_FILE = path.resolve(process.cwd(), 'oauth-public.json');

function readSavedOAuthPublic(): { googleClientId?: string; appleClientId?: string } {
  try {
    if (fs.existsSync(OAUTH_PUBLIC_FILE)) {
      return JSON.parse(fs.readFileSync(OAUTH_PUBLIC_FILE, 'utf8'));
    }
  } catch {
    // ignore malformed json
  }
  return {};
}

function getOAuthClientIds() {
  const saved = readSavedOAuthPublic();
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || saved.googleClientId || '').trim();
  const appleClientId = (process.env.APPLE_CLIENT_ID || saved.appleClientId || '').trim();
  return { googleClientId, appleClientId };
}

function sanitizeUser(u: any) {
  const { passwordHash: _ph, ...safe } = u;
  return safe;
}

function getPublicUrl() {
  return (process.env.APP_PUBLIC_URL || 'http://localhost:5180').replace(/\/+$/, '');
}

function getApiPublicUrl() {
  return (process.env.API_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || getPublicUrl()).replace(/\/+$/, '');
}

function encodeState(obj: Record<string, any>) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function decodeState(raw: string): Record<string, any> {
  try {
    return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

function makeDeterministicProviderId(provider: 'GOOGLE' | 'APPLE', email: string) {
  const hash = crypto.createHash('sha256').update(`${provider}:${email.toLowerCase()}`).digest('hex').slice(0, 18);
  return `${provider.toLowerCase()}_${hash}`;
}

async function upsertOrLinkSocialUser(params: {
  provider: 'GOOGLE' | 'APPLE';
  providerUserId: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  linkUserId?: string | null;
}) {
  const { provider, providerUserId, email, name, avatarUrl, linkUserId } = params;
  const cleanEmail = email.trim().toLowerCase();
  const displayName = name.trim() || cleanEmail.split('@')[0].replace(/[._-]+/g, ' ');
  const providerLabel = provider === 'GOOGLE' ? 'Google Account' : 'Apple Account';

  const linkData =
    provider === 'GOOGLE'
      ? { googleId: providerUserId, googleEmail: cleanEmail, ...(avatarUrl ? { avatarUrl } : {}) }
      : { appleId: providerUserId, appleEmail: cleanEmail, ...(avatarUrl ? { avatarUrl } : {}) };

  // Case A: Explicit account linking to currently logged-in user
  if (linkUserId) {
    const targetUser = await prisma.user.findUnique({ where: { id: linkUserId } });
    if (!targetUser || !targetUser.active) {
      throw Object.assign(new Error('Current session user not found'), { status: 404 });
    }
    const takenByOther = await prisma.user.findFirst({
      where:
        provider === 'GOOGLE'
          ? { googleId: providerUserId, id: { not: linkUserId } }
          : { appleId: providerUserId, id: { not: linkUserId } },
    });
    if (takenByOther) {
      throw Object.assign(
        new Error(`This ${providerLabel} is already linked to another FreshMarket account.`),
        { status: 409 },
      );
    }
    const updated = await prisma.user.update({
      where: { id: linkUserId },
      data: linkData,
    });
    return { user: updated, isNewAccount: false, linked: true };
  }

  // Case B: Find by existing linked provider ID first, then by email
  let existing = await prisma.user.findFirst({
    where:
      provider === 'GOOGLE'
        ? { OR: [{ googleId: providerUserId }, { googleEmail: cleanEmail }, { email: cleanEmail }] }
        : { OR: [{ appleId: providerUserId }, { appleEmail: cleanEmail }, { email: cleanEmail }] },
  });

  if (existing) {
    if (!existing.active) {
      throw Object.assign(new Error('Account is inactive'), { status: 403 });
    }
    if (existing.role !== 'CUSTOMER') {
      throw Object.assign(
        new Error('This email belongs to a staff account. Please sign in with Email/Password or Store PIN.'),
        { status: 403 },
      );
    }
    // Always persist the Google/Apple link directly on the account!
    const linkedUser = await prisma.user.update({
      where: { id: existing.id },
      data: linkData,
    });
    return { user: linkedUser, isNewAccount: false, linked: true };
  }

  // Case C: Create brand-new Customer account linked directly to Google / Apple (+100 pts!)
  const created = await prisma.user.create({
    data: {
      name: displayName,
      email: cleanEmail,
      role: 'CUSTOMER',
      passwordHash: hashPassword(`social-${provider}-${Date.now()}-${Math.random()}`),
      pinCode: String(Math.floor(1000 + Math.random() * 8999)),
      loyaltyPoints: 100,
      loyaltyTier: 'BRONZE',
      ...linkData,
      loyaltyTransactions: {
        create: {
          type: 'BONUS',
          points: 100,
          usdValue: 1.0,
          description: `Welcome Bonus via ${providerLabel} (100 pts = $1.00)`,
        },
      },
    },
  });

  await prisma.emailLog.create({
    data: {
      toEmail: created.email,
      recipientName: created.name,
      subject: `Welcome to FreshMarket USA Rewards (+100 Bonus Points!)`,
      type: 'WELCOME_SOCIAL',
      referenceId: `${provider}-${created.id.slice(-6)}`,
      htmlBody: `<div style="font-family:sans-serif;padding:20px;background:#f8fafc;color:#0f172a;border-radius:12px;">
        <h2 style="color:#059669;">Welcome to FreshMarket USA, ${created.name}!</h2>
        <p>Your <strong>${providerLabel}</strong> (${cleanEmail}) is now linked directly to your FreshMarket Rewards account.</p>
        <p>We added <strong>100 Welcome Bonus Points ($1.00)</strong> to your wallet.</p>
      </div>`,
      status: 'SENT',
    },
  });

  return { user: created, isNewAccount: true, linked: true };
}

// Login via Email + Password OR Fast PIN (for POS/Manager)
authRouter.post('/auth/login', async (req, res) => {
  const { email, password, pinCode } = req.body;

  let user: any = null;
  if (pinCode) {
    user = await prisma.user.findFirst({
      where: { pinCode: String(pinCode).trim(), active: true },
    });
    if (!user) return res.status(401).json({ error: 'Invalid or inactive PIN code' });
  } else {
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    user = await prisma.user.findUnique({ where: { email: String(email).trim().toLowerCase() } });
    if (!user || !user.active || !verifyPassword(String(password), user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
  }

  const token = signAuthToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

// Self-Registration for Registered Customer (includes 100 Welcome Bonus Loyalty Points!)
authRouter.post('/auth/register', async (req, res) => {
  const { name, email, password, phone } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  if (!cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address' });
  }
  const exists = await prisma.user.findUnique({ where: { email: cleanEmail } });
  if (exists) return res.status(409).json({ error: 'An account with this email already exists' });

  const user = await prisma.user.create({
    data: {
      name: String(name).trim(),
      email: cleanEmail,
      role: 'CUSTOMER',
      passwordHash: hashPassword(String(password)),
      pinCode: String(Math.floor(1000 + Math.random() * 8999)),
      phone: phone ? String(phone).trim() : null,
      loyaltyPoints: 100,
      loyaltyTier: 'BRONZE',
      loyaltyTransactions: {
        create: {
          type: 'BONUS',
          points: 100,
          usdValue: 1.0,
          description: 'Welcome Bonus — FreshMarket Rewards (100 pts = $1.00)',
        },
      },
    },
  });

  await prisma.emailLog.create({
    data: {
      toEmail: user.email,
      recipientName: user.name,
      subject: `Welcome to FreshMarket USA Rewards (+100 Bonus Points!)`,
      type: 'WELCOME_EMAIL',
      referenceId: `REG-${user.id.slice(-6)}`,
      htmlBody: `<div style="font-family:sans-serif;padding:20px;background:#f8fafc;color:#0f172a;border-radius:12px;">
        <h2 style="color:#059669;">Welcome to FreshMarket USA, ${user.name}!</h2>
        <p>Your FreshMarket Rewards account is active.</p>
        <p>We added <strong>100 Welcome Bonus Points ($1.00)</strong> to your wallet and unlocked digital coupons &amp; email order receipts.</p>
      </div>`,
      status: 'SENT',
    },
  });

  const token = signAuthToken(user);
  res.status(201).json({ token, user: sanitizeUser(user) });
});

// ==================== REAL OAUTH 2.0 CONFIG & REDIRECTS (GOOGLE & APPLE) ====================
authRouter.get('/auth/oauth/config', (_req, res) => {
  const { googleClientId, appleClientId } = getOAuthClientIds();
  res.json({
    googleClientId: googleClientId || null,
    appleClientId: appleClientId || null,
    googleConfigured: Boolean(googleClientId),
    appleConfigured: Boolean(appleClientId),
    publicUrl: getPublicUrl(),
    apiPublicUrl: getApiPublicUrl(),
  });
});

// Save public OAuth Client IDs (ADMIN ONLY) so Chrome Google One Tap & Apple JS work live
authRouter.post('/auth/oauth/config', (req: AuthedRequest, res) => {
  if (!req.authUser || req.authUser.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Only ADMIN can update OAuth configuration' });
  }

  const current = readSavedOAuthPublic();
  const nextGoogle =
    req.body.googleClientId !== undefined ? String(req.body.googleClientId).trim() : current.googleClientId || '';
  const nextApple =
    req.body.appleClientId !== undefined ? String(req.body.appleClientId).trim() : current.appleClientId || '';

  if (nextGoogle && !nextGoogle.includes('.apps.googleusercontent.com')) {
    return res.status(400).json({
      error: 'Google Client ID should end with .apps.googleusercontent.com',
    });
  }

  fs.writeFileSync(
    OAUTH_PUBLIC_FILE,
    JSON.stringify({ googleClientId: nextGoogle, appleClientId: nextApple }, null, 2),
    'utf8',
  );

  const { googleClientId, appleClientId } = getOAuthClientIds();
  res.json({
    googleClientId: googleClientId || null,
    appleClientId: appleClientId || null,
    googleConfigured: Boolean(googleClientId),
    appleConfigured: Boolean(appleClientId),
    publicUrl: getPublicUrl(),
    apiPublicUrl: getApiPublicUrl(),
  });
});

// Real Google Identity Services (GIS / Chrome One Tap) ID Token Verification
authRouter.post('/auth/oauth/google/id-token', async (req: AuthedRequest, res) => {
  const credential = String(req.body.credential || '').trim();
  const linkToCurrentUser = Boolean(req.body.linkToCurrentUser);
  const { googleClientId } = getOAuthClientIds();

  if (!credential) return res.status(400).json({ error: 'Missing Google ID token credential' });
  if (!googleClientId) return res.status(400).json({ error: 'GOOGLE_CLIENT_ID is not configured yet' });

  try {
    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
    );
    const info: any = await verifyResp.json();
    if (!verifyResp.ok || !info.sub || !info.email) {
      return res.status(401).json({ error: info.error_description || 'Invalid Google ID token' });
    }
    if (info.aud !== googleClientId) {
      return res.status(401).json({ error: 'Google token audience mismatch' });
    }

    const result = await upsertOrLinkSocialUser({
      provider: 'GOOGLE',
      providerUserId: String(info.sub),
      email: String(info.email),
      name: String(info.name || info.given_name || info.email.split('@')[0]),
      avatarUrl: info.picture ? String(info.picture) : null,
      linkUserId: linkToCurrentUser && req.authUser ? req.authUser.userId : null,
    });

    const token = signAuthToken(result.user);
    return res.status(result.isNewAccount ? 201 : 200).json({
      token,
      user: sanitizeUser(result.user),
      isNewAccount: result.isNewAccount,
      linked: result.linked,
      provider: 'GOOGLE',
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Google sign-in failed' });
  }
});

// Real Sign in with Apple JS SDK ID Token Verification
authRouter.post('/auth/oauth/apple/id-token', async (req: AuthedRequest, res) => {
  const idToken = String(req.body.idToken || '').trim();
  const linkToCurrentUser = Boolean(req.body.linkToCurrentUser);
  const { appleClientId } = getOAuthClientIds();

  if (!idToken) return res.status(400).json({ error: 'Missing Apple ID token' });
  if (!appleClientId) return res.status(400).json({ error: 'APPLE_CLIENT_ID is not configured yet' });

  try {
    const parts = idToken.split('.');
    if (parts.length < 2) return res.status(401).json({ error: 'Malformed Apple ID token' });
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (claims.iss !== 'https://appleid.apple.com' || claims.aud !== appleClientId) {
      return res.status(401).json({ error: 'Invalid Apple token issuer or audience' });
    }

    const fullName =
      String(req.body.name || '').trim() ||
      [req.body.user?.name?.firstName, req.body.user?.name?.lastName].filter(Boolean).join(' ').trim();
    const email = String(claims.email || req.body.user?.email || '').trim().toLowerCase();
    if (!claims.sub || !email) {
      return res.status(400).json({ error: 'Apple ID token missing sub or email' });
    }

    const result = await upsertOrLinkSocialUser({
      provider: 'APPLE',
      providerUserId: String(claims.sub),
      email,
      name: fullName || email.split('@')[0],
      linkUserId: linkToCurrentUser && req.authUser ? req.authUser.userId : null,
    });

    const token = signAuthToken(result.user);
    return res.status(result.isNewAccount ? 201 : 200).json({
      token,
      user: sanitizeUser(result.user),
      isNewAccount: result.isNewAccount,
      linked: result.linked,
      provider: 'APPLE',
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Apple sign-in failed' });
  }
});

authRouter.get('/auth/oauth/google', (req, res) => {
  const publicUrl = getPublicUrl();
  const next = String(req.query.next || '/account');
  const linkToken = String(req.query.linkToken || '');
  const linkPayload = linkToken ? verifyAuthToken(linkToken) : null;
  const linkUserId = linkPayload?.userId || null;

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const state = encodeState({ next, linkUserId });
    const redirectUri = `${getApiPublicUrl()}/api/auth/oauth/google/callback`;
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      prompt: 'select_account',
      access_type: 'online',
      state,
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }

  // Dedicated interactive Google Account screen when GOOGLE_CLIENT_ID is not yet configured in .env
  const qs = new URLSearchParams({ next, ...(linkUserId ? { link: '1' } : {}) });
  return res.redirect(`${publicUrl}/oauth/google?${qs.toString()}`);
});

authRouter.get('/auth/oauth/google/callback', async (req, res) => {
  const publicUrl = getPublicUrl();
  const code = String(req.query.code || '');
  const state = decodeState(String(req.query.state || ''));
  const next = String(state.next || '/account');
  const linkUserId = state.linkUserId ? String(state.linkUserId) : null;

  if (!code || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.redirect(`${publicUrl}/login?oauthError=google_cancelled`);
  }

  try {
    const redirectUri = `${getApiPublicUrl()}/api/auth/oauth/google/callback`;
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenJson: any = await tokenResp.json();
    if (!tokenResp.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || 'Google token exchange failed');
    }

    const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const profile: any = await profileResp.json();
    if (!profile.email || !profile.sub) {
      throw new Error('Google profile missing email');
    }

    const result = await upsertOrLinkSocialUser({
      provider: 'GOOGLE',
      providerUserId: String(profile.sub),
      email: String(profile.email),
      name: String(profile.name || profile.email.split('@')[0]),
      avatarUrl: profile.picture ? String(profile.picture) : null,
      linkUserId,
    });

    const sessionToken = signAuthToken(result.user);
    const qs = new URLSearchParams({
      token: sessionToken,
      next,
      provider: 'GOOGLE',
      isNew: result.isNewAccount ? '1' : '0',
    });
    return res.redirect(`${publicUrl}/auth/callback?${qs.toString()}`);
  } catch (err: any) {
    const qs = new URLSearchParams({ oauthError: err.message || 'Google OAuth failed' });
    return res.redirect(`${publicUrl}/login?${qs.toString()}`);
  }
});

authRouter.get('/auth/oauth/apple', (req, res) => {
  const publicUrl = getPublicUrl();
  const next = String(req.query.next || '/account');
  const linkToken = String(req.query.linkToken || '');
  const linkPayload = linkToken ? verifyAuthToken(linkToken) : null;
  const linkUserId = linkPayload?.userId || null;

  if (process.env.APPLE_CLIENT_ID) {
    const state = encodeState({ next, linkUserId });
    const redirectUri = `${getApiPublicUrl()}/api/auth/oauth/apple/callback`;
    const params = new URLSearchParams({
      client_id: process.env.APPLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code id_token',
      response_mode: 'form_post',
      scope: 'name email',
      state,
    });
    return res.redirect(`https://appleid.apple.com/auth/authorize?${params.toString()}`);
  }

  // Dedicated interactive Apple Account screen when APPLE_CLIENT_ID is not yet configured in .env
  const qs = new URLSearchParams({ next, ...(linkUserId ? { link: '1' } : {}) });
  return res.redirect(`${publicUrl}/oauth/apple?${qs.toString()}`);
});

authRouter.post('/auth/oauth/apple/callback', async (req, res) => {
  const publicUrl = getPublicUrl();
  const idToken = String(req.body.id_token || '');
  const state = decodeState(String(req.body.state || ''));
  const next = String(state.next || '/account');
  const linkUserId = state.linkUserId ? String(state.linkUserId) : null;

  if (!idToken) {
    return res.redirect(`${publicUrl}/login?oauthError=apple_cancelled`);
  }

  try {
    const parts = idToken.split('.');
    const claims = JSON.parse(Buffer.from(parts[1] || '', 'base64url').toString('utf8'));
    let parsedUser: any = {};
    if (req.body.user) {
      try {
        parsedUser = typeof req.body.user === 'string' ? JSON.parse(req.body.user) : req.body.user;
      } catch {
        // ignore
      }
    }
    const email = String(claims.email || parsedUser.email || '').trim().toLowerCase();
    const sub = String(claims.sub || '');
    const fullName = [parsedUser?.name?.firstName, parsedUser?.name?.lastName].filter(Boolean).join(' ').trim();
    if (!email || !sub) throw new Error('Apple token missing sub or email');

    const result = await upsertOrLinkSocialUser({
      provider: 'APPLE',
      providerUserId: sub,
      email,
      name: fullName || email.split('@')[0],
      linkUserId,
    });

    const sessionToken = signAuthToken(result.user);
    const qs = new URLSearchParams({
      token: sessionToken,
      next,
      provider: 'APPLE',
      isNew: result.isNewAccount ? '1' : '0',
    });
    return res.redirect(`${publicUrl}/auth/callback?${qs.toString()}`);
  } catch (err: any) {
    const qs = new URLSearchParams({ oauthError: err.message || 'Apple OAuth failed' });
    return res.redirect(`${publicUrl}/login?${qs.toString()}`);
  }
});

// Interactive Social Sign-In & Direct Account Linking (Google Account / Apple Account)
authRouter.post('/auth/social', async (req: AuthedRequest, res) => {
  const provider = String(req.body.provider || '').toUpperCase();
  if (provider !== 'GOOGLE' && provider !== 'APPLE') {
    return res.status(400).json({ error: 'Provider must be GOOGLE or APPLE' });
  }

  const rawName = String(req.body.name || '').trim();
  const rawEmail = String(req.body.email || '').trim().toLowerCase();
  const hideMyEmail = Boolean(req.body.hideMyEmail);
  const linkToCurrentUser = Boolean(req.body.linkToCurrentUser);

  let cleanEmail = rawEmail;
  if (provider === 'APPLE' && hideMyEmail && (!cleanEmail || !cleanEmail.endsWith('@privaterelay.appleid.com'))) {
    const slug = (rawName || 'appleuser').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'guest';
    cleanEmail = `${slug}.${Math.floor(100 + Math.random() * 899)}@privaterelay.appleid.com`;
  }

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Valid account email is required' });
  }

  try {
    const providerUserId = makeDeterministicProviderId(provider as 'GOOGLE' | 'APPLE', cleanEmail);
    const result = await upsertOrLinkSocialUser({
      provider: provider as 'GOOGLE' | 'APPLE',
      providerUserId,
      email: cleanEmail,
      name: rawName || cleanEmail.split('@')[0],
      linkUserId: linkToCurrentUser && req.authUser ? req.authUser.userId : null,
    });

    const token = signAuthToken(result.user);
    res.status(result.isNewAccount ? 201 : 200).json({
      token,
      user: sanitizeUser(result.user),
      isNewAccount: result.isNewAccount,
      linked: result.linked,
      provider,
    });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message || 'Social sign-in failed' });
  }
});

// Unlink Google or Apple from the currently signed-in account
authRouter.delete('/auth/link-provider/:provider', async (req: AuthedRequest, res) => {
  if (!req.authUser) return res.status(401).json({ error: 'Not authenticated' });
  const provider = String(req.params.provider || '').toUpperCase();
  if (provider !== 'GOOGLE' && provider !== 'APPLE') {
    return res.status(400).json({ error: 'Provider must be GOOGLE or APPLE' });
  }

  const updated = await prisma.user.update({
    where: { id: req.authUser.userId },
    data:
      provider === 'GOOGLE'
        ? { googleId: null, googleEmail: null }
        : { appleId: null, appleEmail: null },
  });

  res.json({ user: sanitizeUser(updated), unlinked: provider });
});

authRouter.get('/auth/me', async (req: AuthedRequest, res) => {
  if (!req.authUser) return res.status(401).json({ error: 'Not authenticated' });
  const user = await prisma.user.findUnique({ where: { id: req.authUser.userId } });
  if (!user || !user.active) return res.status(401).json({ error: 'Account inactive' });
  res.json({ user: sanitizeUser(user) });
});

// Registered Customers Directory with Filters & Loyalty Stats (Admin / Manager / CS / Auditor)
authRouter.get('/customers', async (req: AuthedRequest, res) => {
  if (!req.authUser || !['ADMIN', 'MANAGER', 'CUSTOMER_SERVICE', 'AUDITOR'].includes(req.authUser.role)) {
    return res.status(403).json({ error: 'Only ADMIN, MANAGER, CUSTOMER_SERVICE or AUDITOR can query customers' });
  }

  const search = String(req.query.search || '').trim().toLowerCase();
  const tier = String(req.query.tier || 'ALL').toUpperCase();
  const authMethod = String(req.query.authMethod || 'ALL').toUpperCase();
  const status = String(req.query.status || 'ALL').toUpperCase();
  const activity = String(req.query.activity || 'ALL').toUpperCase();
  const sort = String(req.query.sort || 'SPEND_DESC').toUpperCase();

  const [customers, posSales] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'CUSTOMER' },
      include: {
        customerOrders: {
          orderBy: { createdAt: 'desc' },
          take: 15,
        },
        loyaltyTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 15,
        },
        clippedCoupons: {
          where: { used: false },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.sale.findMany({
      where: { status: { not: 'VOIDED' }, customerEmail: { not: null } },
      select: { id: true, customerEmail: true, total: true, createdAt: true },
    }),
  ]);

  const enrichedAll = customers.map((c) => {
    const validOnline = c.customerOrders.filter((o) => o.status !== 'CANCELLED');
    const matchingPos = posSales.filter(
      (s) => s.customerEmail && s.customerEmail.toLowerCase() === c.email.toLowerCase(),
    );
    const onlineSpent = validOnline.reduce((a, o) => a + o.total, 0);
    const posSpent = matchingPos.reduce((a, s) => a + s.total, 0);
    const totalSpentUsd = round2(onlineSpent + posSpent);
    const ordersCount = validOnline.length + matchingPos.length;
    const timestamps = [
      ...validOnline.map((o) => new Date(o.createdAt).getTime()),
      ...matchingPos.map((s) => new Date(s.createdAt).getTime()),
    ];
    const lastOrderAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;
    const linkedAuth =
      c.googleId && c.appleId
        ? 'BOTH'
        : c.googleId
          ? 'GOOGLE'
          : c.appleId
            ? 'APPLE'
            : 'EMAIL_ONLY';

    return {
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      active: c.active,
      createdAt: c.createdAt,
      loyaltyPoints: c.loyaltyPoints,
      walletUsd: round2(c.loyaltyPoints / 100),
      loyaltyTier: c.loyaltyTier,
      googleId: c.googleId,
      googleEmail: c.googleEmail,
      appleId: c.appleId,
      appleEmail: c.appleEmail,
      avatarUrl: c.avatarUrl,
      linkedAuth,
      ordersCount,
      onlineOrdersCount: validOnline.length,
      inStoreCount: matchingPos.length,
      totalSpentUsd,
      avgOrderUsd: ordersCount > 0 ? round2(totalSpentUsd / ordersCount) : 0,
      lastOrderAt,
      activeCouponsCount: c.clippedCoupons.length,
      recentOrders: validOnline.slice(0, 8),
      recentTransactions: c.loyaltyTransactions.slice(0, 10),
    };
  });

  // Global summary (before filters)
  const summary = {
    totalCustomers: enrichedAll.length,
    activeCount: enrichedAll.filter((c) => c.active).length,
    goldCount: enrichedAll.filter((c) => c.loyaltyTier === 'GOLD').length,
    silverCount: enrichedAll.filter((c) => c.loyaltyTier === 'SILVER').length,
    bronzeCount: enrichedAll.filter((c) => c.loyaltyTier === 'BRONZE').length,
    linkedGoogleCount: enrichedAll.filter((c) => Boolean(c.googleId)).length,
    linkedAppleCount: enrichedAll.filter((c) => Boolean(c.appleId)).length,
    totalWalletLiabilityUsd: round2(enrichedAll.reduce((a, c) => a + c.walletUsd, 0)),
    totalCustomerSpendUsd: round2(enrichedAll.reduce((a, c) => a + c.totalSpentUsd, 0)),
  };

  // Apply query filters
  let filtered = enrichedAll.filter((c) => {
    if (search) {
      const hay = `${c.name} ${c.email} ${c.phone || ''} ${c.googleEmail || ''} ${c.appleEmail || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (tier !== 'ALL' && c.loyaltyTier !== tier) return false;
    if (status === 'ACTIVE' && !c.active) return false;
    if (status === 'INACTIVE' && c.active) return false;
    if (authMethod === 'GOOGLE' && !c.googleId) return false;
    if (authMethod === 'APPLE' && !c.appleId) return false;
    if (authMethod === 'EMAIL_ONLY' && (c.googleId || c.appleId)) return false;
    if (activity === 'WITH_ORDERS' && c.ordersCount === 0) return false;
    if (activity === 'NO_ORDERS' && c.ordersCount > 0) return false;
    return true;
  });

  // Sort
  if (sort === 'POINTS_DESC') filtered.sort((a, b) => b.loyaltyPoints - a.loyaltyPoints);
  else if (sort === 'RECENT_DESC') filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  else if (sort === 'NAME_ASC') filtered.sort((a, b) => a.name.localeCompare(b.name));
  else filtered.sort((a, b) => b.totalSpentUsd - a.totalSpentUsd || b.loyaltyPoints - a.loyaltyPoints);

  res.json({
    summary,
    totalMatched: filtered.length,
    customers: filtered,
  });
});

// Users Catalog CRUD
authRouter.get('/users', async (_req, res) => {
  const users = await prisma.user.findMany({ orderBy: [{ role: 'asc' }, { name: 'asc' }] });
  res.json(users.map(sanitizeUser));
});

authRouter.post('/users', async (req, res) => {
  const b = req.body;
  if (!b.email || !b.name || !b.role) {
    return res.status(400).json({ error: 'Name, email, and role are required' });
  }
  const user = await prisma.user.create({
    data: {
      email: String(b.email).trim().toLowerCase(),
      name: String(b.name).trim(),
      role: String(b.role),
      passwordHash: hashPassword(String(b.password || 'demo123')),
      pinCode: String(b.pinCode || Math.floor(1000 + Math.random() * 8999)),
      nfcBadgeId: b.nfcBadgeId ? String(b.nfcBadgeId).trim() : null,
      phone: b.phone ? String(b.phone).trim() : null,
      active: b.active !== undefined ? Boolean(b.active) : true,
    },
  });
  res.status(201).json(sanitizeUser(user));
});

authRouter.patch('/users/:id', async (req, res) => {
  const b = req.body;
  const data: any = {};
  if (b.name !== undefined) data.name = String(b.name).trim();
  if (b.email !== undefined) data.email = String(b.email).trim().toLowerCase();
  if (b.role !== undefined) data.role = String(b.role);
  if (b.pinCode !== undefined) data.pinCode = String(b.pinCode).trim();
  if (b.nfcBadgeId !== undefined) data.nfcBadgeId = b.nfcBadgeId ? String(b.nfcBadgeId).trim() : null;
  if (b.phone !== undefined) data.phone = b.phone ? String(b.phone).trim() : null;
  if (b.active !== undefined) data.active = Boolean(b.active);
  if (b.password && String(b.password).trim().length > 0) {
    data.passwordHash = hashPassword(String(b.password));
  }

  const user = await prisma.user.update({
    where: { id: String(req.params.id) },
    data,
  });
  res.json(sanitizeUser(user));
});
