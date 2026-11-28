import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createInitialDatabase, DEFAULT_APP_SETTINGS } from '../src/data/seedData.ts';
import type { AngkatanLevel, AppDatabase, AuditLog, UserRole } from '../src/types.ts';

export interface StoredAuthRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

export interface ServerPersistedState {
  db: AppDatabase;
  auth: {
    admin?: StoredAuthRecord;
    ketua?: StoredAuthRecord;
    ketuaByLevel?: Partial<Record<AngkatanLevel, StoredAuthRecord>>;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'iuran-db.json');

let stateCache: ServerPersistedState | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadServerState(): ServerPersistedState {
  if (stateCache) return stateCache;
  ensureDataDir();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as ServerPersistedState;
      if (parsed && parsed.db && Array.isArray(parsed.db.students)) {
        const hasKelasLevel = parsed.db.students.every((s) => typeof s.kelasLevel === 'number');
        if (!hasKelasLevel) {
          const upgraded: ServerPersistedState = {
            db: createInitialDatabase(),
            auth: parsed.auth || {},
          };
          saveServerState(upgraded);
          return upgraded;
        }
        let dirty = false;
        if (!parsed.db.appSettings || !Array.isArray(parsed.db.appSettings.adArtChapters)) {
          parsed.db.appSettings = structuredClone(DEFAULT_APP_SETTINGS);
          dirty = true;
        } else if (!parsed.db.appSettings.landingContent) {
          parsed.db.appSettings.landingContent = structuredClone(DEFAULT_APP_SETTINGS.landingContent);
          dirty = true;
        }
        if (Array.isArray(parsed.db.feeSchemas)) {
          parsed.db.feeSchemas = parsed.db.feeSchemas.map((f) => {
            if (!Array.isArray(f.angkatanLevels)) {
              dirty = true;
              const defaultLevels: AngkatanLevel[] =
                f.id === 'fee-002' ? [6] : f.id === 'fee-003' ? [5, 6] : [1, 2, 3, 4, 5, 6];
              return { ...f, angkatanLevels: defaultLevels };
            }
            return f;
          });
        }
        if (!parsed.auth) {
          parsed.auth = {};
          dirty = true;
        }
        if (dirty) {
          saveServerState(parsed);
        } else {
          stateCache = parsed;
        }
        return parsed;
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  stateCache = {
    db: createInitialDatabase(),
    auth: {},
  };
  saveServerState(stateCache);
  return stateCache;
}

export function saveServerState(next: ServerPersistedState): void {
  ensureDataDir();
  next.db.updatedAt = new Date().toISOString();
  stateCache = next;
  const tmpFile = path.resolve(DATA_DIR, `iuran-db.${process.pid}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function hashPasscode(passcode: string): StoredAuthRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash, createdAt: new Date().toISOString() };
}

export function verifyPasscodeHash(passcode: string, record: StoredAuthRecord): boolean {
  const derived = crypto.scryptSync(passcode, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function timingSafeStringCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function appendAuditLog(
  db: AppDatabase,
  actorName: string,
  actorRole: UserRole | 'system',
  action: string,
  entityType: string,
  entityId: string,
  summary: string
): AuditLog {
  const roleMap: Record<UserRole | 'system', string> = {
    admin: 'adm',
    ketua: 'Ketua Angkatan',
    wali: 'Wali Santri',
    system: 'Sistem Otomatis',
  };
  const entry: AuditLog = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorName,
    actorRole: roleMap[actorRole],
    action,
    entityType,
    entityId,
    summary,
  };
  db.auditLogs = [entry, ...db.auditLogs].slice(0, 500);
  return entry;
}

export function incrementSemver(current: string, bump: 'Major' | 'Minor' | 'Patch'): string {
  const cleaned = current.replace(/^v/i, '');
  const parts = cleaned.split('.').map((n) => parseInt(n, 10) || 0);
  let [maj, min, pat] = [parts[0] ?? 1, parts[1] ?? 0, parts[2] ?? 0];
  if (bump === 'Major') {
    maj += 1;
    min = 0;
    pat = 0;
  } else if (bump === 'Minor') {
    min += 1;
    pat = 0;
  } else {
    pat += 1;
  }
  return `v${maj}.${min}.${pat}`;
}
