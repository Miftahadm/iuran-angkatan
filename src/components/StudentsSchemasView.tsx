import { Pencil, Plus, Trash2, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { AngkatanLevel, AppDatabase, FeeSchema, FeeType, SessionUser, Student } from '../types.ts';
import { formatRupiah } from '../utils/formatters.ts';
import { ExportToolbar } from './ExportToolbar.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface StudentsSchemasViewProps {
  db: AppDatabase;
  sessionUser: SessionUser | null;
  onSaveStudent: (student: Partial<Student>, editingId?: string) => Promise<boolean>;
  onDeleteStudent: (studentId: string) => Promise<boolean>;
  onSaveFeeSchema: (schema: Partial<FeeSchema>, editingId?: string) => Promise<boolean>;
  onDeleteFeeSchema: (schemaId: string) => Promise<boolean>;
  onOpenSettingsImport?: () => void;
  onRequestAuth: () => void;
}

const ANGKATAN_LEVELS: AngkatanLevel[] = [1, 2, 3, 4, 5, 6];

export const StudentsSchemasView: React.FC<StudentsSchemasViewProps> = ({
  db,
  sessionUser,
  onSaveStudent,
  onDeleteStudent,
  onSaveFeeSchema,
  onDeleteFeeSchema,
  onOpenSettingsImport,
  onRequestAuth,
}) => {
  const isAdmin = sessionUser?.role === 'admin';
  const isKetua = sessionUser?.role === 'ketua';
  const ketuaLevel = sessionUser?.ketuaLevel;

  const [subTab, setSubTab] = useState<'students' | 'schemas'>('students');
  const [search, setSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [filterLevel, setFilterLevel] = useState<'Semua' | AngkatanLevel>('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | 'Aktif' | 'Cuti' | 'Alumni'>('Semua');
  const [filterGender, setFilterGender] = useState<'Semua' | 'Putra' | 'Putri'>('Semua');

  const [schemaSearch, setSchemaSearch] = useState('');
  const [selectedSchemaIds, setSelectedSchemaIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Student Modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stForm, setStForm] = useState({
    nis: '',
    name: '',
    gender: 'Putra' as 'Putra' | 'Putri',
    kelasLevel: 6 as AngkatanLevel,
    kelas: 'Kelas 6A (XII IPA)',
    jurusan: 'IPA' as 'IPA' | 'IPS' | 'Keagamaan' | 'KMI Reguler',
    angkatan: 'Angkatan 6',
    status: 'Aktif' as 'Aktif' | 'Cuti' | 'Alumni',
    waliName: '',
    waliPhone: '',
    asrama: '',
  });

  // Fee Schema Modal
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const [editingSchema, setEditingSchema] = useState<FeeSchema | null>(null);
  const [scForm, setScForm] = useState({
    code: '',
    name: '',
    type: 'Rutin Bulanan' as FeeType,
    amount: '50000',
    dueDay: '10',
    targetTotal: '7200000',
    periodLabel: 'TA 2026/2027',
    description: '',
    angkatanLevels: [...ANGKATAN_LEVELS] as AngkatanLevel[],
  });

  const [saving, setSaving] = useState(false);

  const studentFilterOptions = useMemo(
    () =>
      db.students.map((s) => ({
        id: s.id,
        label: `${s.name} (${s.nis})`,
        sublabel: `Kelas ${s.kelasLevel} · ${s.kelas} · ${s.gender} · Wali: ${s.waliName}`,
      })),
    [db.students]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.students.filter((s) => {
      if (selectedStudentIds.length > 0 && !selectedStudentIds.includes(s.id)) return false;
      if (isAdmin && filterLevel !== 'Semua' && s.kelasLevel !== filterLevel) return false;
      if (filterStatus !== 'Semua' && s.status !== filterStatus) return false;
      if (filterGender !== 'Semua' && s.gender !== filterGender) return false;
      if (!q) return true;
      return `${s.name} ${s.nis} ${s.kelas} kelas ${s.kelasLevel} angkatan ${s.kelasLevel} ${s.waliName} ${s.asrama} ${s.jurusan}`
        .toLowerCase()
        .includes(q);
    });
  }, [db.students, search, selectedStudentIds, isAdmin, filterLevel, filterStatus, filterGender]);

  const schemaFilterOptions = useMemo(
    () =>
      db.feeSchemas.map((f) => ({
        id: f.id,
        label: `${f.name} (${f.code})`,
        sublabel: `${f.type} · ${f.amount === null ? 'Sukarela' : formatRupiah(f.amount)} · ${f.periodLabel}`,
      })),
    [db.feeSchemas]
  );

  const filteredSchemas = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    return db.feeSchemas.filter((f) => {
      if (selectedSchemaIds.length > 0 && !selectedSchemaIds.includes(f.id)) return false;
      if (!q) return true;
      return `${f.code} ${f.name} ${f.type} ${f.description} ${f.periodLabel}`.toLowerCase().includes(q);
    });
  }, [db.feeSchemas, schemaSearch, selectedSchemaIds]);

  const openAddStudent = () => {
    setEditingStudent(null);
    setStForm({
      nis: `TI-K6-0${db.students.length + 1}`,
      name: '',
      gender: 'Putra',
      kelasLevel: 6,
      kelas: 'Kelas 6A (XII IPA)',
      jurusan: 'IPA',
      angkatan: 'Angkatan 6',
      status: 'Aktif',
      waliName: '',
      waliPhone: '628',
      asrama: '',
    });
    setStudentModalOpen(true);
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
      angkatan: st.angkatan,
      status: st.status,
      waliName: st.waliName,
      waliPhone: st.waliPhone,
      asrama: st.asrama,
    });
    setStudentModalOpen(true);
  };

  const submitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSaveStudent(
      { ...stForm, angkatan: stForm.angkatan || `Angkatan ${stForm.kelasLevel}` },
      editingStudent?.id
    );
    setSaving(false);
    if (ok) setStudentModalOpen(false);
  };

  const openAddSchema = () => {
    setEditingSchema(null);
    setScForm({
      code: '',
      name: '',
      type: 'Rutin Bulanan',
      amount: '50000',
      dueDay: '10',
      targetTotal: '7200000',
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

  const studentsExportOptions = useMemo(
    () => ({
      reportTitle: isKetua
        ? `Daftar Santri Angkatan ${ketuaLevel} (Kelas ${ketuaLevel})`
        : 'Database Santri-Santriwati & Kontak Wali',
      subtitle: `Total ${filteredStudents.length} santri ditampilkan${selectedStudentIds.length > 0 ? ` (${selectedStudentIds.length} diceklis)` : ''}`,
      fileNameBase: isKetua ? `Santri-Kelas-${ketuaLevel}` : 'Database-Santri-Angkatan',
      headers: ['NIS', 'Nama Santri', 'Unit', 'Angkatan', 'Kelas', 'Jurusan', 'Asrama', 'Status', 'Wali Murid', 'No. WhatsApp'],
      rows: filteredStudents.map((s) => [
        s.nis,
        s.name,
        s.gender,
        `Kelas ${s.kelasLevel}`,
        s.kelas,
        s.jurusan,
        s.asrama,
        s.status,
        s.waliName,
        s.waliPhone,
      ]),
      summaryLines: [
        { label: 'Total Santri Ditampilkan', value: `${filteredStudents.length} santri` },
        {
          label: 'Santri Putra / Santriwati Putri',
          value: `${filteredStudents.filter((s) => s.gender === 'Putra').length} Putra · ${filteredStudents.filter((s) => s.gender === 'Putri').length} Putri`,
        },
      ],
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    }),
    [isKetua, ketuaLevel, filteredStudents, selectedStudentIds.length, db.appSettings]
  );

  const schemasExportOptions = useMemo(
    () => ({
      reportTitle: 'Daftar Skema Iuran Fleksibel Per Angkatan',
      subtitle: `Menampilkan ${filteredSchemas.length} skema iuran aktif`,
      fileNameBase: 'Skema-Iuran-Angkatan',
      headers: ['Kode', 'Nama Pos Iuran', 'Angkatan', 'Kategori', 'Nominal', 'Jatuh Tempo', 'Target Total', 'Periode'],
      rows: filteredSchemas.map((f) => [
        f.code,
        f.name,
        !f.angkatanLevels?.length || f.angkatanLevels.length === 6
          ? 'Semua (1–6)'
          : `Kelas ${f.angkatanLevels.join(', ')}`,
        f.type,
        f.amount === null ? 'Sukarela (Tanpa Patokan)' : formatRupiah(f.amount),
        `Tgl ${f.dueDay}`,
        formatRupiah(f.targetTotal),
        f.periodLabel,
      ]),
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    }),
    [filteredSchemas, db.appSettings]
  );

  const effectiveTab = isKetua ? 'students' : subTab;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {isKetua
              ? `Anggota / Daftar Santri Kelas ${ketuaLevel}`
              : 'Data Santri (Kelas 1–6) & Skema Iuran Per Angkatan'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {isKetua
              ? `Menampilkan khusus daftar santri Angkatan ${ketuaLevel} (Kelas ${ketuaLevel}) yang berada di bawah koordinasi Anda`
              : 'Pengelompokan santri berdasarkan Angkatan/Kelas 1–6, kontak wali, impor Excel, dan aturan skema iuran per angkatan'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isKetua && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSubTab('students')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveTab === 'students' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Database Santri ({db.students.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('schemas')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveTab === 'schemas' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Skema Iuran ({db.feeSchemas.length})
              </button>
            </div>
          )}

          <ExportToolbar options={effectiveTab === 'students' ? studentsExportOptions : schemasExportOptions} compact />
        </div>
      </div>

      {effectiveTab === 'students' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchChecklistFilter
                placeholder={isKetua ? `Ketik nama/NIS santri Kelas ${ketuaLevel}...` : 'Ketik nama santri, NIS, kelas, wali...'}
                searchQuery={search}
                onSearchChange={setSearch}
                options={studentFilterOptions}
                selectedIds={selectedStudentIds}
                onSelectedIdsChange={setSelectedStudentIds}
                filterButtonLabel="Filter Santri"
              />

              {isAdmin && (
                <select
                  value={filterLevel}
                  onChange={(e) =>
                    setFilterLevel(e.target.value === 'Semua' ? 'Semua' : (Number(e.target.value) as AngkatanLevel))
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="Semua">Semua Angkatan (1–6)</option>
                  {ANGKATAN_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Angkatan / Kelas {lvl}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={filterGender}
                onChange={(e) => setFilterGender(e.target.value as typeof filterGender)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-emerald-700 focus:outline-none"
              >
                <option value="Semua">Putra &amp; Putri</option>
                <option value="Putra">Santri Putra</option>
                <option value="Putri">Santriwati Putri</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-emerald-700 focus:outline-none"
              >
                <option value="Semua">Semua Status</option>
                <option value="Aktif">Aktif</option>
                <option value="Cuti">Cuti</option>
                <option value="Alumni">Alumni</option>
              </select>
            </div>

            {isAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                {onOpenSettingsImport && (
                  <button
                    type="button"
                    onClick={onOpenSettingsImport}
                    className="rounded-lg border border-emerald-700 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap cursor-pointer"
                  >
                    Impor Excel &amp; Template
                  </button>
                )}
                <button
                  type="button"
                  onClick={openAddStudent}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Santri</span>
                </button>
              </div>
            ) : !isKetua ? (
              <button
                type="button"
                onClick={onRequestAuth}
                className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                Masuk adm untuk kelola data
              </button>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">NIS</th>
                  <th className="px-4 py-3 font-semibold">Nama Santri-Santriwati</th>
                  <th className="px-4 py-3 font-semibold">Angkatan / Kelas</th>
                  <th className="px-4 py-3 font-semibold">Asrama</th>
                  <th className="px-4 py-3 font-semibold">Wali Murid &amp; Kontak</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {isAdmin && <th className="px-5 py-3 font-semibold text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="px-5 py-10 text-center text-slate-500">
                      Tidak ada data santri yang cocok dengan filter pencarian/ceklis.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-medium text-slate-700 whitespace-nowrap">{st.nis}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{st.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {st.gender} · {st.angkatan}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        <span className="font-semibold text-emerald-800">Kelas {st.kelasLevel}</span> · {st.kelas} ({st.jurusan})
                      </td>
                      <td className="px-4 py-3 text-slate-600">{st.asrama}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{st.waliName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{st.waliPhone}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            st.status === 'Aktif'
                              ? 'text-emerald-700'
                              : st.status === 'Cuti'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {st.status}
                        </span>
                      </td>
                      {isAdmin && (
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
                                  className="text-[11px] text-slate-500 cursor-pointer"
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
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <SearchChecklistFilter
              placeholder="Ketik kode, nama skema, atau kategori..."
              searchQuery={schemaSearch}
              onSearchChange={setSchemaSearch}
              options={schemaFilterOptions}
              selectedIds={selectedSchemaIds}
              onSelectedIdsChange={setSelectedSchemaIds}
              filterButtonLabel="Filter Skema"
            />
            {isAdmin && (
              <button
                type="button"
                onClick={openAddSchema}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Skema Iuran</span>
              </button>
            )}
          </div>

          {filteredSchemas.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Tidak ada skema iuran yang cocok dengan pencarian/ceklis.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredSchemas.map((f) => {
                const collected = db.payments
                  .filter((p) => p.feeSchemaId === f.id && p.status === 'Lunas')
                  .reduce((s, p) => s + p.amount, 0);
                const pct = f.targetTotal > 0 ? Math.min(100, Math.round((collected / f.targetTotal) * 100)) : 0;
                const lvls = f.angkatanLevels?.length ? f.angkatanLevels : ANGKATAN_LEVELS;
                const levelText =
                  lvls.length === 6 ? 'Semua Angkatan (Kelas 1–6)' : `Khusus Kelas ${lvls.join(', ')}`;

                return (
                  <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          {f.code} · {f.type} · {f.periodLabel}
                        </p>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">{f.name}</h3>
                        <p className="mt-0.5 text-xs font-semibold text-emerald-800">{levelText}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold font-mono tabular-nums text-emerald-800">
                          {f.amount === null ? 'Sukarela' : formatRupiah(f.amount)}
                        </p>
                        <p className="text-[11px] text-slate-500">Jatuh tempo tgl {f.dueDay}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{f.description}</p>
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Terkumpul</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-800">
                          {formatRupiah(collected)} / {formatRupiah(f.targetTotal)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-emerald-700" style={{ width: `${pct}%` }} />
                      </div>
                      {isAdmin && (
                        <div className="flex justify-end gap-3 pt-1 text-xs">
                          <button
                            type="button"
                            onClick={() => openEditSchema(f)}
                            className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                          >
                            Edit Skema
                          </button>
                          {confirmDeleteId === f.id ? (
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
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(f.id)}
                              className="font-semibold text-red-600 hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Santri' : 'Tambah Santri Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitStudent} className="p-6 space-y-4 text-xs">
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
                    onChange={(e) => {
                      const lvl = Number(e.target.value) as AngkatanLevel;
                      setStForm({
                        ...stForm,
                        kelasLevel: lvl,
                        angkatan: `Angkatan ${lvl}`,
                        kelas: editingStudent ? stForm.kelas : `Kelas ${lvl}A`,
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {ANGKATAN_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        Angkatan {lvl} (Kelas {lvl})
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
                  <label className="block font-medium text-slate-700">Jurusan / Program</label>
                  <select
                    value={stForm.jurusan}
                    onChange={(e) =>
                      setStForm({ ...stForm, jurusan: e.target.value as Student['jurusan'] })
                    }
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
                  <label className="block font-medium text-slate-700">Nama Orang Tua / Wali</label>
                  <input
                    required
                    value={stForm.waliName}
                    onChange={(e) => setStForm({ ...stForm, waliName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">No. WhatsApp Wali (628...)</label>
                  <input
                    required
                    value={stForm.waliPhone}
                    onChange={(e) => setStForm({ ...stForm, waliPhone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Asrama / Kamar</label>
                <input
                  value={stForm.asrama}
                  onChange={(e) => setStForm({ ...stForm, asrama: e.target.value })}
                  placeholder="Mis. Asrama Al-Farabi Lt. 2"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data Santri'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Fee Schema Modal */}
      {schemaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingSchema ? 'Edit Skema Iuran' : 'Tambah Skema Iuran Per Angkatan'}
              </h3>
              <button
                type="button"
                onClick={() => setSchemaModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitSchema} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Kode Pos</label>
                  <input
                    required
                    placeholder="INS-RHL"
                    value={scForm.code}
                    onChange={(e) => setScForm({ ...scForm, code: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Kategori Skema</label>
                  <select
                    value={scForm.type}
                    onChange={(e) => setScForm({ ...scForm, type: e.target.value as FeeType })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Rutin Bulanan">Rutin Bulanan</option>
                    <option value="Sumbangan Sukarela">Sumbangan Sukarela (Tanpa Patokan)</option>
                    <option value="Dana Insidental">Dana Insidental (Wisuda/Tur/Buku)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nama Jenis Iuran</label>
                <input
                  required
                  placeholder="Mis. Dana Rihlah Edukatif Santri"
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
                  <label className="block font-medium text-slate-700">Nominal Patokan (Rp)</label>
                  <input
                    type="number"
                    disabled={scForm.type === 'Sumbangan Sukarela'}
                    value={scForm.type === 'Sumbangan Sukarela' ? '' : scForm.amount}
                    placeholder={scForm.type === 'Sumbangan Sukarela' ? 'Bebas / Sukarela' : '50000'}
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
                  <label className="block font-medium text-slate-700">Target Terkumpul (Rp)</label>
                  <input
                    type="number"
                    value={scForm.targetTotal}
                    onChange={(e) => setScForm({ ...scForm, targetTotal: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Keterangan / Tujuan Dana</label>
                <textarea
                  rows={3}
                  value={scForm.description}
                  onChange={(e) => setScForm({ ...scForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchemaModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Skema Iuran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
