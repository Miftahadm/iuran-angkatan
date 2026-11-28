import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  LayoutTemplate,
  Megaphone,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { EMBLEM_IMAGE } from '../data/seedData.ts';
import type {
  AngkatanLevel,
  Announcement,
  AppDatabase,
  AppSettings,
  FeeSchema,
  FeeType,
  KetuaPinStatus,
  Poll,
  Student,
} from '../types.ts';
import {
  downloadStudentsExcelTemplate,
  parseStudentsExcelFile,
  type ParsedStudentRow,
} from '../utils/excelStudents.ts';
import { formatDateID, formatRupiah } from '../utils/formatters.ts';
import { LandingPageManagerPanel } from './LandingPageManagerPanel.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface AppSettingsViewProps {
  db: AppDatabase;
  ketuaPinStatus: KetuaPinStatus;
  onSaveAppSettings: (settings: Partial<AppSettings>) => Promise<boolean>;
  onUpdateKetuaPin: (newPin: string, level: AngkatanLevel | 'all') => Promise<boolean>;
  onSaveStudent: (student: Partial<Student>, editingId?: string) => Promise<boolean>;
  onDeleteStudent: (studentId: string) => Promise<boolean>;
  onImportStudentsExcel: (
    rows: ParsedStudentRow[],
    defaultKelasLevel: AngkatanLevel,
    overwriteExisting: boolean
  ) => Promise<{ ok: boolean; summary?: string }>;
  onSaveFeeSchema: (schema: Partial<FeeSchema>, editingId?: string) => Promise<boolean>;
  onDeleteFeeSchema: (schemaId: string) => Promise<boolean>;
  onSaveAnnouncement: (
    payload: { title: string; category: Announcement['category']; content: string; pinned?: boolean },
    editingId?: string
  ) => Promise<boolean>;
  onDeleteAnnouncement: (id: string) => Promise<boolean>;
  onSavePoll: (
    payload: { title: string; description: string; deadline: string; options: string[]; status?: 'Dibuka' | 'Ditutup' },
    editingId?: string
  ) => Promise<boolean>;
  onDeletePoll: (id: string) => Promise<boolean>;
}

const ANGKATAN_LEVELS: AngkatanLevel[] = [1, 2, 3, 4, 5, 6];

type SettingsSubTab = 'identity' | 'landing' | 'pins' | 'students' | 'schemas' | 'communication';

export const AppSettingsView: React.FC<AppSettingsViewProps> = ({
  db,
  ketuaPinStatus,
  onSaveAppSettings,
  onUpdateKetuaPin,
  onSaveStudent,
  onDeleteStudent,
  onImportStudentsExcel,
  onSaveFeeSchema,
  onDeleteFeeSchema,
  onSaveAnnouncement,
  onDeleteAnnouncement,
  onSavePoll,
  onDeletePoll,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>('identity');
  const [saving, setSaving] = useState(false);

  // 1. Identity & Logo state
  const [identityForm, setIdentityForm] = useState({
    appName: db.appSettings.appName,
    appSubtitle: db.appSettings.appSubtitle,
    institutionName: db.appSettings.institutionName,
    logoUrl: db.appSettings.logoUrl,
    bsiAccount: db.appSettings.bsiAccount,
    bsiAccountName: db.appSettings.bsiAccountName,
    adArtIntro: db.appSettings.adArtIntro,
  });

  useEffect(() => {
    setIdentityForm({
      appName: db.appSettings.appName,
      appSubtitle: db.appSettings.appSubtitle,
      institutionName: db.appSettings.institutionName,
      logoUrl: db.appSettings.logoUrl,
      bsiAccount: db.appSettings.bsiAccount,
      bsiAccountName: db.appSettings.bsiAccountName,
      adArtIntro: db.appSettings.adArtIntro,
    });
  }, [db.appSettings]);

  // 2. PIN Ketua Angkatan 1-6 state
  const [pinTarget, setPinTarget] = useState<AngkatanLevel | 'all'>('all');
  const [pinInput, setPinInput] = useState('');

  // 3. Students + Excel Import state
  const [selectedClass, setSelectedClass] = useState<AngkatanLevel>(6);
  const [stSearch, setStSearch] = useState('');
  const [stSelectedIds, setStSelectedIds] = useState<string[]>([]);
  const [stModalOpen, setStModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stForm, setStForm] = useState({
    nis: '',
    name: '',
    gender: 'Putra' as 'Putra' | 'Putri',
    kelasLevel: 6 as AngkatanLevel,
    kelas: 'Kelas 6A Putra',
    jurusan: 'IPA' as Student['jurusan'],
    status: 'Aktif' as Student['status'],
    waliName: '',
    waliPhone: '628',
    asrama: '',
  });
  const [excelPreview, setExcelPreview] = useState<ParsedStudentRow[]>([]);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelError, setExcelError] = useState('');
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  // 4. Fee Schemas (per Angkatan) state
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const [editingSchema, setEditingSchema] = useState<FeeSchema | null>(null);
  const [scForm, setScForm] = useState({
    code: '',
    name: '',
    type: 'Rutin Bulanan' as FeeType,
    amount: '50000',
    dueDay: '10',
    targetTotal: '4800000',
    periodLabel: 'TA 2026/2027',
    description: '',
    angkatanLevels: [...ANGKATAN_LEVELS] as AngkatanLevel[],
  });

  // 5. Announcements & Polls CRUD state
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [annForm, setAnnForm] = useState({
    title: '',
    category: 'Notulensi Rapat' as Announcement['category'],
    content: '',
    pinned: false,
  });

  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState<Poll | null>(null);
  const [pollForm, setPollForm] = useState({
    title: '',
    description: '',
    deadline: '2026-12-20',
    option1: '',
    option2: '',
    option3: '',
    status: 'Dibuka' as 'Dibuka' | 'Ditutup',
  });

  // Confirm delete inline state (avoid window.confirm in iframe)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setIdentityForm((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSaveAppSettings(identityForm);
    setSaving(false);
  };

  const handleSubmitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) return;
    setSaving(true);
    const ok = await onUpdateKetuaPin(pinInput.trim(), pinTarget);
    setSaving(false);
    if (ok) setPinInput('');
  };

  // Students scoped to chosen Kelas in settings
  const classStudents = useMemo(
    () => db.students.filter((s) => s.kelasLevel === selectedClass),
    [db.students, selectedClass]
  );

  const studentFilterOptions = useMemo(
    () =>
      classStudents.map((s) => ({
        id: s.id,
        label: `${s.name} (${s.nis})`,
        sublabel: `${s.kelas} · ${s.gender} · Wali: ${s.waliName}`,
      })),
    [classStudents]
  );

  const filteredClassStudents = useMemo(() => {
    const q = stSearch.trim().toLowerCase();
    return classStudents.filter((s) => {
      if (stSelectedIds.length > 0 && !stSelectedIds.includes(s.id)) return false;
      if (!q) return true;
      return `${s.nis} ${s.name} ${s.kelas} ${s.waliName} ${s.asrama}`.toLowerCase().includes(q);
    });
  }, [classStudents, stSearch, stSelectedIds]);

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExcelError('');
    try {
      const parsed = await parseStudentsExcelFile(file, selectedClass);
      if (parsed.length === 0) {
        setExcelError('Tidak ditemukan baris data santri pada berkas Excel. Pastikan memakai format template resmi.');
        setExcelPreview([]);
        return;
      }
      setExcelFileName(file.name);
      setExcelPreview(parsed);
    } catch {
      setExcelError('Gagal membaca berkas Excel (.xlsx/.csv). Pastikan file tidak terenkripsi dan sesuai template.');
      setExcelPreview([]);
    }
  };

  const handleConfirmExcelImport = async () => {
    if (excelPreview.length === 0) return;
    setSaving(true);
    const result = await onImportStudentsExcel(excelPreview, selectedClass, overwriteExisting);
    setSaving(false);
    if (result.ok) {
      setExcelPreview([]);
      setExcelFileName('');
    }
  };

  const openAddStudent = () => {
    setEditingStudent(null);
    setStForm({
      nis: `TI-K${selectedClass}-${String(classStudents.length + 1).padStart(3, '0')}`,
      name: '',
      gender: 'Putra',
      kelasLevel: selectedClass,
      kelas: `Kelas ${selectedClass}A Putra`,
      jurusan: selectedClass >= 4 ? 'IPA' : 'KMI Reguler',
      status: 'Aktif',
      waliName: '',
      waliPhone: '628',
      asrama: '',
    });
    setStModalOpen(true);
  };

  const openEditStudent = (st: Student) => {
    setEditingStudent(st);
    setStForm({
      nis: st.nis,
      name: st.name,
      gender: st.gender,
      kelasLevel: st.kelasLevel,
      kelas: st.kelas,
      jurusan: st.jurusan,
      status: st.status,
      waliName: st.waliName,
      waliPhone: st.waliPhone,
      asrama: st.asrama,
    });
    setStModalOpen(true);
  };

  const submitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSaveStudent(
      { ...stForm, angkatan: `Angkatan ${stForm.kelasLevel} (Kelas ${stForm.kelasLevel})` },
      editingStudent?.id
    );
    setSaving(false);
    if (ok) setStModalOpen(false);
  };

  const openAddSchema = () => {
    setEditingSchema(null);
    setScForm({
      code: '',
      name: '',
      type: 'Rutin Bulanan',
      amount: '50000',
      dueDay: '10',
      targetTotal: '4800000',
      periodLabel: 'TA 2026/2027',
      description: '',
      angkatanLevels: [...ANGKATAN_LEVELS],
    });
    setSchemaModalOpen(true);
  };

  const openEditSchema = (f: FeeSchema) => {
    setEditingSchema(f);
    setScForm({
      code: f.code,
      name: f.name,
      type: f.type,
      amount: f.amount === null ? '' : String(f.amount),
      dueDay: String(f.dueDay),
      targetTotal: String(f.targetTotal),
      periodLabel: f.periodLabel,
      description: f.description,
      angkatanLevels: f.angkatanLevels?.length ? [...f.angkatanLevels] : [...ANGKATAN_LEVELS],
    });
    setSchemaModalOpen(true);
  };

  const toggleSchemaLevel = (lvl: AngkatanLevel) => {
    setScForm((prev) => {
      const exists = prev.angkatanLevels.includes(lvl);
      const next = exists
        ? prev.angkatanLevels.filter((x) => x !== lvl)
        : [...prev.angkatanLevels, lvl].sort((a, b) => a - b);
      return { ...prev, angkatanLevels: next.length > 0 ? next : [lvl] };
    });
  };

  const submitSchema = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSaveFeeSchema(
      {
        code: scForm.code,
        name: scForm.name,
        type: scForm.type,
        amount: scForm.type === 'Sumbangan Sukarela' ? null : Number(scForm.amount) || 0,
        dueDay: Number(scForm.dueDay) || 10,
        targetTotal: Number(scForm.targetTotal) || 0,
        periodLabel: scForm.periodLabel,
        description: scForm.description,
        angkatanLevels: scForm.angkatanLevels,
      },
      editingSchema?.id
    );
    setSaving(false);
    if (ok) setSchemaModalOpen(false);
  };

  const openAddAnn = () => {
    setEditingAnn(null);
    setAnnForm({ title: '', category: 'Notulensi Rapat', content: '', pinned: false });
    setAnnModalOpen(true);
  };

  const openEditAnn = (a: Announcement) => {
    setEditingAnn(a);
    setAnnForm({ title: a.title, category: a.category, content: a.content, pinned: Boolean(a.pinned) });
    setAnnModalOpen(true);
  };

  const submitAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSaveAnnouncement(annForm, editingAnn?.id);
    setSaving(false);
    if (ok) setAnnModalOpen(false);
  };

  const openAddPoll = () => {
    setEditingPoll(null);
    setPollForm({
      title: '',
      description: '',
      deadline: '2026-12-20',
      option1: '',
      option2: '',
      option3: '',
      status: 'Dibuka',
    });
    setPollModalOpen(true);
  };

  const openEditPoll = (p: Poll) => {
    setEditingPoll(p);
    setPollForm({
      title: p.title,
      description: p.description,
      deadline: p.deadline,
      option1: p.options[0]?.label || '',
      option2: p.options[1]?.label || '',
      option3: p.options[2]?.label || '',
      status: p.status,
    });
    setPollModalOpen(true);
  };

  const submitPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [pollForm.option1, pollForm.option2, pollForm.option3]
      .map((s) => s.trim())
      .filter(Boolean);
    if (options.length < 2) return;
    setSaving(true);
    const ok = await onSavePoll(
      {
        title: pollForm.title,
        description: pollForm.description,
        deadline: pollForm.deadline,
        options,
        status: pollForm.status,
      },
      editingPoll?.id
    );
    setSaving(false);
    if (ok) setPollModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-tab Navigation */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-emerald-800" />
              <h1 className="text-lg font-bold text-slate-900">Pengaturan Aplikasi (Khusus adm)</h1>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Kelola logo &amp; nama aplikasi, tampilan &amp; teks Landing Page, tambah/edit/hapus AD/ART, PIN Ketua Angkatan 1–6, database santri (impor Excel &amp; template), skema iuran per angkatan, serta berita acara &amp; voting
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {[
            { id: 'identity' as SettingsSubTab, label: 'Logo & Nama Aplikasi', icon: Settings },
            {
              id: 'landing' as SettingsSubTab,
              label: `Landing Page & AD/ART (${db.appSettings.adArtChapters?.length || 0} BAB)`,
              icon: LayoutTemplate,
            },
            { id: 'pins' as SettingsSubTab, label: 'PIN Ketua Angkatan 1–6', icon: KeyRound },
            { id: 'students' as SettingsSubTab, label: `Santri & Impor Excel (${db.students.length})`, icon: Users },
            { id: 'schemas' as SettingsSubTab, label: `Skema Iuran Per Angkatan (${db.feeSchemas.length})`, icon: Wallet },
            {
              id: 'communication' as SettingsSubTab,
              label: `Berita Acara & Voting (${db.announcements.length + db.polls.length})`,
              icon: Megaphone,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  setConfirmDeleteId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: LOGO & NAMA APLIKASI */}
      {subTab === 'identity' && (
        <form onSubmit={handleSubmitIdentity} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-4">
            <h2 className="text-sm font-bold text-slate-900">Logo Aplikasi</h2>
            <p className="text-xs text-slate-500">
              Logo tampil di Landing Page, Sidebar, Modal Login, Kuitansi Digital, dan Kop PDF Resmi.
            </p>
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6">
              <img
                src={identityForm.logoUrl || EMBLEM_IMAGE}
                alt="Pratinjau Logo Aplikasi"
                className="h-24 w-24 rounded-xl border border-slate-200 bg-white object-contain p-1.5"
              />
              <p className="mt-3 text-xs font-bold text-slate-900 text-center">{identityForm.appName}</p>
              <p className="text-[11px] text-slate-500 text-center">{identityForm.institutionName}</p>
            </div>

            <div className="space-y-2">
              <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-emerald-800 hover:border-emerald-700 hover:bg-emerald-50">
                <Upload className="h-4 w-4" />
                <span>Unggah Logo Baru (PNG/JPG/WEBP)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setIdentityForm((prev) => ({ ...prev, logoUrl: EMBLEM_IMAGE }))}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Kembalikan Logo Default Trubus Iman</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-8 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Identitas Aplikasi &amp; Informasi AD/ART</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700">Nama Aplikasi</label>
                <input
                  required
                  value={identityForm.appName}
                  onChange={(e) => setIdentityForm({ ...identityForm, appName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nama Lembaga / Pondok</label>
                <input
                  required
                  value={identityForm.institutionName}
                  onChange={(e) => setIdentityForm({ ...identityForm, institutionName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700">Subjudul / Slogan Aplikasi</label>
              <input
                value={identityForm.appSubtitle}
                onChange={(e) => setIdentityForm({ ...identityForm, appSubtitle: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700">Nomor Rekening Resmi BSI</label>
                <input
                  required
                  value={identityForm.bsiAccount}
                  onChange={(e) => setIdentityForm({ ...identityForm, bsiAccount: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nama Pemilik Rekening BSI</label>
                <input
                  required
                  value={identityForm.bsiAccountName}
                  onChange={(e) => setIdentityForm({ ...identityForm, bsiAccountName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700">Pengantar AD/ART pada Landing Page</label>
              <textarea
                rows={4}
                value={identityForm.adArtIntro}
                onChange={(e) => setIdentityForm({ ...identityForm, adArtIntro: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Aplikasi'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 1B: PENGELOLA LANDING PAGE & AD/ART */}
      {subTab === 'landing' && (
        <LandingPageManagerPanel
          appSettings={db.appSettings}
          onSaveAppSettings={onSaveAppSettings}
        />
      )}

      {/* TAB 2: PIN KETUA ANGKATAN 1-6 */}
      {subTab === 'pins' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSubmitPin} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-6 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Atur PIN Ketua Angkatan 1–6</h2>
            <p className="text-slate-500 leading-relaxed">
              adm dapat menetapkan satu PIN bersama untuk seluruh Ketua Angkatan, atau menetapkan PIN tersendiri untuk masing-masing Ketua Angkatan Kelas 1 sampai dengan Kelas 6. Semua PIN dienkripsi (scrypt) di server.
            </p>

            <div>
              <label className="block font-medium text-slate-700">Pilih Target Ketua Angkatan</label>
              <select
                value={pinTarget}
                onChange={(e) =>
                  setPinTarget(e.target.value === 'all' ? 'all' : (Number(e.target.value) as AngkatanLevel))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
              >
                <option value="all">PIN Default Bersama (Semua Ketua Angkatan tanpa PIN khusus)</option>
                {ANGKATAN_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Khusus Ketua Angkatan {lvl} (Kelas {lvl})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700">
                {pinTarget === 'all' ? 'PIN Default Baru' : `PIN Khusus Baru Ketua Angkatan ${pinTarget}`}
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Minimal 4 karakter (angka/huruf)"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving || pinInput.trim().length < 4}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {saving
                  ? 'Menyimpan...'
                  : pinTarget === 'all'
                    ? 'Simpan PIN Default Ketua Angkatan'
                    : `Simpan PIN Ketua Angkatan ${pinTarget}`}
              </span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-6">
            <h2 className="text-sm font-bold text-slate-900">Status Konfigurasi PIN Per Angkatan</h2>
            <p className="text-xs text-slate-500">
              Demi keamanan, nilai PIN asli tidak pernah ditampilkan kembali. Klik kartu angkatan di bawah untuk segera mengganti PIN kelas tersebut.
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ANGKATAN_LEVELS.map((lvl) => {
                const hasCustom = ketuaPinStatus.customLevels.includes(lvl);
                const count = db.students.filter((s) => s.kelasLevel === lvl).length;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setPinTarget(lvl)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      pinTarget === lvl
                        ? 'border-emerald-700 bg-emerald-50/70'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">Ketua Angk. {lvl}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{count} santri Kelas {lvl}</p>
                    <p className={`mt-2 text-[11px] font-semibold ${hasCustom ? 'text-emerald-700' : 'text-slate-600'}`}>
                      {hasCustom
                        ? 'PIN Khusus Aktif'
                        : ketuaPinStatus.hasGlobalPin
                          ? 'Mengikuti PIN Default'
                          : 'Belum diatur'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DATA SANTRI PER KELAS + IMPOR EXCEL & TEMPLATE */}
      {subTab === 'students' && (
        <div className="space-y-5">
          {/* Class Selector + Excel Import Bar */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Kelola Data Santri Sesuai Kelas &amp; Impor Excel</h2>
                <p className="text-xs text-slate-500">
                  Pilih angkatan/kelas terlebih dahulu, lalu tambah manual, edit, hapus, atau impor massal dari file Excel (.xlsx) menggunakan template resmi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadStudentsExcelTemplate(selectedClass)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Template Excel (Kls {selectedClass})</span>
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Impor Excel (.xlsx / .csv)</span>
                  <input
                    type="file"
                    accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                    onChange={handleExcelFileSelected}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={openAddStudent}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Santri Kls {selectedClass}</span>
                </button>
              </div>
            </div>

            {/* Kelas 1-6 Tabs */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {ANGKATAN_LEVELS.map((lvl) => {
                const count = db.students.filter((s) => s.kelasLevel === lvl).length;
                const active = selectedClass === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setSelectedClass(lvl);
                      setStSelectedIds([]);
                      setStSearch('');
                    }}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-800 bg-emerald-800 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold">Kelas {lvl}</p>
                    <p className={`text-[11px] ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                      {count} santri
                    </p>
                  </button>
                );
              })}
            </div>

            {excelError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                {excelError}
              </div>
            )}

            {/* Excel Import Preview Drawer */}
            {excelPreview.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-emerald-950">
                      Pratinjau Impor Excel: {excelFileName} ({excelPreview.length} baris santri terdeteksi)
                    </p>
                    <label className="mt-1 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overwriteExisting}
                        onChange={(e) => setOverwriteExisting(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-800"
                      />
                      <span>Perbarui data jika NIS sudah terdaftar (jika tidak dicentang, NIS duplikat dilewati)</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setExcelPreview([]);
                        setExcelFileName('');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmExcelImport}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{saving ? 'Mengimpor...' : `Impor ${excelPreview.length} Santri Sekarang`}</span>
                    </button>
                  </div>
                </div>
                <div className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2">NIS</th>
                        <th className="px-3 py-2">Nama Santri</th>
                        <th className="px-3 py-2">Unit</th>
                        <th className="px-3 py-2">Angkatan</th>
                        <th className="px-3 py-2">Kelas</th>
                        <th className="px-3 py-2">Wali</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {excelPreview.slice(0, 20).map((r, i) => (
                        <tr key={`${r.nis}-${i}`}>
                          <td className="px-3 py-1.5 font-mono">{r.nis}</td>
                          <td className="px-3 py-1.5 font-medium text-slate-900">{r.name}</td>
                          <td className="px-3 py-1.5">{r.gender}</td>
                          <td className="px-3 py-1.5">Kelas {r.kelasLevel}</td>
                          <td className="px-3 py-1.5">{r.kelas}</td>
                          <td className="px-3 py-1.5">{r.waliName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Class Students Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <p className="text-xs font-bold text-slate-900">
                Daftar Santri Angkatan / Kelas {selectedClass} ({filteredClassStudents.length})
              </p>
              <SearchChecklistFilter
                placeholder={`Ketik nama/NIS santri Kelas ${selectedClass}...`}
                searchQuery={stSearch}
                onSearchChange={setStSearch}
                options={studentFilterOptions}
                selectedIds={stSelectedIds}
                onSelectedIdsChange={setStSelectedIds}
                filterButtonLabel="Filter Santri"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">NIS</th>
                    <th className="px-4 py-3 font-semibold">Nama Santri</th>
                    <th className="px-4 py-3 font-semibold">Kelas &amp; Jurusan</th>
                    <th className="px-4 py-3 font-semibold">Wali &amp; WA</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClassStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                        Belum ada data santri pada Kelas {selectedClass}. Tambah manual atau impor dari Excel.
                      </td>
                    </tr>
                  ) : (
                    filteredClassStudents.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-slate-700 whitespace-nowrap">{st.nis}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{st.name}</p>
                          <p className="text-[11px] text-slate-500">{st.gender} · {st.asrama}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {st.kelas} ({st.jurusan})
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-800">{st.waliName}</p>
                          <p className="text-[11px] font-mono text-slate-500">{st.waliPhone}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold text-emerald-700">{st.status}</td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openEditStudent(st)}
                              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            {confirmDeleteId === st.id ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteStudent(st.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                                >
                                  Batal
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(st.id)}
                                className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SKEMA IURAN PER ANGKATAN */}
      {subTab === 'schemas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Kelola Skema Iuran (Per Angkatan / Kelas 1–6)</h2>
              <p className="text-xs text-slate-500">
                Tentukan pos iuran yang berlaku untuk seluruh angkatan atau khusus angkatan tertentu (misal Wisuda khusus Kelas 6).
              </p>
            </div>
            <button
              type="button"
              onClick={openAddSchema}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Skema Iuran</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {db.feeSchemas.map((f) => {
              const lvls = f.angkatanLevels?.length ? f.angkatanLevels : ANGKATAN_LEVELS;
              const levelText = lvls.length === 6 ? 'Semua Angkatan (Kelas 1–6)' : `Khusus Kelas ${lvls.join(', ')}`;
              return (
                <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono text-slate-500">
                        {f.code} · {f.type} · {f.periodLabel}
                      </p>
                      <h3 className="mt-0.5 text-sm font-bold text-slate-900">{f.name}</h3>
                      <p className="mt-1 text-xs font-semibold text-emerald-800">{levelText}</p>
                    </div>
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900 shrink-0">
                      {f.amount === null ? 'Sukarela' : formatRupiah(f.amount)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600">{f.description}</p>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="text-slate-500">Jatuh tempo tgl {f.dueDay} · Target {formatRupiah(f.targetTotal)}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEditSchema(f)}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      {confirmDeleteId === f.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteFeeSchema(f.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] text-slate-500 cursor-pointer"
                          >
                            Batal
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(f.id)}
                          className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: KOMUNIKASI, BERITA ACARA & VOTING */}
      {subTab === 'communication' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Berita Acara / Pengumuman */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Berita Acara &amp; Pengumuman ({db.announcements.length})</h2>
                <p className="text-xs text-slate-500">Tambah, edit, atau hapus pengumuman untuk Wali Santri</p>
              </div>
              <button
                type="button"
                onClick={openAddAnn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah</span>
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {db.announcements.map((a) => (
                <div key={a.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-emerald-800 font-semibold">
                        {a.category} · {formatDateID(a.date)}
                      </p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5">{a.title}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={() => openEditAnn(a)}
                        className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      {confirmDeleteId === a.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteAnnouncement(a.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Ya, Hapus
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(a.id)}
                          className="font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{a.content}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Voting Partisipasi */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Voting Partisipasi ({db.polls.length})</h2>
                <p className="text-xs text-slate-500">Tambah, edit, atau hapus agenda voting Wali Santri</p>
              </div>
              <button
                type="button"
                onClick={openAddPoll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah</span>
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {db.polls.map((p) => {
                const total = p.options.reduce((s, o) => s + o.votes, 0);
                return (
                  <div key={p.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500">
                          <span className={p.status === 'Dibuka' ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
                            {p.status}
                          </span>{' '}
                          · Batas {formatDateID(p.deadline)} · {total} suara
                        </p>
                        <p className="text-xs font-bold text-slate-900 mt-0.5">{p.title}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <button
                          type="button"
                          onClick={() => openEditPoll(p)}
                          className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        {confirmDeleteId === p.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePoll(p.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600">{p.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT STUDENT */}
      {stModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Santri' : `Tambah Santri Kelas ${stForm.kelasLevel}`}
              </h3>
              <button type="button" onClick={() => setStModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitStudent} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">NIS Santri</label>
                  <input
                    required
                    disabled={Boolean(editingStudent)}
                    value={stForm.nis}
                    onChange={(e) => setStForm({ ...stForm, nis: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Unit</label>
                  <select
                    value={stForm.gender}
                    onChange={(e) => setStForm({ ...stForm, gender: e.target.value as 'Putra' | 'Putri' })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Putra">Santri Putra</option>
                    <option value="Putri">Santriwati Putri</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nama Lengkap Santri</label>
                <input
                  required
                  value={stForm.name}
                  onChange={(e) => setStForm({ ...stForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Angkatan / Kelas (1–6)</label>
                  <select
                    value={stForm.kelasLevel}
                    onChange={(e) => setStForm({ ...stForm, kelasLevel: Number(e.target.value) as AngkatanLevel })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {ANGKATAN_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        Kelas {l} (Angkatan {l})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Nama Rombel / Kelas</label>
                  <input
                    required
                    value={stForm.kelas}
                    onChange={(e) => setStForm({ ...stForm, kelas: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Jurusan</label>
                  <select
                    value={stForm.jurusan}
                    onChange={(e) => setStForm({ ...stForm, jurusan: e.target.value as Student['jurusan'] })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="KMI Reguler">KMI Reguler</option>
                    <option value="IPA">IPA</option>
                    <option value="IPS">IPS</option>
                    <option value="Keagamaan">Keagamaan</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Status</label>
                  <select
                    value={stForm.status}
                    onChange={(e) => setStForm({ ...stForm, status: e.target.value as Student['status'] })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Cuti">Cuti</option>
                    <option value="Alumni">Alumni</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Nama Wali</label>
                  <input
                    required
                    value={stForm.waliName}
                    onChange={(e) => setStForm({ ...stForm, waliName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">No. WA Wali</label>
                  <input
                    required
                    value={stForm.waliPhone}
                    onChange={(e) => setStForm({ ...stForm, waliPhone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Asrama</label>
                <input
                  value={stForm.asrama}
                  onChange={(e) => setStForm({ ...stForm, asrama: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setStModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer">
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT FEE SCHEMA PER ANGKATAN */}
      {schemaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingSchema ? 'Edit Skema Iuran' : 'Tambah Skema Iuran Per Angkatan'}
              </h3>
              <button type="button" onClick={() => setSchemaModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitSchema} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Kode Pos</label>
                  <input
                    required
                    value={scForm.code}
                    onChange={(e) => setScForm({ ...scForm, code: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Kategori</label>
                  <select
                    value={scForm.type}
                    onChange={(e) => setScForm({ ...scForm, type: e.target.value as FeeType })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Rutin Bulanan">Rutin Bulanan</option>
                    <option value="Sumbangan Sukarela">Sumbangan Sukarela</option>
                    <option value="Dana Insidental">Dana Insidental</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nama Jenis Iuran</label>
                <input
                  required
                  value={scForm.name}
                  onChange={(e) => setScForm({ ...scForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="font-medium text-slate-700">Berlaku untuk Angkatan / Kelas:</label>
                  <button
                    type="button"
                    onClick={() => setScForm((p) => ({ ...p, angkatanLevels: [...ANGKATAN_LEVELS] }))}
                    className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
                  >
                    Pilih Semua (1–6)
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-6 gap-1.5">
                  {ANGKATAN_LEVELS.map((lvl) => {
                    const checked = scForm.angkatanLevels.includes(lvl);
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => toggleSchemaLevel(lvl)}
                        className={`rounded-lg border py-1.5 text-center font-semibold cursor-pointer ${
                          checked
                            ? 'border-emerald-800 bg-emerald-800 text-white'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        Kls {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Nominal (Rp)</label>
                  <input
                    type="number"
                    disabled={scForm.type === 'Sumbangan Sukarela'}
                    value={scForm.type === 'Sumbangan Sukarela' ? '' : scForm.amount}
                    placeholder={scForm.type === 'Sumbangan Sukarela' ? 'Bebas' : '50000'}
                    onChange={(e) => setScForm({ ...scForm, amount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Jatuh Tempo (Tgl)</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={scForm.dueDay}
                    onChange={(e) => setScForm({ ...scForm, dueDay: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Target (Rp)</label>
                  <input
                    type="number"
                    value={scForm.targetTotal}
                    onChange={(e) => setScForm({ ...scForm, targetTotal: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Keterangan</label>
                <textarea
                  rows={2}
                  value={scForm.description}
                  onChange={(e) => setScForm({ ...scForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSchemaModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer">
                  {saving ? 'Menyimpan...' : 'Simpan Skema'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT ANNOUNCEMENT */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingAnn ? 'Edit Berita Acara / Pengumuman' : 'Terbitkan Berita Acara / Pengumuman'}
              </h3>
              <button type="button" onClick={() => setAnnModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAnn} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Kategori</label>
                <select
                  value={annForm.category}
                  onChange={(e) => setAnnForm({ ...annForm, category: e.target.value as Announcement['category'] })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="Notulensi Rapat">Notulensi Rapat</option>
                  <option value="Dokumentasi Kegiatan">Dokumentasi Kegiatan</option>
                  <option value="Kebijakan">Kebijakan</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul</label>
                <input
                  required
                  value={annForm.title}
                  onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Isi Lengkap</label>
                <textarea
                  required
                  rows={5}
                  value={annForm.content}
                  onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAnnModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer">
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT POLL */}
      {pollModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingPoll ? 'Edit Voting Partisipasi' : 'Buat Voting Partisipasi'}
              </h3>
              <button type="button" onClick={() => setPollModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitPoll} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Judul Voting</label>
                <input
                  required
                  value={pollForm.title}
                  onChange={(e) => setPollForm({ ...pollForm, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Deskripsi</label>
                <textarea
                  rows={2}
                  value={pollForm.description}
                  onChange={(e) => setPollForm({ ...pollForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Batas Waktu</label>
                  <input
                    type="date"
                    required
                    value={pollForm.deadline}
                    onChange={(e) => setPollForm({ ...pollForm, deadline: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Status</label>
                  <select
                    value={pollForm.status}
                    onChange={(e) => setPollForm({ ...pollForm, status: e.target.value as 'Dibuka' | 'Ditutup' })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Dibuka">Dibuka</option>
                    <option value="Ditutup">Ditutup</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="block font-medium text-slate-700">Pilihan Opsi (minimal 2)</label>
                <input
                  required
                  placeholder="Pilihan 1"
                  value={pollForm.option1}
                  onChange={(e) => setPollForm({ ...pollForm, option1: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  required
                  placeholder="Pilihan 2"
                  value={pollForm.option2}
                  onChange={(e) => setPollForm({ ...pollForm, option2: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Pilihan 3 (opsional)"
                  value={pollForm.option3}
                  onChange={(e) => setPollForm({ ...pollForm, option3: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPollModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer">
                  {saving ? 'Menyimpan...' : 'Simpan Voting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
