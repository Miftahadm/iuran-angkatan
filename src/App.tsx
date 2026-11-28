import {
  BookOpen,
  CreditCard,
  Download,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ReceiptText,
  Settings,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppSettingsView } from './components/AppSettingsView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CommunicationView } from './components/CommunicationView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { OutflowRabView } from './components/OutflowRabView.tsx';
import { PaymentsControlView } from './components/PaymentsControlView.tsx';
import { ReceiptModal } from './components/ReceiptModal.tsx';
import { ReportsAuditVersionView } from './components/ReportsAuditVersionView.tsx';
import { ShareApkModal } from './components/ShareApkModal.tsx';
import { StudentsSchemasView } from './components/StudentsSchemasView.tsx';
import { createInitialDatabase, DEFAULT_APP_SETTINGS } from './data/seedData.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import type {
  AngkatanLevel,
  Announcement,
  AppDatabase,
  AppSettings,
  AuthBootstrapStatus,
  FeeSchema,
  KetuaPinStatus,
  Payment,
  PaymentMethod,
  PublicLandingData,
  RabItem,
  SessionUser,
  Student,
  SyncConfig,
  UserRole,
  VersionChangeItem,
} from './types.ts';
import { computeAngkatanTransparency } from './utils/angkatanTransparency.ts';
import type { ParsedStudentRow } from './utils/excelStudents.ts';
import { loadOfflineDatabase, saveOfflineDatabase } from './utils/offlineDb.ts';

type NavTabId =
  | 'dashboard'
  | 'students'
  | 'payments'
  | 'outflow'
  | 'communication'
  | 'reports'
  | 'settings';

interface NavItemDef {
  id: NavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

function buildFallbackLandingData(sourceDb: AppDatabase): PublicLandingData {
  const totalInflow = sourceDb.payments
    .filter((p) => p.status === 'Lunas')
    .reduce((s, p) => s + p.amount, 0);
  const totalOutflow = sourceDb.expenses
    .filter((e) => e.status === 'Disetujui')
    .reduce((s, e) => s + e.amount, 0);
  const angkatanCounts: Record<AngkatanLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  sourceDb.students.forEach((s) => {
    if (s.status === 'Aktif' && s.kelasLevel >= 1 && s.kelasLevel <= 6) {
      angkatanCounts[s.kelasLevel] += 1;
    }
  });
  return {
    appSettings: sourceDb.appSettings || DEFAULT_APP_SETTINGS,
    currentAppVersion: sourceDb.syncConfig.currentAppVersion || 'v1.4.0',
    totals: {
      totalInflow,
      totalOutflow,
      currentBalance: totalInflow - totalOutflow,
      activeStudentsCount: sourceDb.students.filter((s) => s.status === 'Aktif').length,
    },
    angkatanCounts,
    studentPicker: sourceDb.students.map((s) => ({
      id: s.id,
      nis: s.nis,
      name: s.name,
      kelas: s.kelas,
      kelasLevel: s.kelasLevel,
      waliName: s.waliName,
    })),
  };
}

function scopeOfflineDbForUser(sourceDb: AppDatabase, user: SessionUser): AppDatabase {
  const totalInflow = sourceDb.payments
    .filter((p) => p.status === 'Lunas')
    .reduce((s, p) => s + p.amount, 0);
  const totalOutflow = sourceDb.expenses
    .filter((e) => e.status === 'Disetujui')
    .reduce((s, e) => s + e.amount, 0);
  const publicTotals = {
    totalInflow,
    totalOutflow,
    currentBalance: totalInflow - totalOutflow,
    activeStudentsCount: sourceDb.students.filter((s) => s.status === 'Aktif').length,
  };

  if (user.role === 'admin') {
    return { ...sourceDb, publicTotals };
  }

  if (user.role === 'ketua' && user.ketuaLevel) {
    const lvl = user.ketuaLevel;
    return {
      ...sourceDb,
      publicTotals,
      students: sourceDb.students.filter((s) => s.kelasLevel === lvl),
      payments: sourceDb.payments.filter((p) => p.studentKelasLevel === lvl),
      expenses: sourceDb.expenses.filter(
        (e) => !e.requestedByLevel || e.requestedByLevel === lvl
      ),
      feeSchemas: sourceDb.feeSchemas.filter(
        (f) => !f.angkatanLevels || f.angkatanLevels.length === 0 || f.angkatanLevels.includes(lvl)
      ),
      auditLogs: [],
    };
  }

  if (user.role === 'wali' && user.studentId) {
    const ownStudent = sourceDb.students.filter((s) => s.id === user.studentId);
    const ownLevel = ownStudent[0]?.kelasLevel;
    return {
      ...sourceDb,
      publicTotals,
      angkatanTransparency: ownLevel
        ? computeAngkatanTransparency(sourceDb, ownLevel, ownStudent[0]?.id)
        : undefined,
      students: ownStudent,
      payments: sourceDb.payments.filter((p) => p.studentId === user.studentId),
      feeSchemas: ownLevel
        ? sourceDb.feeSchemas.filter(
            (f) => !f.angkatanLevels || f.angkatanLevels.length === 0 || f.angkatanLevels.includes(ownLevel)
          )
        : sourceDb.feeSchemas,
      expenses: [],
      rabItems: [],
      auditLogs: [],
      reminders: [],
    };
  }

  return { ...sourceDb, publicTotals };
}

export default function App() {
  const browserOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [db, setDb] = useState<AppDatabase>(() => createInitialDatabase());
  const [landingData, setLandingData] = useState<PublicLandingData>(() =>
    buildFallbackLandingData(createInitialDatabase())
  );
  const [loadingLanding, setLoadingLanding] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Dual Mode State: Offline (IndexedDB local device) vs Online (Server + GitHub Sync)
  const [appMode, setAppMode] = useState<'online' | 'offline'>(() => (browserOnline ? 'online' : 'offline'));
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  // Auth State (Bearer token held ONLY in React memory, never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [bootstrapStatus, setBootstrapStatus] = useState<AuthBootstrapStatus>({
    adminConfigured: false,
    ketuaConfigured: false,
    usingEnvAdmin: false,
  });
  const [ketuaPinStatus, setKetuaPinStatus] = useState<KetuaPinStatus>({
    hasGlobalPin: false,
    customLevels: [],
  });

  // Modals & Toasts
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialRole, setAuthInitialRole] = useState<UserRole>('admin');
  const [shareApkOpen, setShareApkOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<Payment | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4200);
  }, []);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AuthBootstrapStatus;
        setBootstrapStatus(data);
      }
    } catch {
      // Offline fallback
    }
  }, []);

  const refreshPublicLanding = useCallback(async () => {
    try {
      const res = await fetch('/api/public/landing');
      if (res.ok) {
        const data = (await res.json()) as PublicLandingData;
        setLandingData(data);
      }
    } catch {
      // Keep current landing data
    }
  }, []);

  const refreshKetuaPinStatus = useCallback(async (tokenOverride?: string | null) => {
    const tok = tokenOverride ?? authToken;
    if (!tok) return;
    try {
      const res = await fetch('/api/auth/ketua-pins-status', {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.ok) {
        const data = (await res.json()) as KetuaPinStatus;
        setKetuaPinStatus(data);
      }
    } catch {
      // Ignore offline
    }
  }, [authToken]);

  // Initial Hydrate: ONLY public landing info + auth status (never private app data before login)
  useEffect(() => {
    let active = true;
    const init = async () => {
      const cached = await loadOfflineDatabase();
      if (active && cached) {
        setDb(cached);
        setLandingData(buildFallbackLandingData(cached));
      }
      if (navigator.onLine) {
        try {
          const [landingRes, authRes] = await Promise.all([
            fetch('/api/public/landing'),
            fetch('/api/auth/status'),
          ]);
          if (landingRes.ok && active) {
            const pub = (await landingRes.json()) as PublicLandingData;
            setLandingData(pub);
          }
          if (authRes.ok && active) {
            const status = (await authRes.json()) as AuthBootstrapStatus;
            setBootstrapStatus(status);
          }
        } catch {
          if (active) setAppMode('offline');
        }
      } else if (active) {
        setAppMode('offline');
      }
      if (active) setLoadingLanding(false);
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  // Sync page title with dynamic appSettings
  useEffect(() => {
    const activeSettings = sessionUser ? db.appSettings : landingData.appSettings;
    if (activeSettings?.appName) {
      document.title = `${activeSettings.appName} — ${activeSettings.institutionName}`;
    }
  }, [sessionUser, db.appSettings, landingData.appSettings]);

  useEffect(() => {
    if (!browserOnline) {
      setAppMode('offline');
      setSyncMessage('Perangkat sedang offline — menggunakan database lokal perangkat (IndexedDB).');
    }
  }, [browserOnline]);

  const persistLocalDb = useCallback(async (nextDb: AppDatabase) => {
    setDb(nextDb);
    await saveOfflineDatabase(nextDb);
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  // Fetch strictly role-scoped database immediately upon role authentication
  const handleAuthenticated = useCallback(
    async (token: string, user: SessionUser) => {
      setAuthToken(token);
      setSessionUser(user);
      setActiveTab('dashboard');
      setAuthModalOpen(false);
      setLoadingWorkspace(true);

      if (appMode === 'offline' || !navigator.onLine || token.startsWith('offline-token-')) {
        const cached = (await loadOfflineDatabase()) || createInitialDatabase();
        const scoped = scopeOfflineDbForUser(cached, user);
        setDb(scoped);
        setLoadingWorkspace(false);
        showToast('success', `Selamat datang, ${user.name} (${user.label}).`);
        return;
      }

      try {
        const res = await fetch('/api/data', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const scopedDb = (await res.json()) as AppDatabase;
          setDb(scopedDb);
          if (user.role === 'admin') {
            await saveOfflineDatabase(scopedDb);
            await refreshKetuaPinStatus(token);
          }
          showToast('success', `Selamat datang, ${user.name} (${user.label}).`);
        } else {
          const err = await res.json().catch(() => ({}));
          showToast('error', err.error || 'Gagal memuat data sesuai peran.');
        }
      } catch {
        setAppMode('offline');
        const cached = (await loadOfflineDatabase()) || createInitialDatabase();
        setDb(scopeOfflineDbForUser(cached, user));
        showToast('error', 'Server tidak terjangkau — beralih ke Mode Offline perangkat.');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [appMode, refreshKetuaPinStatus, showToast]
  );

  const handleLogout = useCallback(() => {
    setSessionUser(null);
    setAuthToken(null);
    setActiveTab('dashboard');
    setMobileNavOpen(false);
    setActiveReceipt(null);
    void refreshPublicLanding();
    showToast('success', 'Anda telah keluar dari sesi peran dan kembali ke halaman utama.');
  }, [refreshPublicLanding, showToast]);

  // Role-specific navigation menu (strictly scoped per user role)
  const visibleNavItems = useMemo<NavItemDef[]>(() => {
    if (!sessionUser) return [];
    if (sessionUser.role === 'admin') {
      return [
        { id: 'dashboard', label: 'Dasbor Global', icon: LayoutDashboard },
        { id: 'payments', label: 'Pembayaran & Kartu', icon: CreditCard },
        { id: 'outflow', label: 'RAB & Pengeluaran', icon: ReceiptText },
        { id: 'students', label: 'Santri & Skema', icon: BookOpen },
        { id: 'communication', label: 'Pengumuman & Voting', icon: Megaphone },
        { id: 'reports', label: 'Laporan, Audit & Versi', icon: FileBarChart2 },
        { id: 'settings', label: 'Pengaturan Aplikasi', icon: Settings },
      ];
    }
    if (sessionUser.role === 'ketua') {
      const lvl = sessionUser.ketuaLevel ?? '';
      return [
        { id: 'dashboard', label: `Dasbor Kelas ${lvl}`, icon: LayoutDashboard },
        { id: 'students', label: `Santri Kelas ${lvl}`, icon: BookOpen },
        { id: 'payments', label: 'Penerimaan & Kartu', icon: CreditCard },
        { id: 'outflow', label: 'Pencairan & RAB', icon: ReceiptText },
      ];
    }
    // Wali Santri: strictly personal summary, kartu kontrol & payment, pengumuman & voting
    return [
      { id: 'dashboard', label: 'Ringkasan Santri', icon: LayoutDashboard },
      { id: 'payments', label: 'Kartu Kontrol & Bayar', icon: CreditCard },
      { id: 'communication', label: 'Pengumuman & Voting', icon: Megaphone },
    ];
  }, [sessionUser]);

  // Keep activeTab valid for current role
  useEffect(() => {
    if (visibleNavItems.length > 0 && !visibleNavItems.some((item) => item.id === activeTab)) {
      setActiveTab('dashboard');
    }
  }, [visibleNavItems, activeTab]);

  // Dual Mode Switcher & Online GitHub Sync
  const handleRunOnlineSync = useCallback(async () => {
    if (!navigator.onLine) {
      setAppMode('offline');
      showToast('error', 'Tidak ada koneksi internet. Tetap bekerja pada Mode Offline perangkat.');
      return;
    }
    setSyncing(true);
    try {
      const res = await fetch('/api/sync/github', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ offlineNote: 'Sinkronisasi manual dari Dasbor Iuran Angkatan' }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyinkronkan dengan GitHub.');
        return;
      }
      setAppMode('online');
      setDb(data.db as AppDatabase);
      if (sessionUser?.role === 'admin') {
        await saveOfflineDatabase(data.db as AppDatabase);
      }
      await refreshBootstrapStatus();
      await refreshPublicLanding();
      const msg = data.remoteFetched
        ? `Sinkronisasi GitHub berhasil (${data.appliedChanges?.length ? data.appliedChanges.join(', ') : 'semua data mutakhir'}).`
        : `Mode Online aktif · Database tersinkronisasi (${data.db.syncConfig.currentAppVersion}).`;
      setSyncMessage(msg);
      showToast('success', msg);
    } catch {
      showToast('error', 'Gagal menghubungi server sinkronisasi. Beralih ke Mode Offline.');
      setAppMode('offline');
    } finally {
      setSyncing(false);
    }
  }, [authHeaders, sessionUser?.role, refreshBootstrapStatus, refreshPublicLanding, showToast]);

  const handleToggleMode = useCallback(
    async (next: 'online' | 'offline') => {
      if (next === 'offline') {
        await saveOfflineDatabase(db);
        setAppMode('offline');
        setSyncMessage('Mode Offline aktif — seluruh data disimpan dan dibaca langsung dari perangkat Anda.');
        showToast('success', 'Berpindah ke Mode Offline (IndexedDB perangkat).');
      } else {
        await handleRunOnlineSync();
      }
    },
    [db, handleRunOnlineSync, showToast]
  );

  // Dashboard Share button: automatically downloads Android APK package + opens WhatsApp Share Modal
  const handleTriggerShareApk = useCallback(() => {
    const version = db.syncConfig.currentAppVersion || 'v1.4.0';
    const link = document.createElement('a');
    link.href = '/api/download-apk';
    link.download = `IuranAngkatan-TrubusIman-${version}.apk`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setShareApkOpen(true);
    showToast('success', `Mengunduh paket Android APK (${version}) & membuka opsi bagikan WhatsApp.`);
  }, [db.syncConfig.currentAppVersion, showToast]);

  // =========================================================
  // MUTATION HANDLERS (DUAL-MODE: ONLINE API + OFFLINE INDEXEDDB)
  // =========================================================

  const handleSaveAppSettings = async (settings: Partial<AppSettings>): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      next.appSettings = { ...(next.appSettings || DEFAULT_APP_SETTINGS), ...settings };
      await persistLocalDb(next);
      setLandingData((prev) => ({ ...prev, appSettings: next.appSettings }));
      showToast('success', 'Identitas & pengaturan aplikasi disimpan secara lokal.');
      return true;
    }

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyimpan pengaturan aplikasi.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', 'Identitas, logo & pengaturan aplikasi berhasil diperbarui.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal saat menyimpan pengaturan aplikasi.');
      return false;
    }
  };

  const handleUpdateKetuaPin = async (
    newPin: string,
    level: AngkatanLevel | 'all' = 'all'
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/update-ketua-pin', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ ketuaPasscode: newPin, ketuaLevel: level }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal memperbarui PIN Ketua Angkatan.');
        return false;
      }
      await refreshKetuaPinStatus();
      await refreshBootstrapStatus();
      showToast(
        'success',
        level === 'all'
          ? 'PIN Default Ketua Angkatan 1–6 berhasil diperbarui.'
          : `PIN Khusus Ketua Angkatan ${level} berhasil diperbarui.`
      );
      return true;
    } catch {
      showToast('error', 'Koneksi gagal saat memperbarui PIN.');
      return false;
    }
  };

  const handleSaveStudent = async (student: Partial<Student>, editingId?: string): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      if (editingId) {
        const idx = next.students.findIndex((s) => s.id === editingId);
        if (idx >= 0) next.students[idx] = { ...next.students[idx], ...student } as Student;
      } else {
        const lvl = student.kelasLevel || 6;
        next.students.unshift({
          id: `std-off-${Date.now()}`,
          nis: (student.nis || `TI-K${lvl}-${Date.now().toString().slice(-3)}`).toUpperCase(),
          name: student.name || 'Santri Baru',
          gender: student.gender === 'Putri' ? 'Putri' : 'Putra',
          kelasLevel: lvl,
          kelas: student.kelas || `Kelas ${lvl}A`,
          jurusan: student.jurusan || 'KMI Reguler',
          angkatan: student.angkatan || `Angkatan ${lvl}`,
          status: student.status || 'Aktif',
          waliName: student.waliName || '-',
          waliPhone: student.waliPhone || '',
          asrama: student.asrama || '-',
        });
      }
      await persistLocalDb(next);
      showToast('success', 'Data santri disimpan ke database perangkat (Mode Offline).');
      return true;
    }

    try {
      const url = editingId ? `/api/students/${editingId}` : '/api/students';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(student),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyimpan data santri.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', editingId ? 'Data santri berhasil diperbarui.' : 'Santri baru berhasil ditambahkan.');
      return true;
    } catch {
      showToast('error', 'Koneksi terputus saat menyimpan santri.');
      return false;
    }
  };

  const handleDeleteStudent = async (studentId: string): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      next.students = next.students.filter((s) => s.id !== studentId);
      await persistLocalDb(next);
      showToast('success', 'Data santri dihapus secara lokal.');
      return true;
    }

    try {
      const res = await fetch(`/api/students/${studentId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menghapus data santri.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', 'Data santri berhasil dihapus.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal saat menghapus data santri.');
      return false;
    }
  };

  const handleImportStudentsExcel = async (
    rows: ParsedStudentRow[],
    defaultKelasLevel: AngkatanLevel,
    overwriteExisting: boolean
  ): Promise<{ ok: boolean; summary?: string }> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      let added = 0;
      let updated = 0;
      rows.forEach((row, idx) => {
        const nis = row.nis.toUpperCase();
        const existingIdx = next.students.findIndex((s) => s.nis.toUpperCase() === nis);
        const lvl = row.kelasLevel || defaultKelasLevel;
        if (existingIdx >= 0) {
          if (overwriteExisting) {
            next.students[existingIdx] = {
              ...next.students[existingIdx],
              ...row,
              nis,
              kelasLevel: lvl,
              angkatan: `Angkatan ${lvl}`,
            };
            updated += 1;
          }
        } else {
          next.students.unshift({
            id: `std-imp-${Date.now()}-${idx}`,
            nis,
            name: row.name,
            gender: row.gender,
            kelasLevel: lvl,
            kelas: row.kelas || `Kelas ${lvl}A`,
            jurusan: row.jurusan || 'KMI Reguler',
            angkatan: `Angkatan ${lvl}`,
            status: row.status || 'Aktif',
            waliName: row.waliName || '-',
            waliPhone: row.waliPhone || '',
            asrama: row.asrama || '-',
          });
          added += 1;
        }
      });
      await persistLocalDb(next);
      const summary = `Impor offline selesai: ${added} santri baru, ${updated} diperbarui.`;
      showToast('success', summary);
      return { ok: true, summary };
    }

    try {
      const res = await fetch('/api/students/import', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ rows, defaultKelasLevel, overwriteExisting }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal mengimpor data Excel santri.');
        return { ok: false, summary: data.error };
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      const summary = `Impor berhasil: ${data.added} santri ditambahkan, ${data.updated} diperbarui, ${data.skipped} dilewati.`;
      showToast('success', summary);
      return { ok: true, summary };
    } catch {
      showToast('error', 'Koneksi gagal saat mengimpor Excel.');
      return { ok: false, summary: 'Koneksi gagal.' };
    }
  };

  const handleSaveFeeSchema = async (
    schema: Partial<FeeSchema>,
    editingId?: string
  ): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      if (editingId) {
        const idx = next.feeSchemas.findIndex((f) => f.id === editingId);
        if (idx >= 0) {
          next.feeSchemas[idx] = {
            ...next.feeSchemas[idx],
            ...schema,
            amount: schema.type === 'Sumbangan Sukarela' ? null : Number(schema.amount ?? next.feeSchemas[idx].amount ?? 0),
          } as FeeSchema;
        }
      } else {
        next.feeSchemas.push({
          id: `fee-off-${Date.now()}`,
          code: (schema.code || 'POS').toUpperCase(),
          name: schema.name || 'Skema Baru',
          type: schema.type || 'Rutin Bulanan',
          amount: schema.type === 'Sumbangan Sukarela' ? null : Number(schema.amount) || 0,
          description: schema.description || '',
          dueDay: Number(schema.dueDay) || 10,
          active: true,
          targetTotal: Number(schema.targetTotal) || 0,
          periodLabel: schema.periodLabel || 'TA 2026/2027',
          angkatanLevels: schema.angkatanLevels?.length ? schema.angkatanLevels : [1, 2, 3, 4, 5, 6],
        });
      }
      await persistLocalDb(next);
      showToast('success', 'Skema iuran disimpan secara lokal.');
      return true;
    }

    try {
      const url = editingId ? `/api/fee-schemas/${editingId}` : '/api/fee-schemas';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(schema),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyimpan skema iuran.');
        return false;
      }
      await persistLocalDb(data.db);
      showToast('success', editingId ? 'Skema iuran berhasil diperbarui.' : 'Skema iuran baru berhasil ditambahkan.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal saat menyimpan skema iuran.');
      return false;
    }
  };

  const handleDeleteFeeSchema = async (schemaId: string): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      next.feeSchemas = next.feeSchemas.filter((f) => f.id !== schemaId);
      await persistLocalDb(next);
      showToast('success', 'Skema iuran dihapus secara lokal.');
      return true;
    }

    try {
      const res = await fetch(`/api/fee-schemas/${schemaId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menghapus skema iuran.');
        return false;
      }
      await persistLocalDb(data.db);
      showToast('success', 'Skema iuran berhasil dihapus.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal saat menghapus skema iuran.');
      return false;
    }
  };

  const handleSubmitPayment = async (payload: {
    studentId: string;
    feeSchemaId: string;
    periodMonth: string;
    amount: number;
    method: PaymentMethod;
    vaOrRefCode: string;
    proofImageUrl?: string;
    notes?: string;
  }): Promise<Payment | null> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      const st = next.students.find((s) => s.id === payload.studentId);
      const sc = next.feeSchemas.find((f) => f.id === payload.feeSchemaId);
      if (!st || !sc) return null;
      if (sessionUser?.role === 'ketua' && st.kelasLevel !== sessionUser.ketuaLevel) {
        showToast(
          'error',
          `Ketua Angkatan ${sessionUser.ketuaLevel} hanya dapat mencatat dana masuk santri Kelas ${sessionUser.ketuaLevel}.`
        );
        return null;
      }
      const requiresValidation =
        payload.method === 'Transfer BSI 7177124359' ||
        payload.method === 'Tunai ke Ketua Angkatan' ||
        payload.method === 'Transfer Manual';
      const isAutoLunas =
        sessionUser?.role === 'admin' || sessionUser?.role === 'ketua' || !requiresValidation;
      const created: Payment = {
        id: `pay-off-${Date.now()}`,
        receiptNumber: `KWT/TI-OFF/${new Date().getFullYear()}/${next.payments.length + 1}`,
        studentId: st.id,
        studentName: st.name,
        studentNis: st.nis,
        studentKelas: st.kelas,
        studentKelasLevel: st.kelasLevel,
        feeSchemaId: sc.id,
        feeName: sc.name,
        feeType: sc.type,
        periodMonth: payload.periodMonth,
        amount: payload.amount,
        method: payload.method,
        status: isAutoLunas ? 'Lunas' : 'Menunggu Validasi',
        proofImageUrl: payload.proofImageUrl,
        vaOrRefCode: payload.vaOrRefCode,
        notes: payload.notes,
        paidAt: new Date().toISOString(),
        verifiedBy: isAutoLunas ? sessionUser?.name || 'Verifikasi Lokal Offline' : undefined,
        verifiedAt: isAutoLunas ? new Date().toISOString() : undefined,
      };
      next.payments.unshift(created);
      await persistLocalDb(next);
      showToast('success', 'Transaksi pembayaran dicatat di database perangkat (Mode Offline).');
      return created;
    }

    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal memproses pembayaran.');
        return null;
      }
      setDb(data.db);
      if (sessionUser?.role === 'admin') await saveOfflineDatabase(data.db);
      showToast(
        'success',
        data.payment.status === 'Lunas'
          ? 'Pembayaran lunas terverifikasi! Kuitansi digital telah terbit.'
          : 'Konfirmasi pembayaran terkirim, menunggu validasi adm / Ketua Angkatan.'
      );
      return data.payment as Payment;
    } catch {
      showToast('error', 'Gagal mengirim pembayaran ke server.');
      return null;
    }
  };

  const handleValidatePayment = async (
    paymentId: string,
    decision: 'approve' | 'reject',
    reason?: string
  ): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      const p = next.payments.find((x) => x.id === paymentId);
      if (p) {
        p.status = decision === 'approve' ? 'Lunas' : 'Ditolak';
        p.verifiedBy = sessionUser?.name || 'adm (Offline)';
        p.verifiedAt = new Date().toISOString();
      }
      await persistLocalDb(next);
      showToast('success', 'Status pembayaran diperbarui (Mode Offline).');
      return true;
    }

    try {
      const res = await fetch(`/api/payments/${paymentId}/validate`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ decision, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal memvalidasi transfer.');
        return false;
      }
      setDb(data.db);
      if (sessionUser?.role === 'admin') await saveOfflineDatabase(data.db);
      showToast('success', decision === 'approve' ? 'Transfer berhasil divalidasi LUNAS.' : 'Transfer ditolak.');
      return true;
    } catch {
      showToast('error', 'Gagal menghubungi server.');
      return false;
    }
  };

  const handleAddRab = async (payload: Partial<RabItem>): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      next.rabItems.push({
        id: `rab-off-${Date.now()}`,
        code: payload.code || `RAB-${next.rabItems.length + 1}`,
        title: payload.title || 'Pos RAB Baru',
        category: payload.category || 'Operasional',
        allocatedAmount: Number(payload.allocatedAmount) || 0,
        period: payload.period || 'TA 2026/2027',
        description: payload.description || '',
        createdBy: sessionUser?.name || 'adm (Offline)',
        createdAt: new Date().toISOString(),
      });
      await persistLocalDb(next);
      showToast('success', 'Pos RAB disimpan secara lokal.');
      return true;
    }

    try {
      const res = await fetch('/api/rab', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menambah RAB.');
        return false;
      }
      setDb(data.db);
      if (sessionUser?.role === 'admin') await saveOfflineDatabase(data.db);
      showToast('success', 'Pos Rencana Anggaran Biaya (RAB) ditambahkan.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleAddExpense = async (payload: {
    rabItemId: string;
    title: string;
    amount: number;
    date: string;
    vendor: string;
    description: string;
    receiptImageUrl: string;
  }): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      const rab = next.rabItems.find((r) => r.id === payload.rabItemId);
      next.expenses.unshift({
        id: `exp-off-${Date.now()}`,
        rabItemId: payload.rabItemId,
        rabTitle: rab?.title || 'Pos RAB',
        category: rab?.category || 'Operasional',
        title: payload.title,
        amount: payload.amount,
        date: payload.date,
        vendor: payload.vendor,
        description: payload.description,
        receiptImageUrl: payload.receiptImageUrl,
        status: 'Menunggu Persetujuan adm',
        requestedBy: sessionUser?.name || 'adm (Offline)',
        requestedByLevel: sessionUser?.ketuaLevel,
        requestedAt: new Date().toISOString(),
      });
      await persistLocalDb(next);
      showToast('success', 'Pengajuan pencairan dicatat di perangkat (Menunggu Persetujuan adm).');
      return true;
    }

    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal mengajukan pencairan.');
        return false;
      }
      setDb(data.db);
      if (sessionUser?.role === 'admin') await saveOfflineDatabase(data.db);
      showToast('success', 'Pengajuan pencairan dana & foto nota terkirim untuk persetujuan adm.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleApproveExpense = async (
    expenseId: string,
    decision: 'approve' | 'reject',
    meta?: { reason?: string; pembinaApprovedBy?: string }
  ): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      const exp = next.expenses.find((e) => e.id === expenseId);
      if (exp) {
        exp.status = decision === 'approve' ? 'Disetujui' : 'Ditolak';
        exp.approvedBy = sessionUser?.name || 'adm (Offline)';
        exp.approvedAt = new Date().toISOString();
        if (decision === 'reject') exp.rejectionReason = meta?.reason;
        if (decision === 'approve' && meta?.pembinaApprovedBy) exp.pembinaApprovedBy = meta.pembinaApprovedBy;
      }
      await persistLocalDb(next);
      showToast('success', decision === 'approve' ? 'Pencairan disetujui adm (Mode Offline).' : 'Pengajuan ditolak.');
      return true;
    }

    try {
      const res = await fetch(`/api/expenses/${expenseId}/approve`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ decision, ...meta }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal memproses persetujuan.');
        return false;
      }
      await persistLocalDb(data.db);
      showToast(
        'success',
        decision === 'approve'
          ? 'Pencairan dana DISETUJUI adm & tercatat pada arus kas real-time.'
          : 'Pengajuan pencairan DITOLAK oleh adm.'
      );
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleSaveAnnouncement = async (
    payload: {
      title: string;
      category: Announcement['category'];
      content: string;
      pinned?: boolean;
    },
    editingId?: string
  ): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      if (editingId) {
        const idx = next.announcements.findIndex((a) => a.id === editingId);
        if (idx >= 0) next.announcements[idx] = { ...next.announcements[idx], ...payload };
      } else {
        next.announcements.unshift({
          id: `ann-off-${Date.now()}`,
          title: payload.title,
          category: payload.category,
          content: payload.content,
          author: sessionUser?.name || 'adm (Offline)',
          date: new Date().toISOString().slice(0, 10),
          source: 'Lokal',
          pinned: payload.pinned,
        });
      }
      await persistLocalDb(next);
      showToast('success', 'Berita acara disimpan di perangkat.');
      return true;
    }

    try {
      const url = editingId ? `/api/announcements/${editingId}` : '/api/announcements';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyimpan pengumuman.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', editingId ? 'Berita acara berhasil diperbarui.' : 'Pengumuman / Berita Acara berhasil diterbitkan.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleDeleteAnnouncement = async (id: string): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      next.announcements = next.announcements.filter((a) => a.id !== id);
      await persistLocalDb(next);
      showToast('success', 'Berita acara dihapus secara lokal.');
      return true;
    }

    try {
      const res = await fetch(`/api/announcements/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menghapus pengumuman.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', 'Pengumuman / Berita Acara berhasil dihapus.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleSavePoll = async (
    payload: {
      title: string;
      description: string;
      deadline: string;
      options: string[];
      status?: 'Dibuka' | 'Ditutup';
    },
    editingId?: string
  ): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      if (editingId) {
        const idx = next.polls.findIndex((p) => p.id === editingId);
        if (idx >= 0) {
          next.polls[idx] = {
            ...next.polls[idx],
            title: payload.title,
            description: payload.description,
            deadline: payload.deadline,
            status: payload.status || next.polls[idx].status,
            options: payload.options.map((label, i) => ({
              id: next.polls[idx].options[i]?.id || `opt-${Date.now()}-${i}`,
              label,
              votes: next.polls[idx].options[i]?.votes || 0,
            })),
          };
        }
      } else {
        next.polls.unshift({
          id: `poll-off-${Date.now()}`,
          title: payload.title,
          description: payload.description,
          createdBy: sessionUser?.name || 'adm (Offline)',
          createdAt: new Date().toISOString().slice(0, 10),
          deadline: payload.deadline,
          status: payload.status || 'Dibuka',
          options: payload.options.map((label, idx) => ({ id: `opt-${Date.now()}-${idx}`, label, votes: 0 })),
          votedIdentifiers: [],
        });
      }
      await persistLocalDb(next);
      showToast('success', 'Voting disimpan di perangkat.');
      return true;
    }

    try {
      const url = editingId ? `/api/polls/${editingId}` : '/api/polls';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyimpan voting.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', editingId ? 'Agenda voting berhasil diperbarui.' : 'Jajak pendapat baru berhasil dibuka.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleDeletePoll = async (id: string): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      next.polls = next.polls.filter((p) => p.id !== id);
      await persistLocalDb(next);
      showToast('success', 'Voting dihapus secara lokal.');
      return true;
    }

    try {
      const res = await fetch(`/api/polls/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menghapus voting.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', 'Agenda voting berhasil dihapus.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleVotePoll = async (pollId: string, optionId: string): Promise<boolean> => {
    if (appMode === 'offline') {
      const next: AppDatabase = structuredClone(db);
      const poll = next.polls.find((p) => p.id === pollId);
      const voterKey = sessionUser ? sessionUser.nis || `${sessionUser.role}:${sessionUser.name}` : 'offline-user';
      if (poll && !poll.votedIdentifiers.includes(voterKey)) {
        const opt = poll.options.find((o) => o.id === optionId);
        if (opt) {
          opt.votes += 1;
          poll.votedIdentifiers.push(voterKey);
        }
      }
      await persistLocalDb(next);
      showToast('success', 'Suara Anda dicatat secara lokal.');
      return true;
    }

    try {
      const res = await fetch(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ optionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal mencatat suara.');
        return false;
      }
      setDb(data.db);
      if (sessionUser?.role === 'admin') await saveOfflineDatabase(data.db);
      showToast('success', 'Terima kasih! Suara Anda tercatat secara transparan.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleTogglePollStatus = async (pollId: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/polls/${pollId}/close`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal mengubah status voting.');
        return false;
      }
      await persistLocalDb(data.db);
      await refreshPublicLanding();
      showToast('success', 'Status voting diperbarui.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handlePublishVersion = async (payload: {
    type: 'Major' | 'Minor' | 'Patch';
    title: string;
    changes: VersionChangeItem[];
  }): Promise<boolean> => {
    try {
      const res = await fetch('/api/versions', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal mencatat versi.');
        return false;
      }
      await persistLocalDb(data.db);
      showToast('success', `Versi ${data.version.version} berhasil dicatat otomatis ke Changelog.`);
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const handleSaveSyncConfig = async (cfg: Partial<SyncConfig>): Promise<boolean> => {
    try {
      const res = await fetch('/api/sync/config', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(cfg),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal menyimpan konfigurasi GitHub.');
        return false;
      }
      await persistLocalDb(data.db);
      showToast('success', 'Konfigurasi repositori GitHub Sync berhasil diperbarui.');
      return true;
    } catch {
      showToast('error', 'Koneksi gagal.');
      return false;
    }
  };

  const openRoleAuth = useCallback((initialRole: UserRole = 'admin') => {
    setAuthInitialRole(initialRole);
    setAuthModalOpen(true);
  }, []);

  // =========================================================
  // GATE 1: UNAUTHENTICATED LANDING PAGE (NO APP MENU SHOWN)
  // =========================================================
  if (!sessionUser) {
    return (
      <>
        {loadingLanding ? (
          <div className="min-h-screen bg-[#FAFBF9] flex items-center justify-center p-6">
            <div className="w-full max-w-2xl space-y-4">
              <div className="h-12 rounded-xl bg-slate-200/70 animate-pulse" />
              <div className="h-64 rounded-2xl bg-slate-200/70 animate-pulse" />
              <div className="grid grid-cols-3 gap-4">
                <div className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
              </div>
            </div>
          </div>
        ) : (
          <LandingPage
            landing={landingData}
            onOpenAuth={openRoleAuth}
            isInstallable={isInstallable}
            isInstalled={isInstalled}
            onInstallPwa={install}
          />
        )}

        <AuthModal
          open={authModalOpen}
          initialRole={authInitialRole}
          onClose={() => setAuthModalOpen(false)}
          bootstrapStatus={bootstrapStatus}
          students={landingData.studentPicker}
          appSettings={landingData.appSettings}
          isOfflineMode={appMode === 'offline'}
          onAuthenticated={handleAuthenticated}
          onBootstrapUpdated={refreshBootstrapStatus}
        />

        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
              toast.kind === 'success'
                ? 'border-emerald-200 bg-emerald-900 text-white'
                : 'border-red-200 bg-red-700 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}
      </>
    );
  }

  // =========================================================
  // GATE 2: AUTHENTICATED ROLE-SCOPED APPLICATION WORKSPACE
  // =========================================================
  const activeSettings = db.appSettings || landingData.appSettings || DEFAULT_APP_SETTINGS;
  const currentNavMeta = visibleNavItems.find((i) => i.id === activeTab) || visibleNavItems[0];
  const currentBalance =
    db.publicTotals?.currentBalance ??
    db.payments.filter((p) => p.status === 'Lunas').reduce((s, p) => s + p.amount, 0) -
      db.expenses.filter((e) => e.status === 'Disetujui').reduce((s, e) => s + e.amount, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (260px institutional workspace) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <img
            src={activeSettings.logoUrl || '/logo-trubus-iman.png'}
            alt={`Logo ${activeSettings.institutionName}`}
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-lg border border-slate-200 object-contain shrink-0 bg-white p-0.5"
          />
          <div className="min-w-0">
            <p className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
              {activeSettings.appName}
            </p>
            <p className="text-[11px] font-medium text-emerald-800 truncate">
              {activeSettings.institutionName}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-1.5 text-xs">
          <p className="font-semibold text-slate-800 truncate">{sessionUser.name}</p>
          <p className="text-[11px] text-emerald-800 font-medium truncate">{sessionUser.label}</p>
          <p className="text-[11px] font-mono text-slate-400">
            {db.syncConfig.currentAppVersion} · {appMode === 'offline' ? 'Offline DB' : 'Online Sync'}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={activeSettings.logoUrl || '/logo-trubus-iman.png'}
                  alt={`Logo ${activeSettings.institutionName}`}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg border border-slate-200 object-contain bg-white p-0.5 shrink-0"
                />
                <span className="text-sm font-bold text-slate-900 truncate">{activeSettings.appName}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold cursor-pointer ${
                      isActive ? 'bg-emerald-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4 text-xs">
              <p className="font-semibold text-slate-900 truncate">{sessionUser.name}</p>
              <p className="text-[11px] text-emerald-800 truncate">{sessionUser.label}</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap">{activeSettings.appName}</span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-600 truncate">{currentNavMeta?.label || 'Dasbor'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>
                Keluar (
                {sessionUser.role === 'admin'
                  ? 'adm'
                  : sessionUser.role === 'ketua'
                    ? `Ketua Angk. ${sessionUser.ketuaLevel ?? ''}`
                    : 'Wali'}
                )
              </span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loadingWorkspace ? (
            <div className="space-y-4">
              <div className="h-20 rounded-xl bg-slate-200/70 animate-pulse" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 rounded-xl bg-slate-200/70 animate-pulse" />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-slate-200/70 animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  db={db}
                  sessionUser={sessionUser}
                  appMode={appMode}
                  syncing={syncing}
                  syncMessage={syncMessage}
                  onToggleMode={handleToggleMode}
                  onTriggerShareApk={handleTriggerShareApk}
                  onNavigate={(tab) => setActiveTab(tab as NavTabId)}
                  onInspectReceipt={(p) => setActiveReceipt(p)}
                />
              )}

              {activeTab === 'students' && (sessionUser.role === 'admin' || sessionUser.role === 'ketua') && (
                <StudentsSchemasView
                  db={db}
                  sessionUser={sessionUser}
                  onSaveStudent={handleSaveStudent}
                  onDeleteStudent={handleDeleteStudent}
                  onSaveFeeSchema={handleSaveFeeSchema}
                  onDeleteFeeSchema={handleDeleteFeeSchema}
                  onOpenSettingsImport={
                    sessionUser.role === 'admin' ? () => setActiveTab('settings') : undefined
                  }
                  onRequestAuth={() => openRoleAuth('admin')}
                />
              )}

              {activeTab === 'payments' && (
                <PaymentsControlView
                  db={db}
                  sessionUser={sessionUser}
                  onSubmitPayment={handleSubmitPayment}
                  onValidatePayment={handleValidatePayment}
                  onInspectReceipt={(p) => setActiveReceipt(p)}
                  onRequestAuth={() => openRoleAuth('wali')}
                />
              )}

              {activeTab === 'outflow' && (sessionUser.role === 'admin' || sessionUser.role === 'ketua') && (
                <OutflowRabView
                  db={db}
                  sessionUser={sessionUser}
                  onAddRab={handleAddRab}
                  onAddExpense={handleAddExpense}
                  onApproveExpense={handleApproveExpense}
                  onRequestAuth={() => openRoleAuth('admin')}
                />
              )}

              {activeTab === 'communication' && (sessionUser.role === 'admin' || sessionUser.role === 'wali') && (
                <CommunicationView
                  db={db}
                  sessionUser={sessionUser}
                  onSaveAnnouncement={handleSaveAnnouncement}
                  onDeleteAnnouncement={handleDeleteAnnouncement}
                  onSavePoll={handleSavePoll}
                  onDeletePoll={handleDeletePoll}
                  onVotePoll={handleVotePoll}
                  onTogglePollStatus={handleTogglePollStatus}
                  onRequestAuth={() => openRoleAuth('wali')}
                />
              )}

              {activeTab === 'reports' && sessionUser.role === 'admin' && (
                <ReportsAuditVersionView
                  db={db}
                  sessionUser={sessionUser}
                  appMode={appMode}
                  syncing={syncing}
                  onPublishVersion={handlePublishVersion}
                  onSaveSyncConfig={handleSaveSyncConfig}
                  onRunOnlineSync={handleRunOnlineSync}
                  onUpdateKetuaPin={(pin) => handleUpdateKetuaPin(pin, 'all')}
                  onRequestAuth={() => openRoleAuth('admin')}
                />
              )}

              {activeTab === 'settings' && sessionUser.role === 'admin' && (
                <AppSettingsView
                  db={db}
                  ketuaPinStatus={ketuaPinStatus}
                  onSaveAppSettings={handleSaveAppSettings}
                  onUpdateKetuaPin={handleUpdateKetuaPin}
                  onSaveStudent={handleSaveStudent}
                  onDeleteStudent={handleDeleteStudent}
                  onImportStudentsExcel={handleImportStudentsExcel}
                  onSaveFeeSchema={handleSaveFeeSchema}
                  onDeleteFeeSchema={handleDeleteFeeSchema}
                  onSaveAnnouncement={handleSaveAnnouncement}
                  onDeleteAnnouncement={handleDeleteAnnouncement}
                  onSavePoll={handleSavePoll}
                  onDeletePoll={handleDeletePoll}
                />
              )}
            </>
          )}
        </main>

        {/* Quiet Institutional Footer */}
        <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>
              {activeSettings.appName} — {activeSettings.institutionName}
            </span>
            <span>Transparansi · Kemudahan Pembayaran · Akuntabilitas Pelaporan</span>
          </div>
        </footer>
      </div>

      {/* Workspace Modals */}
      <ReceiptModal
        payment={activeReceipt}
        student={db.students.find((s) => s.id === activeReceipt?.studentId)}
        appSettings={activeSettings}
        onClose={() => setActiveReceipt(null)}
      />

      <ShareApkModal
        open={shareApkOpen}
        onClose={() => setShareApkOpen(false)}
        appVersion={db.syncConfig.currentAppVersion}
        currentBalance={currentBalance}
        activeStudentsCount={db.publicTotals?.activeStudentsCount ?? db.students.filter((s) => s.status === 'Aktif').length}
        hasCustomGithubApk={Boolean(db.syncConfig.apkReleaseUrl)}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.kind === 'success'
              ? 'border-emerald-200 bg-emerald-900 text-white'
              : 'border-red-200 bg-red-700 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
