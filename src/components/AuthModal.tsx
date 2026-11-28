import { KeyRound, Search, ShieldCheck, UserCheck, Users, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type {
  AngkatanLevel,
  AppSettings,
  AuthBootstrapStatus,
  SessionUser,
  StudentPickerItem,
  UserRole,
} from '../types.ts';

interface AuthModalProps {
  open: boolean;
  initialRole?: UserRole;
  onClose: () => void;
  bootstrapStatus: AuthBootstrapStatus;
  students: StudentPickerItem[];
  appSettings: AppSettings;
  isOfflineMode: boolean;
  onAuthenticated: (token: string, user: SessionUser) => void;
  onBootstrapUpdated: () => void;
}

const ANGKATAN_LEVELS: AngkatanLevel[] = [1, 2, 3, 4, 5, 6];

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialRole = 'admin',
  onClose,
  bootstrapStatus,
  students,
  appSettings,
  isOfflineMode,
  onAuthenticated,
  onBootstrapUpdated,
}) => {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [passcode, setPasscode] = useState('');
  const [ketuaLevel, setKetuaLevel] = useState<AngkatanLevel>(6);
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupKetuaPin, setSetupKetuaPin] = useState('');
  const [waliSearch, setWaliSearch] = useState('');
  const [selectedNis, setSelectedNis] = useState(students[0]?.nis || 'TI-K6-001');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setRole(initialRole);
      setError('');
      setPasscode('');
    }
  }, [open, initialRole]);

  useEffect(() => {
    if (students.length > 0 && !students.some((s) => s.nis === selectedNis)) {
      setSelectedNis(students[0].nis);
    }
  }, [students, selectedNis]);

  const filteredWaliStudents = useMemo(() => {
    const q = waliSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((st) =>
      `${st.nis} ${st.name} ${st.kelas} kelas ${st.kelasLevel} ${st.waliName}`.toLowerCase().includes(q)
    );
  }, [students, waliSearch]);

  if (!open) return null;

  const selectedStudent = students.find((s) => s.nis === selectedNis) || filteredWaliStudents[0] || students[0];
  const needsFirstRunSetup = !isOfflineMode && !bootstrapStatus.adminConfigured && (role === 'admin' || role === 'ketua');

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPasscode: setupAdminPass.trim(),
          ketuaPasscode: setupKetuaPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mengaktifkan passcode adm.');
        return;
      }
      onBootstrapUpdated();
      onAuthenticated(data.token, data.user);
      onClose();
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi Anda.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const effectiveNis = selectedStudent?.nis || selectedNis.trim();

    if (isOfflineMode) {
      if (role === 'wali') {
        const st = students.find((s) => s.nis.toUpperCase() === effectiveNis.toUpperCase());
        if (!st) {
          setError('NIS Santri tidak ditemukan di database perangkat.');
          return;
        }
        onAuthenticated('offline-local-session', {
          role: 'wali',
          name: `${st.waliName} (Wali ${st.name})`,
          label: 'Wali Santri',
          studentId: st.id,
          nis: st.nis,
        });
        onClose();
        return;
      }
      if (passcode.trim().length < 4) {
        setError('Masukkan passcode yang valid untuk mode offline.');
        return;
      }
      const offlineUser: SessionUser =
        role === 'admin'
          ? { role: 'admin', name: 'adm (Offline)', label: 'adm (Pengelola Aplikasi)' }
          : {
              role: 'ketua',
              name: `Ketua Angkatan ${ketuaLevel} (Offline)`,
              label: `Ketua Angkatan ${ketuaLevel}`,
              ketuaLevel,
            };
      onAuthenticated('offline-local-session', offlineUser);
      onClose();
      return;
    }

    setLoading(true);
    try {
      const payload =
        role === 'wali'
          ? { role: 'wali', nis: effectiveNis }
          : role === 'ketua'
            ? { role: 'ketua', ketuaLevel, passcode: passcode.trim() }
            : { role: 'admin', passcode: passcode.trim() };

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal masuk. Periksa kembali kredensial Anda.');
        return;
      }
      onAuthenticated(data.token, data.user);
      setPasscode('');
      onClose();
    } catch {
      setError('Gagal menghubungi server autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={appSettings.logoUrl || '/logo-trubus-iman.png'}
              alt={`Logo ${appSettings.institutionName}`}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg border border-slate-200 object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">Masuk {appSettings.appName}</h2>
              <p className="mt-0.5 text-xs text-slate-500 truncate">
                Pilih peran: adm, Ketua Angkatan 1–6, atau Wali Santri
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {/* Role Segmented Control */}
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setRole('admin');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                role === 'admin' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>adm</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('ketua');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                role === 'ketua' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Ketua Angk.</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('wali');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                role === 'wali' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>Wali Santri</span>
            </button>
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 leading-relaxed">
            {role === 'admin' && (
              <span>
                <strong className="text-slate-900">Hak Akses adm:</strong> Membuka seluruh data &amp; dasbor global (atau filter angkatan), validasi transfer BSI{' '}
                <span className="font-mono font-semibold text-slate-900">{appSettings.bsiAccount}</span>, persetujuan pencairan, serta menu <strong>Pengaturan Aplikasi</strong>.
              </span>
            )}
            {role === 'ketua' && (
              <span>
                <strong className="text-slate-900">Hak Akses Ketua Angkatan 1–6:</strong> Hanya membuka dasbor &amp; daftar santri kelasnya sendiri, Penerimaan Dana BSI {appSettings.bsiAccount} &amp; Kartu Kontrol kelasnya, serta Pengajuan Pencairan Dana &amp; RAB.
              </span>
            )}
            {role === 'wali' && (
              <span>
                <strong className="text-slate-900">Hak Akses Wali Santri:</strong> Setelah memilih nama santri, hanya membuka data &amp; Kartu Kontrol pribadi santri tersebut, upload bukti transfer <strong className="text-emerald-800">BSI {appSettings.bsiAccount}</strong> (atau tunai ke Ketua Angkatan), kuitansi resmi, dan Voting.
              </span>
            )}
          </div>

          {needsFirstRunSetup ? (
            <form onSubmit={handleSetupAdmin} className="mt-5 space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>Aktivasi Pertama Kali:</strong> Tetapkan password <strong className="font-mono">adm</strong> pengelola aplikasi (bawaan: <code className="font-mono font-semibold">2011</code>) dan PIN default Ketua Angkatan 1–6. PIN per angkatan dapat diubah kapan saja pada menu <strong>Pengaturan Aplikasi</strong>.
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Password adm (Pengelola Aplikasi)</label>
                <input
                  type="password"
                  value={setupAdminPass}
                  onChange={(e) => setSetupAdminPass(e.target.value)}
                  required
                  minLength={4}
                  placeholder="Contoh: 2011"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">PIN Default Ketua Angkatan 1–6</label>
                <input
                  type="password"
                  value={setupKetuaPin}
                  onChange={(e) => setSetupKetuaPin(e.target.value)}
                  required
                  minLength={4}
                  placeholder="Minimal 4 karakter (mis. 2026)"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              {error && <p className="text-xs font-medium text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Mengaktifkan...' : 'Aktifkan & Masuk sebagai adm'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              {role === 'wali' ? (
                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Pilih Nama Santri Anda (Ketik Nama, NIS, Kelas, atau Nama Wali)
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={waliSearch}
                      onChange={(e) => setWaliSearch(e.target.value)}
                      placeholder="Ketik nama santri atau NIS..."
                      className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {filteredWaliStudents.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">
                        Tidak ada santri yang cocok dengan &quot;{waliSearch}&quot;.
                      </p>
                    ) : (
                      filteredWaliStudents.map((st) => {
                        const isSelected = selectedStudent?.nis === st.nis;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setSelectedNis(st.nis)}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                              isSelected ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900">
                                {st.name} <span className="font-mono text-[11px] text-slate-500">({st.nis})</span>
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                Kelas {st.kelasLevel} · {st.kelas} · Wali: {st.waliName}
                              </p>
                            </div>
                            {isSelected && <span className="ml-2 text-[11px] font-bold text-emerald-800 shrink-0">Dipilih</span>}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {role === 'ketua' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Pilih Ketua Angkatan (Sesuai Kelas Santri 1–6)
                      </label>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {ANGKATAN_LEVELS.map((lvl) => {
                          const active = ketuaLevel === lvl;
                          const classCount = students.filter((s) => s.kelasLevel === lvl).length;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setKetuaLevel(lvl)}
                              className={`rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <p className="text-xs font-bold">Angkatan {lvl}</p>
                              <p className="text-[11px] text-slate-500">Kelas {lvl} · {classCount} santri</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      {role === 'admin' ? 'Password adm (Pengelola Aplikasi)' : `PIN Ketua Angkatan ${ketuaLevel}`}
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="password"
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        required
                        placeholder={role === 'admin' ? 'Masukkan password adm' : `Masukkan PIN Ketua Angkatan ${ketuaLevel}`}
                        className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm font-mono text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {error && <p className="text-xs font-medium text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading || (role === 'wali' && !selectedStudent)}
                className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                {loading
                  ? 'Memverifikasi...'
                  : role === 'admin'
                    ? 'Masuk sebagai adm'
                    : role === 'ketua'
                      ? `Masuk sebagai Ketua Angkatan ${ketuaLevel}`
                      : `Buka Data ${selectedStudent?.name || 'Santri'}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
