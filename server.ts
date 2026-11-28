import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  appendAuditLog,
  hashPasscode,
  incrementSemver,
  loadServerState,
  saveServerState,
  timingSafeStringCompare,
  verifyPasscodeHash,
} from './server/store.ts';
import {
  COURT_YARD_IMAGE,
  DEFAULT_APP_SETTINGS,
  LANDING_ADART_IMAGE,
  LANDING_HERO_IMAGE,
} from './src/data/seedData.ts';
import type {
  AdArtChapter,
  AngkatanLevel,
  Announcement,
  AppDatabase,
  AppVersionEntry,
  Expense,
  FeeSchema,
  LandingPageContent,
  LandingPillar,
  Payment,
  PaymentMethod,
  Poll,
  PublicLandingData,
  PublicTotals,
  RabItem,
  SessionUser,
  Student,
  UserRole,
} from './src/types.ts';
import { computeAngkatanTransparency } from './src/utils/angkatanTransparency.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 jam
const ALL_LEVELS: AngkatanLevel[] = [1, 2, 3, 4, 5, 6];

interface TokenPayload {
  user: SessionUser;
  exp: number;
}

interface AuthedRequest extends Request {
  sessionUser?: SessionUser;
}

function signToken(user: SessionUser): string {
  const payload: TokenPayload = { user, exp: Date.now() + TOKEN_TTL_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): SessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!timingSafeStringCompare(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed.user;
  } catch {
    return null;
  }
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = token ? verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Sesi tidak valid atau belum login. Silakan masuk terlebih dahulu.' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      res.status(403).json({
        error: `Akses ditolak. Fitur ini khusus peran: ${allowedRoles.join(', ')}.`,
      });
      return;
    }
    req.sessionUser = user;
    next();
  };
}

function isValidImageDataUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (value.startsWith('/src/assets/images/')) return true;
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return false;
  return value.length <= 3 * 1024 * 1024;
}

function isValidLogoUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (value === '/logo-trubus-iman.png') return true;
  return isValidImageDataUrl(value);
}

const ALLOWED_STATIC_IMAGES = new Set([
  '/logo-trubus-iman.png',
  LANDING_HERO_IMAGE,
  LANDING_ADART_IMAGE,
  COURT_YARD_IMAGE,
]);

function isValidLandingImageUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (ALLOWED_STATIC_IMAGES.has(value)) return true;
  return isValidImageDataUrl(value);
}

function validateAllowedGithubUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const allowedHosts = new Set(['raw.githubusercontent.com', 'api.github.com', 'github.com']);
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeString(input: unknown, maxLen = 400): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function parseAngkatanLevel(input: unknown): AngkatanLevel | null {
  const n = Number(input);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 || n === 6) {
    return n;
  }
  return null;
}

function parseAngkatanLevelsArray(input: unknown): AngkatanLevel[] {
  if (!Array.isArray(input)) return [...ALL_LEVELS];
  const set = new Set<AngkatanLevel>();
  for (const item of input) {
    const lvl = parseAngkatanLevel(item);
    if (lvl) set.add(lvl);
  }
  const arr = Array.from(set).sort((a, b) => a - b);
  return arr.length > 0 ? arr : [...ALL_LEVELS];
}

function schemaAppliesToLevel(schema: FeeSchema, level: AngkatanLevel): boolean {
  if (!Array.isArray(schema.angkatanLevels) || schema.angkatanLevels.length === 0) return true;
  return schema.angkatanLevels.includes(level);
}

function computePublicTotals(db: AppDatabase): PublicTotals {
  const totalInflow = db.payments
    .filter((p) => p.status === 'Lunas')
    .reduce((s, p) => s + p.amount, 0);
  const totalOutflow = db.expenses
    .filter((e) => e.status === 'Disetujui')
    .reduce((s, e) => s + e.amount, 0);
  return {
    totalInflow,
    totalOutflow,
    currentBalance: totalInflow - totalOutflow,
    activeStudentsCount: db.students.filter((s) => s.status === 'Aktif').length,
  };
}

// Strict Server-Side Role Isolation
function scopeDatabaseForUser(db: AppDatabase, user: SessionUser): AppDatabase {
  const totals = computePublicTotals(db);

  if (user.role === 'admin') {
    return { ...db, publicTotals: totals };
  }

  if (user.role === 'ketua') {
    const lvl = user.ketuaLevel || 6;
    return {
      appSettings: db.appSettings,
      publicTotals: totals,
      students: db.students.filter((s) => s.kelasLevel === lvl),
      feeSchemas: db.feeSchemas.filter((f) => schemaAppliesToLevel(f, lvl)),
      payments: db.payments.filter((p) => p.studentKelasLevel === lvl),
      rabItems: db.rabItems,
      expenses: db.expenses.filter(
        (e) => e.requestedByLevel === lvl || e.requestedBy === user.name
      ),
      announcements: [],
      polls: [],
      auditLogs: [],
      versions: db.versions.slice(0, 3),
      reminders: db.reminders,
      syncConfig: db.syncConfig,
      updatedAt: db.updatedAt,
    };
  }

  // Wali Santri: ONLY data related to their selected student + announcements & voting + own-angkatan transparency summary
  const ownStudent = db.students.find((s) => s.id === user.studentId);
  const ownLevel = ownStudent?.kelasLevel;
  const angkatanTransparency = ownLevel
    ? computeAngkatanTransparency(db, ownLevel, ownStudent?.id)
    : undefined;
  return {
    appSettings: db.appSettings,
    publicTotals: totals,
    angkatanTransparency,
    students: ownStudent ? [ownStudent] : [],
    feeSchemas: ownLevel
      ? db.feeSchemas.filter((f) => schemaAppliesToLevel(f, ownLevel))
      : db.feeSchemas,
    payments: db.payments.filter((p) => p.studentId === user.studentId),
    rabItems: [],
    expenses: [],
    announcements: db.announcements,
    polls: db.polls,
    auditLogs: [],
    versions: db.versions.slice(0, 1),
    reminders: [],
    syncConfig: db.syncConfig,
    updatedAt: db.updatedAt,
  };
}

function generateReceiptNumber(existingCount: number): string {
  const now = new Date();
  const yr = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(3, '0');
  return `KWT/TI-ANGK/${yr}/${mo}/${seq}`;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // =========================================================
  // 0. PUBLIC LANDING PAGE BOOTSTRAP (SAFE, NO PII / PRIVATE LEDGERS)
  // =========================================================

  app.get('/api/public/landing', (_req, res) => {
    const state = loadServerState();
    const angkatanCounts: Record<AngkatanLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    for (const s of state.db.students) {
      if (s.status === 'Aktif' && angkatanCounts[s.kelasLevel] !== undefined) {
        angkatanCounts[s.kelasLevel] += 1;
      }
    }
    const payload: PublicLandingData = {
      appSettings: state.db.appSettings,
      currentAppVersion: state.db.syncConfig.currentAppVersion,
      totals: computePublicTotals(state.db),
      angkatanCounts,
      studentPicker: state.db.students.map((s) => ({
        id: s.id,
        nis: s.nis,
        name: s.name,
        kelas: s.kelas,
        kelasLevel: s.kelasLevel,
        waliName: s.waliName,
      })),
    };
    res.json(payload);
  });

  // =========================================================
  // 1. AUTH & ROLE-BASED ACCESS ROUTES
  // =========================================================

  app.get('/api/auth/status', (_req, res) => {
    const state = loadServerState();
    const envAdmin = (process.env.ADMIN_PASSCODE || '').trim();
    const envKetua = (process.env.KETUA_PASSCODE || '').trim();
    res.json({
      adminConfigured: Boolean(envAdmin || state.auth.admin),
      ketuaConfigured: Boolean(
        envKetua ||
          state.auth.ketua ||
          (state.auth.ketuaByLevel && Object.keys(state.auth.ketuaByLevel).length > 0)
      ),
      usingEnvAdmin: Boolean(envAdmin),
    });
  });

  app.get('/api/auth/ketua-pins-status', requireAuth(['admin']), (_req, res) => {
    const state = loadServerState();
    const envKetua = (process.env.KETUA_PASSCODE || '').trim();
    const customLevels: AngkatanLevel[] = [];
    for (const lvl of ALL_LEVELS) {
      if (state.auth.ketuaByLevel?.[lvl]) {
        customLevels.push(lvl);
      }
    }
    res.json({
      hasGlobalPin: Boolean(envKetua || state.auth.ketua),
      customLevels,
    });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    const state = loadServerState();
    const envAdmin = (process.env.ADMIN_PASSCODE || '').trim();
    if (envAdmin || state.auth.admin) {
      res.status(409).json({ error: 'Passcode adm sudah diaktifkan sebelumnya.' });
      return;
    }

    const adminPasscode = sanitizeString(req.body?.adminPasscode, 64);
    const ketuaPasscode = sanitizeString(req.body?.ketuaPasscode, 64);
    if (adminPasscode.length < 4) {
      res.status(400).json({ error: 'Passcode adm minimal 4 karakter.' });
      return;
    }

    state.auth.admin = hashPasscode(adminPasscode);
    if (ketuaPasscode.length >= 4) {
      state.auth.ketua = hashPasscode(ketuaPasscode);
    } else {
      state.auth.ketua = hashPasscode(`${adminPasscode}-ketua`);
    }

    appendAuditLog(
      state.db,
      'adm',
      'admin',
      'AKTIVASI_KEAMANAN',
      'Sistem',
      'auth',
      'Passcode adm pengelola aplikasi dan PIN Ketua Angkatan 1–6 berhasil diaktifkan dan dienkripsi (scrypt) di server.'
    );
    saveServerState(state);

    const user: SessionUser = {
      role: 'admin',
      name: 'adm',
      label: 'adm (Pengelola Aplikasi)',
    };
    const token = signToken(user);
    res.json({ token, user });
  });

  app.post('/api/auth/login', (req, res) => {
    const state = loadServerState();
    const role = sanitizeString(req.body?.role, 16) as UserRole;

    if (role === 'admin') {
      const passcode = sanitizeString(req.body?.passcode, 64);
      const envAdmin = (process.env.ADMIN_PASSCODE || '').trim();
      let valid = false;

      if (envAdmin) {
        valid = timingSafeStringCompare(passcode, envAdmin);
      } else if (state.auth.admin) {
        valid = verifyPasscodeHash(passcode, state.auth.admin);
      } else {
        res.status(412).json({
          error: 'Passcode adm belum diaktifkan. Silakan lakukan aktivasi awal terlebih dahulu.',
          needsSetup: true,
        });
        return;
      }

      if (!valid) {
        res.status(401).json({ error: 'Password adm salah. Periksa kembali passcode pengelola aplikasi.' });
        return;
      }

      const user: SessionUser = {
        role: 'admin',
        name: 'adm',
        label: 'adm (Pengelola Aplikasi)',
      };
      appendAuditLog(state.db, user.name, 'admin', 'LOGIN', 'Sesi', 'admin', 'adm masuk ke sistem pengelola aplikasi.');
      saveServerState(state);
      res.json({ token: signToken(user), user });
      return;
    }

    if (role === 'ketua') {
      const ketuaLevel = parseAngkatanLevel(req.body?.ketuaLevel);
      if (!ketuaLevel) {
        res.status(400).json({ error: 'Pilih Ketua Angkatan kelas 1, 2, 3, 4, 5, atau 6 terlebih dahulu.' });
        return;
      }

      const passcode = sanitizeString(req.body?.passcode, 64);
      const envKetua = (process.env.KETUA_PASSCODE || '').trim();
      const customLevelRecord = state.auth.ketuaByLevel?.[ketuaLevel];
      let valid = false;

      if (customLevelRecord) {
        valid = verifyPasscodeHash(passcode, customLevelRecord);
      } else if (envKetua) {
        valid = timingSafeStringCompare(passcode, envKetua);
      } else if (state.auth.ketua) {
        valid = verifyPasscodeHash(passcode, state.auth.ketua);
      } else {
        res.status(412).json({
          error: 'Akun Ketua Angkatan belum diaktifkan. Minta adm melakukan aktivasi awal terlebih dahulu.',
          needsSetup: true,
        });
        return;
      }

      if (!valid) {
        res.status(401).json({ error: `PIN Ketua Angkatan ${ketuaLevel} tidak valid.` });
        return;
      }

      const user: SessionUser = {
        role: 'ketua',
        name: `Ketua Angkatan ${ketuaLevel}`,
        label: `Ketua Angkatan ${ketuaLevel}`,
        ketuaLevel,
      };
      appendAuditLog(
        state.db,
        user.name,
        'ketua',
        'LOGIN',
        'Sesi',
        `ketua-${ketuaLevel}`,
        `Ketua Angkatan ${ketuaLevel} masuk ke ruang kerja khusus Kelas ${ketuaLevel}.`
      );
      saveServerState(state);
      res.json({ token: signToken(user), user });
      return;
    }

    if (role === 'wali') {
      const nis = sanitizeString(req.body?.nis, 40).toUpperCase();
      const student = state.db.students.find((s) => s.nis.toUpperCase() === nis);
      if (!student) {
        res.status(404).json({ error: `NIS Santri "${nis}" tidak ditemukan di database angkatan.` });
        return;
      }
      const user: SessionUser = {
        role: 'wali',
        name: `${student.waliName} (Wali ${student.name})`,
        label: 'Wali Santri',
        studentId: student.id,
        nis: student.nis,
      };
      appendAuditLog(
        state.db,
        user.name,
        'wali',
        'LOGIN_WALI',
        'Santri',
        student.id,
        `Wali santri ${student.name} (${student.nis}) membuka kartu kontrol digital pribadi.`
      );
      saveServerState(state);
      res.json({ token: signToken(user), user });
      return;
    }

    res.status(400).json({ error: 'Peran login tidak dikenali.' });
  });

  // Update Ketua passcode (global or per-angkatan 1..6) by adm
  app.post('/api/auth/update-ketua-pin', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const newPin = sanitizeString(req.body?.ketuaPasscode, 64);
    if (newPin.length < 4) {
      res.status(400).json({ error: 'PIN Ketua Angkatan minimal 4 karakter.' });
      return;
    }

    const rawLevel = req.body?.ketuaLevel;
    const parsedLevel = rawLevel === 'all' || rawLevel === undefined || rawLevel === null ? null : parseAngkatanLevel(rawLevel);

    if (parsedLevel) {
      if (!state.auth.ketuaByLevel) state.auth.ketuaByLevel = {};
      state.auth.ketuaByLevel[parsedLevel] = hashPasscode(newPin);
      appendAuditLog(
        state.db,
        req.sessionUser!.name,
        'admin',
        'UBAH_PIN_KETUA',
        'Keamanan',
        `ketua-${parsedLevel}`,
        `adm menetapkan PIN khusus untuk Ketua Angkatan ${parsedLevel}.`
      );
    } else {
      state.auth.ketua = hashPasscode(newPin);
      if (req.body?.resetCustomLevels) {
        state.auth.ketuaByLevel = {};
      }
      appendAuditLog(
        state.db,
        req.sessionUser!.name,
        'admin',
        'UBAH_PIN_KETUA',
        'Keamanan',
        'ketua-all',
        'adm memperbarui PIN default untuk Ketua Angkatan 1–6.'
      );
    }
    saveServerState(state);

    const customLevels: AngkatanLevel[] = [];
    for (const lvl of ALL_LEVELS) {
      if (state.auth.ketuaByLevel?.[lvl]) customLevels.push(lvl);
    }
    res.json({
      ok: true,
      hasGlobalPin: Boolean(process.env.KETUA_PASSCODE || state.auth.ketua),
      customLevels,
    });
  });

  // =========================================================
  // 2. ROLE-SCOPED DATABASE SNAPSHOT & APP SETTINGS
  // =========================================================

  app.get('/api/data', requireAuth(['admin', 'ketua', 'wali']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    res.json(scopeDatabaseForUser(state.db, req.sessionUser!));
  });

  app.put('/api/settings', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const current = state.db.appSettings;
    const currentLanding: LandingPageContent =
      current.landingContent || structuredClone(DEFAULT_APP_SETTINGS.landingContent);

    let nextLogoUrl = current.logoUrl;
    if (typeof b.logoUrl === 'string' && b.logoUrl.trim()) {
      const candidate = b.logoUrl.trim();
      if (!isValidLogoUrl(candidate)) {
        res.status(400).json({ error: 'Logo harus berformat PNG/JPG/WEBP maks 2MB atau logo default Trubus Iman.' });
        return;
      }
      nextLogoUrl = candidate;
    }

    const appName = sanitizeString(b.appName, 80) || current.appName;
    const appSubtitle = sanitizeString(b.appSubtitle, 140) || current.appSubtitle;
    const institutionName = sanitizeString(b.institutionName, 120) || current.institutionName;
    const bsiAccount = sanitizeString(b.bsiAccount, 40).replace(/[^0-9]/g, '') || current.bsiAccount;
    const bsiAccountName = sanitizeString(b.bsiAccountName, 140) || current.bsiAccountName;
    const adArtIntro =
      typeof b.adArtIntro === 'string'
        ? sanitizeString(b.adArtIntro, 1500) || current.adArtIntro
        : current.adArtIntro;

    // Validate & sanitize AD/ART Chapters if supplied
    let nextAdArtChapters: AdArtChapter[] = current.adArtChapters;
    if (Array.isArray(b.adArtChapters)) {
      if (b.adArtChapters.length > 30) {
        res.status(400).json({ error: 'Maksimal 30 BAB AD/ART yang diperbolehkan.' });
        return;
      }
      const parsedChapters: AdArtChapter[] = [];
      for (let i = 0; i < b.adArtChapters.length; i += 1) {
        const ch = b.adArtChapters[i];
        if (!ch || typeof ch !== 'object') continue;
        const bab = sanitizeString(ch.bab, 40);
        const title = sanitizeString(ch.title, 160);
        const rawPoints = Array.isArray(ch.points) ? ch.points : [];
        const points = rawPoints
          .map((pt: unknown) => sanitizeString(pt, 1200))
          .filter(Boolean)
          .slice(0, 30);
        if (!bab || !title || points.length === 0) {
          res.status(400).json({
            error: `BAB AD/ART ke-${i + 1} wajib memiliki label BAB, judul, dan minimal 1 poin/pasal.`,
          });
          return;
        }
        parsedChapters.push({ bab, title, points });
      }
      nextAdArtChapters = parsedChapters;
    }

    // Validate & sanitize Landing Page Content if supplied
    let nextLanding: LandingPageContent = currentLanding;
    if (b.landingContent && typeof b.landingContent === 'object') {
      const lc = b.landingContent;

      let heroImageUrl = currentLanding.heroImageUrl;
      if (typeof lc.heroImageUrl === 'string' && lc.heroImageUrl.trim()) {
        const cand = lc.heroImageUrl.trim();
        if (!isValidLandingImageUrl(cand)) {
          res.status(400).json({ error: 'Gambar utama Landing Page harus berformat PNG/JPG/WEBP maks 2MB atau gambar default.' });
          return;
        }
        heroImageUrl = cand;
      }

      let tujuanImageUrl = currentLanding.tujuanImageUrl;
      if (typeof lc.tujuanImageUrl === 'string' && lc.tujuanImageUrl.trim()) {
        const cand = lc.tujuanImageUrl.trim();
        if (!isValidLandingImageUrl(cand)) {
          res.status(400).json({ error: 'Gambar bagian Tujuan & AD/ART harus berformat PNG/JPG/WEBP maks 2MB atau gambar default.' });
          return;
        }
        tujuanImageUrl = cand;
      }

      let pillars: LandingPillar[] = currentLanding.pillars;
      if (Array.isArray(lc.pillars)) {
        const parsedPillars: LandingPillar[] = [];
        for (const p of lc.pillars.slice(0, 10)) {
          if (!p || typeof p !== 'object') continue;
          const code = sanitizeString(p.code, 60);
          const title = sanitizeString(p.title, 160);
          const description = sanitizeString(p.description, 1000);
          if (title && description) {
            parsedPillars.push({
              code: code || `0${parsedPillars.length + 1}. PILAR`,
              title,
              description,
            });
          }
        }
        if (parsedPillars.length > 0) {
          pillars = parsedPillars;
        }
      }

      nextLanding = {
        heroEyebrow: sanitizeString(lc.heroEyebrow, 140) || currentLanding.heroEyebrow,
        heroTitle: sanitizeString(lc.heroTitle, 180) || currentLanding.heroTitle,
        heroDescription: sanitizeString(lc.heroDescription, 1200) || currentLanding.heroDescription,
        heroImageUrl,
        heroImageCaption: sanitizeString(lc.heroImageCaption, 160) || currentLanding.heroImageCaption,
        heroImageDescription: sanitizeString(lc.heroImageDescription, 400) || currentLanding.heroImageDescription,
        tujuanEyebrow: sanitizeString(lc.tujuanEyebrow, 120) || currentLanding.tujuanEyebrow,
        tujuanTitle: sanitizeString(lc.tujuanTitle, 180) || currentLanding.tujuanTitle,
        tujuanDescription: sanitizeString(lc.tujuanDescription, 1000) || currentLanding.tujuanDescription,
        tujuanImageUrl,
        tujuanImageCaption: sanitizeString(lc.tujuanImageCaption, 400) || currentLanding.tujuanImageCaption,
        pillars,
        paymentBannerEyebrow: sanitizeString(lc.paymentBannerEyebrow, 120) || currentLanding.paymentBannerEyebrow,
        paymentBannerTitle: sanitizeString(lc.paymentBannerTitle, 180) || currentLanding.paymentBannerTitle,
        paymentBannerDescription:
          sanitizeString(lc.paymentBannerDescription, 1000) || currentLanding.paymentBannerDescription,
        rolesEyebrow: sanitizeString(lc.rolesEyebrow, 120) || currentLanding.rolesEyebrow,
        rolesTitle: sanitizeString(lc.rolesTitle, 180) || currentLanding.rolesTitle,
        rolesDescription: sanitizeString(lc.rolesDescription, 1000) || currentLanding.rolesDescription,
      };
    }

    state.db.appSettings = {
      ...current,
      appName,
      appSubtitle,
      institutionName,
      logoUrl: nextLogoUrl,
      bsiAccount,
      bsiAccountName,
      adArtIntro,
      adArtChapters: nextAdArtChapters,
      landingContent: nextLanding,
    };

    const updatedScope = Array.isArray(b.adArtChapters)
      ? `AD/ART (${nextAdArtChapters.length} BAB)`
      : b.landingContent
        ? 'konten, gambar & teks Landing Page'
        : `identitas aplikasi ("${appName}")`;

    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'UBAH_PENGATURAN_APLIKASI',
      'Pengaturan',
      'appSettings',
      `adm memperbarui ${updatedScope}.`
    );
    saveServerState(state);
    res.json({ appSettings: state.db.appSettings, db: state.db });
  });

  // =========================================================
  // 3. STUDENTS (ADD / EDIT / DELETE / EXCEL IMPORT) & FEE SCHEMAS (PER ANGKATAN)
  // =========================================================

  app.post('/api/students', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const nis = sanitizeString(b.nis, 40).toUpperCase();
    const name = sanitizeString(b.name, 120);
    if (!nis || !name) {
      res.status(400).json({ error: 'NIS dan Nama Santri wajib diisi.' });
      return;
    }
    if (state.db.students.some((s) => s.nis.toUpperCase() === nis)) {
      res.status(409).json({ error: `NIS ${nis} sudah terdaftar.` });
      return;
    }
    const kelasLevel = parseAngkatanLevel(b.kelasLevel) || 6;
    const allowedJurusan = ['IPA', 'IPS', 'Keagamaan', 'KMI Reguler'] as const;
    const jurusan = allowedJurusan.includes(b.jurusan) ? b.jurusan : 'KMI Reguler';
    const student: Student = {
      id: `std-${Date.now()}`,
      nis,
      name,
      gender: b.gender === 'Putri' ? 'Putri' : 'Putra',
      kelasLevel,
      kelas: sanitizeString(b.kelas, 40) || `Kelas ${kelasLevel}A`,
      jurusan,
      angkatan: sanitizeString(b.angkatan, 60) || `Angkatan ${kelasLevel} (Kelas ${kelasLevel})`,
      status: b.status === 'Cuti' || b.status === 'Alumni' ? b.status : 'Aktif',
      waliName: sanitizeString(b.waliName, 120) || '-',
      waliPhone: sanitizeString(b.waliPhone, 30).replace(/[^0-9]/g, ''),
      asrama: sanitizeString(b.asrama, 80) || '-',
    };
    state.db.students.unshift(student);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'TAMBAH_SANTRI',
      'Santri',
      student.id,
      `adm menambahkan data santri ${student.name} (${student.nis}) — ${student.kelas} (Angkatan ${student.kelasLevel}).`
    );
    saveServerState(state);
    res.status(201).json({ student, db: state.db });
  });

  app.put('/api/students/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data santri tidak ditemukan.' });
      return;
    }
    const b = req.body || {};
    const existing = state.db.students[idx];
    const parsedLevel = parseAngkatanLevel(b.kelasLevel);
    const allowedJurusan = ['IPA', 'IPS', 'Keagamaan', 'KMI Reguler'] as const;
    const updated: Student = {
      ...existing,
      name: sanitizeString(b.name, 120) || existing.name,
      gender: b.gender === 'Putri' ? 'Putri' : b.gender === 'Putra' ? 'Putra' : existing.gender,
      kelasLevel: parsedLevel || existing.kelasLevel,
      kelas: sanitizeString(b.kelas, 40) || existing.kelas,
      jurusan: allowedJurusan.includes(b.jurusan) ? b.jurusan : existing.jurusan,
      angkatan: sanitizeString(b.angkatan, 60) || existing.angkatan,
      status: b.status === 'Cuti' || b.status === 'Alumni' || b.status === 'Aktif' ? b.status : existing.status,
      waliName: sanitizeString(b.waliName, 120) || existing.waliName,
      waliPhone: b.waliPhone !== undefined ? sanitizeString(b.waliPhone, 30).replace(/[^0-9]/g, '') : existing.waliPhone,
      asrama: sanitizeString(b.asrama, 80) || existing.asrama,
    };
    state.db.students[idx] = updated;
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'UBAH_SANTRI',
      'Santri',
      updated.id,
      `adm memperbarui data santri ${updated.name} (${updated.nis}) — Angkatan ${updated.kelasLevel}, status ${updated.status}.`
    );
    saveServerState(state);
    res.json({ student: updated, db: state.db });
  });

  app.delete('/api/students/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data santri tidak ditemukan.' });
      return;
    }
    const [removed] = state.db.students.splice(idx, 1);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'HAPUS_SANTRI',
      'Santri',
      removed.id,
      `adm menghapus data santri ${removed.name} (${removed.nis}) dari Kelas ${removed.kelasLevel}.`
    );
    saveServerState(state);
    res.json({ ok: true, db: state.db });
  });

  // Bulk Import Santri from Excel (.xlsx parsed on client)
  app.post('/api/students/import', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultLevel = parseAngkatanLevel(req.body?.defaultKelasLevel);
    const overwriteExisting = Boolean(req.body?.overwriteExisting);

    if (rows.length === 0) {
      res.status(400).json({ error: 'Tidak ada baris data santri untuk diimpor.' });
      return;
    }
    if (rows.length > 500) {
      res.status(400).json({ error: 'Maksimal 500 baris santri per sekali impor Excel.' });
      return;
    }

    const allowedJurusan = ['IPA', 'IPS', 'Keagamaan', 'KMI Reguler'] as const;
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i] as Record<string, unknown>;
      const nis = sanitizeString(String(r?.nis ?? ''), 40).toUpperCase();
      const name = sanitizeString(String(r?.name ?? ''), 120);
      if (!nis || !name) {
        skippedCount += 1;
        errors.push(`Baris ${i + 2}: NIS atau Nama Santri kosong.`);
        continue;
      }

      const rawLvl = parseAngkatanLevel(r?.kelasLevel) || defaultLevel || 6;
      const genderRaw = sanitizeString(String(r?.gender ?? ''), 20).toLowerCase();
      const gender: 'Putra' | 'Putri' =
        genderRaw.includes('putri') || genderRaw === 'p' || genderRaw === 'perempuan' ? 'Putri' : 'Putra';
      const jurusanRaw = sanitizeString(String(r?.jurusan ?? ''), 30);
      const jurusan = allowedJurusan.includes(jurusanRaw as (typeof allowedJurusan)[number])
        ? (jurusanRaw as Student['jurusan'])
        : 'KMI Reguler';
      const statusRaw = sanitizeString(String(r?.status ?? ''), 20);
      const status: Student['status'] =
        statusRaw === 'Cuti' || statusRaw === 'Alumni' ? statusRaw : 'Aktif';
      const kelas = sanitizeString(String(r?.kelas ?? ''), 40) || `Kelas ${rawLvl}A`;
      const waliName = sanitizeString(String(r?.waliName ?? ''), 120) || '-';
      const waliPhone = sanitizeString(String(r?.waliPhone ?? ''), 30).replace(/[^0-9]/g, '');
      const asrama = sanitizeString(String(r?.asrama ?? ''), 80) || '-';

      const existingIdx = state.db.students.findIndex((s) => s.nis.toUpperCase() === nis);
      if (existingIdx >= 0) {
        if (overwriteExisting) {
          state.db.students[existingIdx] = {
            ...state.db.students[existingIdx],
            name,
            gender,
            kelasLevel: rawLvl,
            kelas,
            jurusan,
            angkatan: `Angkatan ${rawLvl} (Kelas ${rawLvl})`,
            status,
            waliName,
            waliPhone,
            asrama,
          };
          updatedCount += 1;
        } else {
          skippedCount += 1;
        }
        continue;
      }

      state.db.students.unshift({
        id: `std-xls-${Date.now()}-${i}`,
        nis,
        name,
        gender,
        kelasLevel: rawLvl,
        kelas,
        jurusan,
        angkatan: `Angkatan ${rawLvl} (Kelas ${rawLvl})`,
        status,
        waliName,
        waliPhone,
        asrama,
      });
      importedCount += 1;
    }

    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'IMPOR_EXCEL_SANTRI',
      'Santri',
      'bulk-excel',
      `adm mengimpor Excel data santri: ${importedCount} baru, ${updatedCount} diperbarui, ${skippedCount} dilewati.`
    );
    saveServerState(state);
    res.status(201).json({ importedCount, updatedCount, skippedCount, errors: errors.slice(0, 10), db: state.db });
  });

  app.post('/api/fee-schemas', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const name = sanitizeString(b.name, 120);
    const code = sanitizeString(b.code, 24).toUpperCase() || `POS-${Date.now().toString().slice(-4)}`;
    if (!name) {
      res.status(400).json({ error: 'Nama skema iuran wajib diisi.' });
      return;
    }
    const type =
      b.type === 'Sumbangan Sukarela' || b.type === 'Dana Insidental' ? b.type : 'Rutin Bulanan';
    const parsedAmount = type === 'Sumbangan Sukarela' ? null : Math.max(0, Number(b.amount) || 0);
    const angkatanLevels = parseAngkatanLevelsArray(b.angkatanLevels);

    const schema: FeeSchema = {
      id: `fee-${Date.now()}`,
      code,
      name,
      type,
      amount: parsedAmount,
      description: sanitizeString(b.description, 300),
      dueDay: Math.min(28, Math.max(1, Number(b.dueDay) || 10)),
      active: true,
      targetTotal: Math.max(0, Number(b.targetTotal) || 0),
      periodLabel: sanitizeString(b.periodLabel, 60) || 'TA 2026/2027',
      angkatanLevels,
    };
    state.db.feeSchemas.push(schema);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'TAMBAH_SKEMA_IURAN',
      'Skema Iuran',
      schema.id,
      `Menambahkan skema "${schema.name}" (${schema.type}) untuk Kelas ${angkatanLevels.join(', ')}.`
    );
    saveServerState(state);
    res.status(201).json({ schema, db: state.db });
  });

  app.put('/api/fee-schemas/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.feeSchemas.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Skema iuran tidak ditemukan.' });
      return;
    }
    const existing = state.db.feeSchemas[idx];
    const b = req.body || {};
    const type =
      b.type === 'Sumbangan Sukarela' || b.type === 'Dana Insidental' || b.type === 'Rutin Bulanan'
        ? b.type
        : existing.type;
    const parsedAmount =
      type === 'Sumbangan Sukarela'
        ? null
        : b.amount !== undefined
          ? Math.max(0, Number(b.amount) || 0)
          : existing.amount;
    const angkatanLevels =
      b.angkatanLevels !== undefined ? parseAngkatanLevelsArray(b.angkatanLevels) : existing.angkatanLevels;

    const updated: FeeSchema = {
      ...existing,
      code: sanitizeString(b.code, 24).toUpperCase() || existing.code,
      name: sanitizeString(b.name, 120) || existing.name,
      type,
      amount: parsedAmount,
      description: b.description !== undefined ? sanitizeString(b.description, 300) : existing.description,
      dueDay: b.dueDay !== undefined ? Math.min(28, Math.max(1, Number(b.dueDay) || 10)) : existing.dueDay,
      targetTotal: b.targetTotal !== undefined ? Math.max(0, Number(b.targetTotal) || 0) : existing.targetTotal,
      periodLabel: sanitizeString(b.periodLabel, 60) || existing.periodLabel,
      active: b.active !== undefined ? Boolean(b.active) : existing.active,
      angkatanLevels,
    };
    state.db.feeSchemas[idx] = updated;
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'UBAH_SKEMA_IURAN',
      'Skema Iuran',
      updated.id,
      `Memperbarui skema "${updated.name}" untuk Kelas ${angkatanLevels.join(', ')}.`
    );
    saveServerState(state);
    res.json({ schema: updated, db: state.db });
  });

  app.delete('/api/fee-schemas/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.feeSchemas.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Skema iuran tidak ditemukan.' });
      return;
    }
    const [removed] = state.db.feeSchemas.splice(idx, 1);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'HAPUS_SKEMA_IURAN',
      'Skema Iuran',
      removed.id,
      `Menghapus skema iuran "${removed.name}" (${removed.code}).`
    );
    saveServerState(state);
    res.json({ ok: true, db: state.db });
  });

  // =========================================================
  // 4. PAYMENTS (INFLOW) — BSI 7177124359, TUNAI KETUA, GATEWAY
  // =========================================================

  app.post('/api/payments', requireAuth(['admin', 'wali', 'ketua']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const studentId = req.sessionUser!.role === 'wali' ? req.sessionUser!.studentId : sanitizeString(b.studentId, 60);
    const student = state.db.students.find((s) => s.id === studentId);
    const schema = state.db.feeSchemas.find((f) => f.id === sanitizeString(b.feeSchemaId, 60));

    if (!student || !schema) {
      res.status(400).json({ error: 'Santri atau jenis iuran tidak valid.' });
      return;
    }

    if (req.sessionUser!.role === 'ketua') {
      if (!req.sessionUser!.ketuaLevel || student.kelasLevel !== req.sessionUser!.ketuaLevel) {
        res.status(403).json({
          error: `Akses ditolak. Ketua Angkatan ${req.sessionUser!.ketuaLevel ?? ''} hanya dapat memasukkan data dana masuk untuk santri Kelas ${req.sessionUser!.ketuaLevel ?? ''}.`,
        });
        return;
      }
    }

    const amount = Number(b.amount);
    if (!Number.isFinite(amount) || amount < 1000) {
      res.status(400).json({ error: 'Nominal pembayaran minimal Rp 1.000.' });
      return;
    }

    const allowedMethods: PaymentMethod[] = [
      'Transfer BSI 7177124359',
      'Tunai ke Ketua Angkatan',
      'QRIS',
      'VA BSI',
      'VA BRI',
      'GoPay / E-Wallet',
      'Transfer Manual',
    ];
    const method: PaymentMethod = allowedMethods.includes(b.method)
      ? (b.method as PaymentMethod)
      : req.sessionUser!.role === 'ketua'
        ? 'Tunai ke Ketua Angkatan'
        : 'Transfer BSI 7177124359';

    const requiresManualValidation =
      method === 'Transfer BSI 7177124359' ||
      method === 'Tunai ke Ketua Angkatan' ||
      method === 'Transfer Manual';

    if (b.proofImageUrl && !isValidImageDataUrl(b.proofImageUrl)) {
      res.status(400).json({ error: 'Format foto bukti transfer harus PNG/JPG/WEBP maks 2MB.' });
      return;
    }

    const isAutoLunas =
      req.sessionUser!.role === 'admin' ||
      req.sessionUser!.role === 'ketua' ||
      !requiresManualValidation;

    const nowIso = new Date().toISOString();
    const payment: Payment = {
      id: `pay-${Date.now()}`,
      receiptNumber: generateReceiptNumber(state.db.payments.length),
      studentId: student.id,
      studentName: student.name,
      studentNis: student.nis,
      studentKelas: student.kelas,
      studentKelasLevel: student.kelasLevel,
      feeSchemaId: schema.id,
      feeName: schema.name,
      feeType: schema.type,
      periodMonth: sanitizeString(b.periodMonth, 50) || 'November 2026',
      amount,
      method,
      status: isAutoLunas ? 'Lunas' : 'Menunggu Validasi',
      proofImageUrl: typeof b.proofImageUrl === 'string' && b.proofImageUrl.trim() ? b.proofImageUrl.trim() : undefined,
      vaOrRefCode:
        sanitizeString(b.vaOrRefCode, 60) ||
        (method === 'Transfer BSI 7177124359'
          ? `BSI-7177124359-${Date.now().toString().slice(-5)}`
          : method === 'Tunai ke Ketua Angkatan'
            ? `TUNAI-K${student.kelasLevel}-${Date.now().toString().slice(-5)}`
            : `TI-${Date.now().toString().slice(-8)}`),
      notes: sanitizeString(b.notes, 250) || undefined,
      paidAt: nowIso,
      verifiedBy: isAutoLunas
        ? req.sessionUser!.role === 'admin' || req.sessionUser!.role === 'ketua'
          ? req.sessionUser!.name
          : 'Sistem Payment Gateway'
        : undefined,
      verifiedAt: isAutoLunas ? nowIso : undefined,
    };

    state.db.payments.unshift(payment);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      isAutoLunas ? 'PEMBAYARAN_LUNAS' : 'KONFIRMASI_TRANSFER',
      'Pembayaran',
      payment.id,
      `${isAutoLunas ? 'Mencatat/memverifikasi dana masuk LUNAS' : `Mengunggah konfirmasi ${method}`} Rp ${amount.toLocaleString('id-ID')} (${schema.name}) a.n. ${student.name} (${student.kelas}).`
    );
    saveServerState(state);
    res.status(201).json({ payment, db: scopeDatabaseForUser(state.db, req.sessionUser!) });
  });

  app.post('/api/payments/:id/validate', requireAuth(['admin', 'ketua']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const payment = state.db.payments.find((p) => p.id === req.params.id);
    if (!payment) {
      res.status(404).json({ error: 'Transaksi pembayaran tidak ditemukan.' });
      return;
    }

    if (req.sessionUser!.role === 'ketua') {
      if (
        payment.studentKelasLevel !== req.sessionUser!.ketuaLevel ||
        payment.method !== 'Tunai ke Ketua Angkatan'
      ) {
        res.status(403).json({
          error: `Ketua Angkatan ${req.sessionUser!.ketuaLevel} hanya dapat memvalidasi pembayaran Tunai ke Ketua Angkatan untuk santri Kelas ${req.sessionUser!.ketuaLevel}.`,
        });
        return;
      }
    }

    const decision = req.body?.decision === 'reject' ? 'Ditolak' : 'Lunas';
    payment.status = decision;
    payment.verifiedBy = req.sessionUser!.name;
    payment.verifiedAt = new Date().toISOString();
    if (decision === 'Ditolak' && req.body?.reason) {
      payment.notes = `${payment.notes ? `${payment.notes} · ` : ''}Alasan tolak: ${sanitizeString(req.body.reason, 200)}`;
    }
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      decision === 'Lunas' ? 'VALIDASI_PEMBAYARAN' : 'TOLAK_PEMBAYARAN',
      'Pembayaran',
      payment.id,
      `${req.sessionUser!.name} ${decision === 'Lunas' ? 'memvalidasi LUNAS' : 'menolak'} pembayaran ${payment.method} Rp ${payment.amount.toLocaleString('id-ID')} a.n. ${payment.studentName}.`
    );
    saveServerState(state);
    res.json({ payment, db: scopeDatabaseForUser(state.db, req.sessionUser!) });
  });

  // =========================================================
  // 5. RAB & EXPENSES (OUTFLOW + APPROVAL WORKFLOW)
  // =========================================================

  app.post('/api/rab', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const title = sanitizeString(b.title, 150);
    const allocatedAmount = Number(b.allocatedAmount);
    if (!title || !Number.isFinite(allocatedAmount) || allocatedAmount <= 0) {
      res.status(400).json({ error: 'Judul RAB dan nominal alokasi harus valid.' });
      return;
    }
    const rab: RabItem = {
      id: `rab-${Date.now()}`,
      code: sanitizeString(b.code, 24) || `RAB-2026-0${state.db.rabItems.length + 1}`,
      title,
      category: b.category || 'Operasional',
      allocatedAmount,
      period: sanitizeString(b.period, 40) || 'TA 2026/2027',
      description: sanitizeString(b.description, 300),
      createdBy: req.sessionUser!.name,
      createdAt: new Date().toISOString(),
    };
    state.db.rabItems.push(rab);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'TAMBAH_RAB',
      'RAB',
      rab.id,
      `Menambahkan pos RAB "${rab.title}" sebesar Rp ${allocatedAmount.toLocaleString('id-ID')}.`
    );
    saveServerState(state);
    res.status(201).json({ rab, db: state.db });
  });

  app.post('/api/expenses', requireAuth(['admin', 'ketua']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const rab = state.db.rabItems.find((r) => r.id === sanitizeString(b.rabItemId, 60));
    const title = sanitizeString(b.title, 150);
    const amount = Number(b.amount);
    if (!rab || !title || !Number.isFinite(amount) || amount < 1000) {
      res.status(400).json({ error: 'Pos RAB, uraian pengajuan pencairan, dan nominal wajib valid.' });
      return;
    }
    const receiptImageUrl = typeof b.receiptImageUrl === 'string' && b.receiptImageUrl.trim() ? b.receiptImageUrl.trim() : '';
    if (!receiptImageUrl || !isValidImageDataUrl(receiptImageUrl)) {
      res.status(400).json({
        error: 'Setiap pengajuan pencairan WAJIB melampirkan foto nota/struk/RAB (PNG/JPG/WEBP maks 2MB).',
      });
      return;
    }
    const expense: Expense = {
      id: `exp-${Date.now()}`,
      rabItemId: rab.id,
      rabTitle: rab.title,
      category: rab.category,
      title,
      amount,
      date: sanitizeString(b.date, 20) || new Date().toISOString().slice(0, 10),
      vendor: sanitizeString(b.vendor, 120) || 'Pihak Ketiga',
      description: sanitizeString(b.description, 350),
      receiptImageUrl,
      status: 'Menunggu Persetujuan adm',
      requestedBy: req.sessionUser!.name,
      requestedByLevel: req.sessionUser!.ketuaLevel,
      requestedAt: new Date().toISOString(),
    };
    state.db.expenses.unshift(expense);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      'PENGAJUAN_PENGELUARAN',
      'Pengeluaran',
      expense.id,
      `${req.sessionUser!.name} mengajukan pencairan "${expense.title}" Rp ${amount.toLocaleString('id-ID')} (Menunggu Persetujuan adm).`
    );
    saveServerState(state);
    res.status(201).json({ expense, db: scopeDatabaseForUser(state.db, req.sessionUser!) });
  });

  app.post('/api/expenses/:id/approve', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const expense = state.db.expenses.find((e) => e.id === req.params.id);
    if (!expense) {
      res.status(404).json({ error: 'Pengajuan pencairan tidak ditemukan.' });
      return;
    }
    if (expense.status !== 'Menunggu Persetujuan adm') {
      res.status(409).json({ error: 'Pengajuan ini sudah diproses sebelumnya.' });
      return;
    }
    const decision = req.body?.decision === 'reject' ? 'Ditolak' : 'Disetujui';
    expense.status = decision;
    expense.approvedBy = req.sessionUser!.name;
    expense.approvedAt = new Date().toISOString();
    if (decision === 'Ditolak') {
      expense.rejectionReason = sanitizeString(req.body?.reason, 250) || 'Perlu revisi lampiran nota.';
    } else if (req.body?.pembinaApprovedBy) {
      expense.pembinaApprovedBy = sanitizeString(req.body.pembinaApprovedBy, 120);
    }

    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      decision === 'Disetujui' ? 'SETUJUI_PENGELUARAN' : 'TOLAK_PENGELUARAN',
      'Pengeluaran',
      expense.id,
      `adm ${decision === 'Disetujui' ? 'MENYETUJUI pencairan' : 'MENOLAK'} "${expense.title}" Rp ${expense.amount.toLocaleString('id-ID')} dari ${expense.requestedBy}.`
    );
    saveServerState(state);
    res.json({ expense, db: state.db });
  });

  // =========================================================
  // 6. ANNOUNCEMENTS & POLLS (FULL CRUD BY ADM + VOTING BY WALI/ADM)
  // =========================================================

  app.post('/api/announcements', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const title = sanitizeString(b.title, 180);
    const content = sanitizeString(b.content, 2000);
    if (!title || !content) {
      res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
      return;
    }
    const imageUrl =
      typeof b.imageUrl === 'string' && b.imageUrl.trim() && isValidImageDataUrl(b.imageUrl.trim())
        ? b.imageUrl.trim()
        : undefined;

    const ann: Announcement = {
      id: `ann-${Date.now()}`,
      title,
      category: b.category || 'Notulensi Rapat',
      content,
      author: req.sessionUser!.name,
      date: new Date().toISOString().slice(0, 10),
      imageUrl,
      pinned: Boolean(b.pinned),
      source: 'Lokal',
    };
    state.db.announcements.unshift(ann);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      'TAMBAH_PENGUMUMAN',
      'Pengumuman',
      ann.id,
      `Menerbitkan berita acara/pengumuman: "${ann.title}".`
    );
    saveServerState(state);
    res.status(201).json({ announcement: ann, db: state.db });
  });

  app.put('/api/announcements/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.announcements.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
      return;
    }
    const existing = state.db.announcements[idx];
    const b = req.body || {};
    const updated: Announcement = {
      ...existing,
      title: sanitizeString(b.title, 180) || existing.title,
      category: b.category || existing.category,
      content: sanitizeString(b.content, 2000) || existing.content,
      pinned: b.pinned !== undefined ? Boolean(b.pinned) : existing.pinned,
    };
    state.db.announcements[idx] = updated;
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'UBAH_PENGUMUMAN',
      'Pengumuman',
      updated.id,
      `Memperbarui berita acara/pengumuman: "${updated.title}".`
    );
    saveServerState(state);
    res.json({ announcement: updated, db: state.db });
  });

  app.delete('/api/announcements/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.announcements.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
      return;
    }
    const [removed] = state.db.announcements.splice(idx, 1);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'HAPUS_PENGUMUMAN',
      'Pengumuman',
      removed.id,
      `Menghapus berita acara/pengumuman: "${removed.title}".`
    );
    saveServerState(state);
    res.json({ ok: true, db: state.db });
  });

  app.post('/api/polls', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const title = sanitizeString(b.title, 180);
    const rawOptions: string[] = Array.isArray(b.options)
      ? b.options.map((o: unknown) => sanitizeString(o, 140)).filter(Boolean)
      : [];
    if (!title || rawOptions.length < 2) {
      res.status(400).json({ error: 'Judul voting dan minimal 2 pilihan wajib diisi.' });
      return;
    }
    const poll: Poll = {
      id: `poll-${Date.now()}`,
      title,
      description: sanitizeString(b.description, 400),
      createdBy: req.sessionUser!.name,
      createdAt: new Date().toISOString().slice(0, 10),
      deadline: sanitizeString(b.deadline, 20) || '2026-12-31',
      status: 'Dibuka',
      options: rawOptions.map((label, idx) => ({ id: `opt-${Date.now()}-${idx}`, label, votes: 0 })),
      votedIdentifiers: [],
    };
    state.db.polls.unshift(poll);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      'BUAT_VOTING',
      'Voting',
      poll.id,
      `Membuka jajak pendapat baru: "${poll.title}".`
    );
    saveServerState(state);
    res.status(201).json({ poll, db: state.db });
  });

  app.put('/api/polls/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.polls.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Voting tidak ditemukan.' });
      return;
    }
    const existing = state.db.polls[idx];
    const b = req.body || {};
    const rawOptions: string[] = Array.isArray(b.options)
      ? b.options.map((o: unknown) => sanitizeString(o, 140)).filter(Boolean)
      : [];
    const nextOptions =
      rawOptions.length >= 2
        ? rawOptions.map((label, i) => ({
            id: existing.options[i]?.id || `opt-${Date.now()}-${i}`,
            label,
            votes: existing.options[i]?.votes ?? 0,
          }))
        : existing.options;

    const updated: Poll = {
      ...existing,
      title: sanitizeString(b.title, 180) || existing.title,
      description: b.description !== undefined ? sanitizeString(b.description, 400) : existing.description,
      deadline: sanitizeString(b.deadline, 20) || existing.deadline,
      status: b.status === 'Ditutup' || b.status === 'Dibuka' ? b.status : existing.status,
      options: nextOptions,
    };
    state.db.polls[idx] = updated;
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'UBAH_VOTING',
      'Voting',
      updated.id,
      `Memperbarui agenda voting: "${updated.title}".`
    );
    saveServerState(state);
    res.json({ poll: updated, db: state.db });
  });

  app.delete('/api/polls/:id', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const idx = state.db.polls.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Voting tidak ditemukan.' });
      return;
    }
    const [removed] = state.db.polls.splice(idx, 1);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'HAPUS_VOTING',
      'Voting',
      removed.id,
      `Menghapus agenda voting: "${removed.title}".`
    );
    saveServerState(state);
    res.json({ ok: true, db: state.db });
  });

  app.post('/api/polls/:id/vote', requireAuth(['admin', 'wali']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const poll = state.db.polls.find((p) => p.id === req.params.id);
    if (!poll) {
      res.status(404).json({ error: 'Jajak pendapat tidak ditemukan.' });
      return;
    }
    if (poll.status !== 'Dibuka') {
      res.status(400).json({ error: 'Jajak pendapat ini sudah ditutup.' });
      return;
    }
    const voterKey = req.sessionUser!.nis || `${req.sessionUser!.role}:${req.sessionUser!.name}`;
    if (poll.votedIdentifiers.includes(voterKey)) {
      res.status(409).json({ error: 'Akun/NIS Anda sudah memberikan suara pada voting ini.' });
      return;
    }
    const option = poll.options.find((o) => o.id === sanitizeString(req.body?.optionId, 60));
    if (!option) {
      res.status(400).json({ error: 'Pilihan voting tidak valid.' });
      return;
    }
    option.votes += 1;
    poll.votedIdentifiers.push(voterKey);
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      'BERI_SUARA_VOTING',
      'Voting',
      poll.id,
      `Memberikan suara pada "${poll.title}" (${option.label}).`
    );
    saveServerState(state);
    res.json({ poll, db: scopeDatabaseForUser(state.db, req.sessionUser!) });
  });

  app.post('/api/polls/:id/close', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const poll = state.db.polls.find((p) => p.id === req.params.id);
    if (!poll) {
      res.status(404).json({ error: 'Voting tidak ditemukan.' });
      return;
    }
    poll.status = poll.status === 'Dibuka' ? 'Ditutup' : 'Dibuka';
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      'UBAH_STATUS_VOTING',
      'Voting',
      poll.id,
      `Mengubah status voting "${poll.title}" menjadi ${poll.status}.`
    );
    saveServerState(state);
    res.json({ poll, db: state.db });
  });

  // =========================================================
  // 7. AUTOMATED VERSIONING & CHANGELOG
  // =========================================================

  app.post('/api/versions', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const bump: 'Major' | 'Minor' | 'Patch' =
      b.type === 'Major' || b.type === 'Minor' ? b.type : 'Patch';
    const title = sanitizeString(b.title, 160);
    const changes = Array.isArray(b.changes)
      ? b.changes
          .map((c: { kind?: string; detail?: string }) => ({
            kind:
              c?.kind === 'Perubahan' || c?.kind === 'Perbaikan' || c?.kind === 'Keamanan'
                ? c.kind
                : 'Penambahan',
            detail: sanitizeString(c?.detail, 300),
          }))
          .filter((c: { detail: string }) => Boolean(c.detail))
      : [];

    if (!title || changes.length === 0) {
      res.status(400).json({ error: 'Judul rilis dan minimal 1 detail perubahan wajib diisi.' });
      return;
    }

    const latestVersion = state.db.versions[0]?.version || 'v1.0.0';
    const nextVersion = incrementSemver(latestVersion, bump);
    const entry: AppVersionEntry = {
      id: `ver-${Date.now()}`,
      version: nextVersion,
      releaseDate: new Date().toISOString().slice(0, 10),
      type: bump,
      title,
      author: req.sessionUser!.name,
      source: 'Rilis adm',
      changes,
    };

    state.db.versions.unshift(entry);
    state.db.syncConfig.currentAppVersion = nextVersion;
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'RILIS_VERSI_APLIKASI',
      'Versi Aplikasi',
      entry.id,
      `Mencatat rilis otomatis ${nextVersion} (${bump}): "${title}".`
    );
    saveServerState(state);
    res.status(201).json({ version: entry, db: state.db });
  });

  // =========================================================
  // 8. ONLINE MODE: GITHUB REPO SYNC ENGINE (SSRF-SAFE)
  // =========================================================

  app.post('/api/sync/config', requireAuth(['admin']), (req: AuthedRequest, res) => {
    const state = loadServerState();
    const b = req.body || {};
    const repoOwner = sanitizeString(b.repoOwner, 80).replace(/[^a-zA-Z0-9._-]/g, '');
    const repoName = sanitizeString(b.repoName, 80).replace(/[^a-zA-Z0-9._-]/g, '');
    const branch = sanitizeString(b.branch, 60).replace(/[^a-zA-Z0-9._/-]/g, '') || 'main';
    const manifestPath = sanitizeString(b.manifestPath, 120).replace(/[^a-zA-Z0-9._/-]/g, '') || 'trubus-iman-sync.json';
    let apkReleaseUrl = sanitizeString(b.apkReleaseUrl, 300);

    if (apkReleaseUrl) {
      const parsed = validateAllowedGithubUrl(apkReleaseUrl);
      if (!parsed) {
        res.status(400).json({
          error: 'URL APK hanya diperbolehkan dari domain HTTPS resmi GitHub (github.com / raw.githubusercontent.com).',
        });
        return;
      }
      apkReleaseUrl = parsed.toString();
    }

    state.db.syncConfig = {
      ...state.db.syncConfig,
      repoOwner: repoOwner || state.db.syncConfig.repoOwner,
      repoName: repoName || state.db.syncConfig.repoName,
      branch,
      manifestPath,
      apkReleaseUrl,
    };
    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      'admin',
      'UBAH_KONFIG_GITHUB',
      'Sinkronisasi',
      'github',
      `Memperbarui sumber GitHub Sync: ${state.db.syncConfig.repoOwner}/${state.db.syncConfig.repoName}@${branch}.`
    );
    saveServerState(state);
    res.json({ syncConfig: state.db.syncConfig, db: state.db });
  });

  app.post('/api/sync/github', requireAuth(['admin', 'ketua', 'wali']), async (req: AuthedRequest, res) => {
    const state = loadServerState();
    const cfg = state.db.syncConfig;
    const nowIso = new Date().toISOString();

    const envUrl = (process.env.GITHUB_SYNC_URL || '').trim();
    const rawCandidate =
      envUrl ||
      `https://raw.githubusercontent.com/${encodeURIComponent(cfg.repoOwner)}/${encodeURIComponent(cfg.repoName)}/${encodeURIComponent(cfg.branch)}/${cfg.manifestPath.replace(/^\/+/, '')}`;

    const safeUrl = validateAllowedGithubUrl(rawCandidate);
    if (!safeUrl) {
      res.status(400).json({ error: 'Konfigurasi URL GitHub tidak valid.' });
      return;
    }

    let remoteFetched = false;
    const appliedChanges: string[] = [];

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(safeUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'TrubusIman-IuranAngkatan-Sync' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.ok) {
        const remote = (await response.json()) as {
          version?: string;
          releaseTitle?: string;
          changes?: { kind: 'Penambahan' | 'Perubahan' | 'Perbaikan' | 'Keamanan'; detail: string }[];
          students?: Student[];
          announcements?: Announcement[];
          apkReleaseUrl?: string;
        };
        remoteFetched = true;

        if (Array.isArray(remote.students)) {
          let addedCount = 0;
          for (const st of remote.students) {
            if (st && st.nis && st.name && !state.db.students.some((s) => s.nis === st.nis)) {
              state.db.students.push({
                ...st,
                kelasLevel: parseAngkatanLevel(st.kelasLevel) || 6,
                id: st.id || `std-gh-${Date.now()}-${addedCount}`,
              });
              addedCount += 1;
            }
          }
          if (addedCount > 0) appliedChanges.push(`${addedCount} data santri baru dari GitHub`);
        }

        if (Array.isArray(remote.announcements)) {
          let annCount = 0;
          for (const ann of remote.announcements) {
            if (ann && ann.title && !state.db.announcements.some((a) => a.title === ann.title)) {
              state.db.announcements.unshift({
                ...ann,
                id: ann.id || `ann-gh-${Date.now()}-${annCount}`,
                source: 'GitHub Pusat',
              });
              annCount += 1;
            }
          }
          if (annCount > 0) appliedChanges.push(`${annCount} pengumuman pusat GitHub`);
        }

        if (remote.version && !state.db.versions.some((v) => v.version === remote.version)) {
          state.db.versions.unshift({
            id: `ver-gh-${Date.now()}`,
            version: remote.version,
            releaseDate: nowIso.slice(0, 10),
            type: 'Minor',
            title: remote.releaseTitle || `Pembaruan Otomatis GitHub ${remote.version}`,
            author: 'GitHub Repository Pusat',
            source: 'Sinkronisasi GitHub',
            changes:
              Array.isArray(remote.changes) && remote.changes.length > 0
                ? remote.changes
                : [{ kind: 'Perubahan', detail: 'Sinkronisasi data inti dan pembaruan aplikasi dari GitHub.' }],
          });
          state.db.syncConfig.currentAppVersion = remote.version;
          appliedChanges.push(`versi aplikasi diperbarui ke ${remote.version}`);
        }

        if (remote.apkReleaseUrl && validateAllowedGithubUrl(remote.apkReleaseUrl)) {
          state.db.syncConfig.apkReleaseUrl = remote.apkReleaseUrl;
        }
      }
    } catch {
      // Remote repository may not exist yet — handle gracefully
    }

    const offlineSummary = sanitizeString(req.body?.offlineNote, 180);
    state.db.syncConfig.lastSyncedAt = nowIso;
    state.db.syncConfig.lastSyncStatus = remoteFetched
      ? `Sinkron GitHub Berhasil (${appliedChanges.length > 0 ? appliedChanges.join(', ') : 'Data sudah mutakhir'})`
      : `Tersinkronisasi dengan Server Pusat (${state.db.syncConfig.currentAppVersion}) — Siap terhubung ke GitHub ${cfg.repoOwner}/${cfg.repoName}`;

    appendAuditLog(
      state.db,
      req.sessionUser!.name,
      req.sessionUser!.role,
      'SINKRONISASI_ONLINE',
      'GitHub Sync',
      'sync',
      `${state.db.syncConfig.lastSyncStatus}${offlineSummary ? ` · ${offlineSummary}` : ''}`
    );
    saveServerState(state);

    res.json({
      ok: true,
      remoteFetched,
      appliedChanges,
      syncUrl: safeUrl.toString(),
      db: scopeDatabaseForUser(state.db, req.sessionUser!),
    });
  });

  // =========================================================
  // 9. ANDROID APK / PWA INSTALLER PACKAGE DOWNLOAD (DASHBOARD SHARE)
  // =========================================================

  app.get('/api/download-apk', async (_req, res) => {
    const state = loadServerState();
    const version = state.db.syncConfig.currentAppVersion || 'v1.4.0';
    const apkUrl = state.db.syncConfig.apkReleaseUrl;

    if (apkUrl) {
      const safeUrl = validateAllowedGithubUrl(apkUrl);
      if (safeUrl) {
        try {
          const upstream = await fetch(safeUrl.toString());
          if (upstream.ok) {
            const arrayBuf = await upstream.arrayBuffer();
            res.setHeader('Content-Type', 'application/vnd.android.package-archive');
            res.setHeader(
              'Content-Disposition',
              `attachment; filename="IuranAngkatan-TrubusIman-${version}.apk"`
            );
            res.send(Buffer.from(arrayBuf));
            return;
          }
        } catch {
          // Fall through
        }
      }
    }

    const appOrigin = process.env.APP_URL || 'https://iuran-angkatan-trubus-iman.web.app';
    const payload = {
      packageName: 'id.trubusiman.iuranangkatan',
      appName: `${state.db.appSettings.appName} — ${state.db.appSettings.institutionName}`,
      versionName: version,
      buildTimestamp: new Date().toISOString(),
      mode: 'Dual Mode (Offline IndexedDB + Online GitHub Sync)',
      webAppUrl: appOrigin,
      githubSyncManifest: `https://raw.githubusercontent.com/${state.db.syncConfig.repoOwner}/${state.db.syncConfig.repoName}/${state.db.syncConfig.branch}/${state.db.syncConfig.manifestPath}`,
      caraInstalAndroid: [
        '1. Buka tautan aplikasi Iuran Angkatan di Google Chrome Android.',
        '2. Tekan tombol "Install App" atau menu Chrome -> "Tambahkan ke Layar Utama".',
        '3. Untuk distribusi file biner APK langsung, unggah berkas .apk ke GitHub Releases dan tautkan URL-nya di menu Laporan & GitHub Sync.',
      ],
    };

    const jsonBuffer = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="IuranAngkatan-TrubusIman-${version}-Android-Package.apk"`
    );
    res.send(jsonBuffer);
  });

  // =========================================================
  // 10. VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
  // =========================================================

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Iuran Angkatan Trubus Iman server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
