export type UserRole = 'admin' | 'ketua' | 'wali';

export type AngkatanLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface SessionUser {
  role: UserRole;
  name: string;
  label: string;
  ketuaLevel?: AngkatanLevel; // 1..6 khusus Ketua Angkatan sesuai kelas santrinya
  studentId?: string;
  nis?: string;
}

export interface AdArtChapter {
  bab: string;
  title: string;
  points: string[];
}

export interface LandingPillar {
  code: string;
  title: string;
  description: string;
}

export interface LandingPageContent {
  heroEyebrow: string;
  heroTitle: string;
  heroDescription: string;
  heroImageUrl: string;
  heroImageCaption: string;
  heroImageDescription: string;
  tujuanEyebrow: string;
  tujuanTitle: string;
  tujuanDescription: string;
  tujuanImageUrl: string;
  tujuanImageCaption: string;
  pillars: LandingPillar[];
  paymentBannerEyebrow: string;
  paymentBannerTitle: string;
  paymentBannerDescription: string;
  rolesEyebrow: string;
  rolesTitle: string;
  rolesDescription: string;
}

export interface AppSettings {
  appName: string;
  appSubtitle: string;
  institutionName: string;
  logoUrl: string;
  bsiAccount: string;
  bsiAccountName: string;
  adArtIntro: string;
  adArtChapters: AdArtChapter[];
  landingContent: LandingPageContent;
}

export interface PublicTotals {
  totalInflow: number;
  totalOutflow: number;
  currentBalance: number;
  activeStudentsCount: number;
}

export interface AngkatanMonthlyTarget {
  monthLabel: string;
  routineTarget: number;
  nonRoutineTarget: number;
  monthlyTarget: number;
  monthlyCollected: number;
  monthlyPercent: number;
}

export interface AngkatanSchemaProgress {
  schemaId: string;
  code: string;
  name: string;
  type: FeeType;
  amount: number | null;
  dueDay: number;
  periodLabel: string;
  description: string;
  targetAmount: number;
  collectedAmount: number;
  paidCount: number;
  activeStudentsCount: number;
  percentCollected: number;
}

export interface AngkatanLedgerEntry {
  id: string;
  dateIso: string;
  type: 'Pemasukan' | 'Pengeluaran';
  title: string;
  category: string;
  methodOrSource: string;
  recordedBy: string;
  status: string;
  amount: number;
  receiptImageUrl?: string;
  periodMonth?: string;
  isOwnStudent?: boolean;
}

export interface AngkatanTransparencySummary {
  kelasLevel: AngkatanLevel;
  angkatanLabel: string;
  activeStudentsCount: number;
  totalInflow: number;
  totalOutflow: number;
  currentBalance: number;
  totalTarget: number;
  overallPercentPaid: number;
  currentMonthLabel: string;
  monthlyTargets: AngkatanMonthlyTarget[];
  schemaProgress: AngkatanSchemaProgress[];
  ledger: AngkatanLedgerEntry[];
}

export interface StudentPickerItem {
  id: string;
  nis: string;
  name: string;
  kelas: string;
  kelasLevel: AngkatanLevel;
  waliName: string;
}

export interface PublicLandingData {
  appSettings: AppSettings;
  currentAppVersion: string;
  totals: PublicTotals;
  angkatanCounts: Record<AngkatanLevel, number>;
  studentPicker: StudentPickerItem[];
}

export interface KetuaPinStatus {
  hasGlobalPin: boolean;
  customLevels: AngkatanLevel[];
}

export interface Student {
  id: string;
  nis: string;
  name: string;
  gender: 'Putra' | 'Putri';
  kelasLevel: AngkatanLevel; // 1..6 (Kelas 1 s/d Kelas 6 KMI Trubus Iman)
  kelas: string;
  jurusan: 'IPA' | 'IPS' | 'Keagamaan' | 'KMI Reguler';
  angkatan: string;
  status: 'Aktif' | 'Cuti' | 'Alumni';
  waliName: string;
  waliPhone: string;
  asrama: string;
}

export type FeeType = 'Rutin Bulanan' | 'Sumbangan Sukarela' | 'Dana Insidental';

export interface FeeSchema {
  id: string;
  code: string;
  name: string;
  type: FeeType;
  amount: number | null; // null untuk Sumbangan Sukarela (tanpa nominal patokan)
  description: string;
  dueDay: number;
  active: boolean;
  targetTotal: number;
  periodLabel: string;
  angkatanLevels: AngkatanLevel[]; // Kosong atau [1..6] = semua angkatan; subset = khusus angkatan tertentu
}

export type PaymentMethod =
  | 'Transfer BSI 7177124359'
  | 'Tunai ke Ketua Angkatan'
  | 'QRIS'
  | 'VA BSI'
  | 'VA BRI'
  | 'GoPay / E-Wallet'
  | 'Transfer Manual';

export type PaymentStatus = 'Lunas' | 'Menunggu Validasi' | 'Ditolak';

export interface Payment {
  id: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  studentNis: string;
  studentKelas: string;
  studentKelasLevel: AngkatanLevel;
  feeSchemaId: string;
  feeName: string;
  feeType: FeeType;
  periodMonth: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  proofImageUrl?: string;
  vaOrRefCode: string;
  notes?: string;
  paidAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface RabItem {
  id: string;
  code: string;
  title: string;
  category: 'Wisuda / Haflah' | 'Kenang-kenangan' | 'Dana Sosial' | 'Buku Tahunan' | 'Operasional';
  allocatedAmount: number;
  period: string;
  description: string;
  createdBy: string;
  createdAt: string;
}

export type ExpenseStatus = 'Menunggu Persetujuan adm' | 'Disetujui' | 'Ditolak';

export interface Expense {
  id: string;
  rabItemId: string;
  rabTitle: string;
  category: string;
  title: string;
  amount: number;
  date: string;
  vendor: string;
  description: string;
  receiptImageUrl: string;
  status: ExpenseStatus;
  requestedBy: string;
  requestedByLevel?: AngkatanLevel;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  pembinaApprovedBy?: string;
}

export interface Announcement {
  id: string;
  title: string;
  category: 'Notulensi Rapat' | 'Dokumentasi Kegiatan' | 'Kebijakan' | 'Info Pusat GitHub';
  content: string;
  author: string;
  date: string;
  imageUrl?: string;
  pinned?: boolean;
  source: 'Lokal' | 'GitHub Pusat';
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface Poll {
  id: string;
  title: string;
  description: string;
  createdBy: string;
  createdAt: string;
  deadline: string;
  status: 'Dibuka' | 'Ditutup';
  options: PollOption[];
  votedIdentifiers: string[];
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}

export interface VersionChangeItem {
  kind: 'Penambahan' | 'Perubahan' | 'Perbaikan' | 'Keamanan';
  detail: string;
}

export interface AppVersionEntry {
  id: string;
  version: string;
  releaseDate: string;
  type: 'Major' | 'Minor' | 'Patch';
  title: string;
  author: string;
  source: 'Otomatis Sistem' | 'Rilis adm' | 'Sinkronisasi GitHub';
  changes: VersionChangeItem[];
}

export interface ReminderSchedule {
  id: string;
  feeSchemaId: string;
  daysBeforeDue: number;
  channel: 'WhatsApp' | 'Notifikasi Aplikasi';
  templateMessage: string;
  enabled: boolean;
  lastSentAt?: string;
}

export interface SyncConfig {
  repoOwner: string;
  repoName: string;
  branch: string;
  manifestPath: string;
  apkReleaseUrl: string;
  lastSyncedAt: string | null;
  lastSyncStatus: string;
  currentAppVersion: string;
}

export interface AppDatabase {
  appSettings: AppSettings;
  publicTotals?: PublicTotals;
  angkatanTransparency?: AngkatanTransparencySummary;
  students: Student[];
  feeSchemas: FeeSchema[];
  payments: Payment[];
  rabItems: RabItem[];
  expenses: Expense[];
  announcements: Announcement[];
  polls: Poll[];
  auditLogs: AuditLog[];
  versions: AppVersionEntry[];
  reminders: ReminderSchedule[];
  syncConfig: SyncConfig;
  updatedAt: string;
}

export interface AuthBootstrapStatus {
  adminConfigured: boolean;
  ketuaConfigured: boolean;
  usingEnvAdmin: boolean;
}
