import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  MessageCircle,
  QrCode,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PONDOK_BSI_ACCOUNT, PONDOK_BSI_NAME } from '../data/seedData.ts';
import type { AppDatabase, Payment, PaymentMethod, SessionUser } from '../types.ts';
import { buildWhatsAppUrl, formatDateTimeID, formatRupiah } from '../utils/formatters.ts';
import { ExportToolbar } from './ExportToolbar.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface PaymentsControlViewProps {
  db: AppDatabase;
  sessionUser: SessionUser | null;
  onSubmitPayment: (payload: {
    studentId: string;
    feeSchemaId: string;
    periodMonth: string;
    amount: number;
    method: PaymentMethod;
    vaOrRefCode: string;
    proofImageUrl?: string;
    notes?: string;
  }) => Promise<Payment | null>;
  onValidatePayment: (paymentId: string, decision: 'approve' | 'reject', reason?: string) => Promise<boolean>;
  onInspectReceipt: (payment: Payment) => void;
  onRequestAuth: () => void;
}

const MONTHS = ['Agustus 2026', 'September 2026', 'Oktober 2026', 'November 2026', 'Desember 2026'];

export const PaymentsControlView: React.FC<PaymentsControlViewProps> = ({
  db,
  sessionUser,
  onSubmitPayment,
  onValidatePayment,
  onInspectReceipt,
  onRequestAuth,
}) => {
  const isAdmin = sessionUser?.role === 'admin';
  const isKetua = sessionUser?.role === 'ketua';
  const isWali = sessionUser?.role === 'wali';
  const ketuaLevel = sessionUser?.ketuaLevel;

  const [subTab, setSubTab] = useState<'kartu' | 'bayar' | 'riwayat' | 'validasi' | 'reminder'>('kartu');
  const bsiAccount = db.appSettings?.bsiAccount || PONDOK_BSI_ACCOUNT;
  const bsiAccountName = db.appSettings?.bsiAccountName || PONDOK_BSI_NAME;

  // Guard subTab for Wali Santri (never show Validasi or Pengingat WA)
  useEffect(() => {
    if (isWali && (subTab === 'validasi' || subTab === 'reminder')) {
      setSubTab('kartu');
    }
  }, [isWali, subTab]);

  // Role-scoped students list (Ketua Angkatan 1-6 strictly scoped to their own class)
  const selectableStudents = useMemo(() => {
    if (isWali && sessionUser?.studentId) {
      return db.students.filter((s) => s.id === sessionUser.studentId);
    }
    if (isKetua && ketuaLevel) {
      return db.students.filter((s) => s.kelasLevel === ketuaLevel);
    }
    return db.students;
  }, [db.students, isWali, isKetua, ketuaLevel, sessionUser?.studentId]);

  const [selectedStudentId, setSelectedStudentId] = useState(selectableStudents[0]?.id || db.students[0]?.id || '');
  const [studentPickerQuery, setStudentPickerQuery] = useState('');

  // Keep selected student valid when role switches (e.g., Ketua Angkatan 1..6 or Wali)
  useEffect(() => {
    if (selectableStudents.length > 0 && !selectableStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(selectableStudents[0].id);
    }
  }, [selectableStudents, selectedStudentId]);

  // Payment Form State
  const [selectedFeeId, setSelectedFeeId] = useState(db.feeSchemas[0]?.id || '');
  const [periodMonth, setPeriodMonth] = useState('November 2026');
  const [customAmount, setCustomAmount] = useState('50000');
  const [method, setMethod] = useState<PaymentMethod>(
    isKetua ? 'Tunai ke Ketua Angkatan' : 'Transfer BSI 7177124359'
  );
  const [notes, setNotes] = useState('');
  const [proofImage, setProofImage] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [copiedBsi, setCopiedBsi] = useState(false);

  // Switch default method when role changes to Ketua
  useEffect(() => {
    if (isKetua) {
      setMethod('Tunai ke Ketua Angkatan');
    } else if (isWali) {
      setMethod('Transfer BSI 7177124359');
    }
  }, [isKetua, isWali]);

  // Live-Typing Search + Checklist Filter states across tabs
  const [historySearch, setHistorySearch] = useState('');
  const [historySelectedIds, setHistorySelectedIds] = useState<string[]>([]);
  const [validasiSearch, setValidasiSearch] = useState('');
  const [validasiSelectedIds, setValidasiSelectedIds] = useState<string[]>([]);
  const [reminderSearch, setReminderSearch] = useState('');
  const [reminderSelectedIds, setReminderSelectedIds] = useState<string[]>([]);

  // Reminder State
  const [reminderFeeId, setReminderFeeId] = useState(db.feeSchemas[0]?.id || '');
  const [reminderPeriod, setReminderPeriod] = useState('November 2026');
  const [reminderTemplate, setReminderTemplate] = useState(
    db.reminders[0]?.templateMessage ||
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu {WALI}, mengingatkan pembayaran {IURAN} ananda {SANTRI} ({KELAS}) sebesar {NOMINAL} periode {PERIODE}. Dapat ditransfer ke rekening pondok BSI ${PONDOK_BSI_ACCOUNT} atau tunai ke Ketua Angkatan kelas ananda.`
  );

  const activeStudent =
    selectableStudents.find((s) => s.id === selectedStudentId) || selectableStudents[0] || db.students[0];

  const applicableFeeSchemas = useMemo(() => {
    if (!activeStudent) return db.feeSchemas;
    const matched = db.feeSchemas.filter(
      (f) => !f.angkatanLevels || f.angkatanLevels.length === 0 || f.angkatanLevels.includes(activeStudent.kelasLevel)
    );
    return matched.length > 0 ? matched : db.feeSchemas;
  }, [db.feeSchemas, activeStudent]);

  const activeSchema = applicableFeeSchemas.find((f) => f.id === selectedFeeId) || applicableFeeSchemas[0] || db.feeSchemas[0];

  const searchedSelectableStudents = useMemo(() => {
    const q = studentPickerQuery.trim().toLowerCase();
    if (!q) return selectableStudents;
    return selectableStudents.filter((s) =>
      `${s.nis} ${s.name} ${s.kelas} kelas ${s.kelasLevel} ${s.waliName}`.toLowerCase().includes(q)
    );
  }, [selectableStudents, studentPickerQuery]);

  const generatedVaCode = useMemo(() => {
    const nisNum = (activeStudent?.nis || '001').replace(/[^0-9]/g, '');
    if (method === 'Transfer BSI 7177124359') return `BSI-${bsiAccount}-${nisNum}`;
    if (method === 'Tunai ke Ketua Angkatan') return `TUNAI-K${activeStudent?.kelasLevel || 6}-${nisNum}`;
    if (method === 'VA BSI') return `9001${nisNum}26`;
    if (method === 'VA BRI') return `88810${nisNum}26`;
    if (method === 'QRIS') return `QRIS-TI-${nisNum}`;
    if (method === 'GoPay / E-Wallet') return `EWALLET-TI-${nisNum}`;
    return `TRF-MAN-${nisNum}`;
  }, [activeStudent, method, bsiAccount]);

  const handleSelectFee = (feeId: string) => {
    setSelectedFeeId(feeId);
    const found = db.feeSchemas.find((f) => f.id === feeId);
    if (found) {
      setCustomAmount(found.amount !== null ? String(found.amount) : '100000');
    }
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return;
    if (file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProofImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyBsi = () => {
    navigator.clipboard?.writeText(bsiAccount);
    setCopiedBsi(true);
    setTimeout(() => setCopiedBsi(false), 2000);
  };

  const requiresProofForWali =
    isWali && (method === 'Transfer BSI 7177124359' || method === 'Transfer Manual');

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionUser) {
      onRequestAuth();
      return;
    }
    if (!activeStudent || !activeSchema) return;

    const amount = activeSchema.amount !== null ? activeSchema.amount : Number(customAmount) || 0;
    setSubmitting(true);
    const created = await onSubmitPayment({
      studentId: activeStudent.id,
      feeSchemaId: activeSchema.id,
      periodMonth,
      amount,
      method,
      vaOrRefCode: generatedVaCode,
      proofImageUrl: proofImage || undefined,
      notes: notes.trim() || undefined,
    });
    setSubmitting(false);

    if (created) {
      setNotes('');
      setProofImage('');
      onInspectReceipt(created);
    }
  };

  // Role-scoped payments for History tab
  const scopedPayments = useMemo(() => {
    if (isWali && sessionUser?.studentId) {
      return db.payments.filter((p) => p.studentId === sessionUser.studentId);
    }
    if (isKetua && ketuaLevel) {
      return db.payments.filter((p) => p.studentKelasLevel === ketuaLevel);
    }
    return db.payments;
  }, [db.payments, isWali, isKetua, ketuaLevel, sessionUser?.studentId]);

  const historyFilterOptions = useMemo(
    () =>
      scopedPayments.map((p) => ({
        id: p.id,
        label: `${p.studentName} (${p.studentNis})`,
        sublabel: `Kelas ${p.studentKelasLevel} · ${p.feeName} · ${p.method} · ${formatRupiah(p.amount)} · ${p.status}`,
      })),
    [scopedPayments]
  );

  const filteredHistoryPayments = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return scopedPayments.filter((p) => {
      if (historySelectedIds.length > 0 && !historySelectedIds.includes(p.id)) return false;
      if (!q) return true;
      return `${p.receiptNumber} ${p.studentName} ${p.studentNis} ${p.studentKelas} kelas ${p.studentKelasLevel} ${p.feeName} ${p.periodMonth} ${p.method} ${p.status}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedPayments, historySearch, historySelectedIds]);

  // Pending payments queue
  const pendingManualPayments = useMemo(() => {
    const allPending = db.payments.filter((p) => p.status === 'Menunggu Validasi');
    if (isKetua && ketuaLevel) {
      return allPending.filter((p) => p.studentKelasLevel === ketuaLevel);
    }
    return allPending;
  }, [db.payments, isKetua, ketuaLevel]);

  const validasiFilterOptions = useMemo(
    () =>
      pendingManualPayments.map((p) => ({
        id: p.id,
        label: `${p.studentName} (${p.studentNis})`,
        sublabel: `Kelas ${p.studentKelasLevel} · ${p.method} · ${formatRupiah(p.amount)}`,
      })),
    [pendingManualPayments]
  );

  const filteredPendingPayments = useMemo(() => {
    const q = validasiSearch.trim().toLowerCase();
    return pendingManualPayments.filter((p) => {
      if (validasiSelectedIds.length > 0 && !validasiSelectedIds.includes(p.id)) return false;
      if (!q) return true;
      return `${p.studentName} ${p.studentNis} ${p.studentKelas} ${p.feeName} ${p.method} ${p.vaOrRefCode}`
        .toLowerCase()
        .includes(q);
    });
  }, [pendingManualPayments, validasiSearch, validasiSelectedIds]);

  // Unpaid students for Auto-Reminder
  const unpaidForReminder = useMemo(() => {
    const schema = db.feeSchemas.find((f) => f.id === reminderFeeId);
    if (!schema) return [];
    return selectableStudents
      .filter((st) => st.status === 'Aktif')
      .filter((st) => {
        const hasPaid = db.payments.some(
          (p) =>
            p.studentId === st.id &&
            p.feeSchemaId === schema.id &&
            p.status === 'Lunas' &&
            (schema.type !== 'Rutin Bulanan' || p.periodMonth === reminderPeriod)
        );
        return !hasPaid;
      });
  }, [selectableStudents, db.payments, db.feeSchemas, reminderFeeId, reminderPeriod]);

  const reminderFilterOptions = useMemo(
    () =>
      unpaidForReminder.map((st) => ({
        id: st.id,
        label: `${st.name} (${st.nis})`,
        sublabel: `Kelas ${st.kelasLevel} · ${st.kelas} · Wali: ${st.waliName}`,
      })),
    [unpaidForReminder]
  );

  const filteredUnpaidReminder = useMemo(() => {
    const q = reminderSearch.trim().toLowerCase();
    return unpaidForReminder.filter((st) => {
      if (reminderSelectedIds.length > 0 && !reminderSelectedIds.includes(st.id)) return false;
      if (!q) return true;
      return `${st.name} ${st.nis} ${st.kelas} kelas ${st.kelasLevel} ${st.waliName} ${st.waliPhone}`
        .toLowerCase()
        .includes(q);
    });
  }, [unpaidForReminder, reminderSearch, reminderSelectedIds]);

  const paymentsExportOptions = useMemo(() => {
    const rowsSource = subTab === 'validasi' ? filteredPendingPayments : filteredHistoryPayments;
    return {
      reportTitle:
        subTab === 'validasi'
          ? 'Laporan Antrean Validasi Pembayaran'
          : 'Laporan Penerimaan & Kartu Kontrol Pembayaran',
      subtitle: isKetua && ketuaLevel
        ? `Cakupan Ketua Angkatan ${ketuaLevel} (Kelas ${ketuaLevel}) · ${rowsSource.length} transaksi`
        : `${rowsSource.length} transaksi ditampilkan${historySelectedIds.length > 0 ? ` (${historySelectedIds.length} diceklis)` : ''}`,
      fileNameBase: 'Penerimaan-Kartu-Kontrol',
      headers: ['No. Kuitansi', 'Tanggal', 'NIS', 'Santri', 'Kelas', 'Pos Iuran', 'Periode', 'Metode', 'Status', 'Nominal'],
      rows: rowsSource.map((p) => [
        p.receiptNumber,
        formatDateTimeID(p.paidAt),
        p.studentNis,
        p.studentName,
        `${p.studentKelas} (Angk. ${p.studentKelasLevel})`,
        p.feeName,
        p.periodMonth,
        p.method,
        p.status,
        formatRupiah(p.amount),
      ]),
      summaryLines: [
        {
          label: 'Total Penerimaan Lunas (Terfilter)',
          value: formatRupiah(rowsSource.filter((p) => p.status === 'Lunas').reduce((s, p) => s + p.amount, 0)),
        },
        { label: 'Menunggu Validasi adm / Ketua Angkatan', value: `${pendingManualPayments.length} transaksi` },
      ],
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    };
  }, [subTab, filteredPendingPayments, filteredHistoryPayments, isKetua, ketuaLevel, historySelectedIds.length, pendingManualPayments.length, db.appSettings]);

  const availableMethods: PaymentMethod[] = isKetua
    ? ['Tunai ke Ketua Angkatan', 'Transfer BSI 7177124359']
    : ['Transfer BSI 7177124359', 'Tunai ke Ketua Angkatan', 'QRIS', 'VA BSI', 'VA BRI', 'GoPay / E-Wallet'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {isWali
              ? `Kartu Kontrol & Pembayaran — ${activeStudent?.name || 'Santri'}`
              : `Penerimaan Dana, BSI ${bsiAccount} & Kartu Kontrol`}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Transfer ke Rekening Pondok <strong className="font-mono text-emerald-800">BSI {bsiAccount}</strong>, bayar tunai langsung ke Ketua Angkatan, atau QRIS/VA otomatis
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('kartu')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'kartu' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kartu Kontrol
            </button>
            <button
              type="button"
              onClick={() => setSubTab('bayar')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'bayar' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isKetua ? `Input Dana Kelas ${ketuaLevel}` : 'Bayar / Upload Bukti'}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('riwayat')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'riwayat' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Riwayat ({scopedPayments.length})
            </button>
            {!isWali && (
              <>
                <button
                  type="button"
                  onClick={() => setSubTab('validasi')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    subTab === 'validasi' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Validasi ({pendingManualPayments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('reminder')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    subTab === 'reminder' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pengingat WA
                </button>
              </>
            )}
          </div>
          <ExportToolbar options={paymentsExportOptions} compact />
        </div>
      </div>

      {/* Role Scoping Banner for Ketua Angkatan 1-6 */}
      {isKetua && ketuaLevel && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3 text-xs text-emerald-950">
          <strong>Akses Ketua Angkatan {ketuaLevel} Aktif:</strong> Anda dapat memasukkan data dana masuk khusus untuk daftar santri <strong>Kelas {ketuaLevel} ({selectableStudents.length} santri)</strong> serta memvalidasi setoran tunai kelas Anda. Untuk pengajuan pencairan dana, buka menu <strong>RAB &amp; Pengeluaran</strong>.
        </div>
      )}

      {/* TAB 1: KARTU KONTROL DIGITAL */}
      {subTab === 'kartu' && activeStudent && (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs text-slate-500">Kartu Kontrol Digital Individu</p>
              <h2 className="mt-0.5 text-base font-bold text-slate-900">
                {activeStudent.name} · <span className="font-mono text-sm text-slate-600">{activeStudent.nis}</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                <strong className="text-emerald-800">Angkatan {activeStudent.kelasLevel}</strong> · {activeStudent.kelas} · {activeStudent.asrama} · Wali: {activeStudent.waliName}
              </p>
            </div>

            {!isWali && (
              <div className="w-full max-w-sm space-y-1.5">
                <label className="block text-[11px] font-medium text-slate-600">
                  Cari Santri (Ketik nama / NIS / kelas untuk memilih):
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={studentPickerQuery}
                    onChange={(e) => setStudentPickerQuery(e.target.value)}
                    placeholder={`Ketik nama santri${isKetua ? ` Kelas ${ketuaLevel}` : ''}...`}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {searchedSelectableStudents.length === 0 ? (
                    <p className="px-3 py-2.5 text-xs text-slate-500">Tidak ada santri cocok.</p>
                  ) : (
                    searchedSelectableStudents.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedStudentId(st.id)}
                        className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs cursor-pointer ${
                          activeStudent.id === st.id
                            ? 'bg-emerald-50 font-semibold text-emerald-900'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">
                          {st.name} <span className="font-mono text-[11px] text-slate-500">({st.nis})</span>
                        </span>
                        <span className="ml-2 text-[11px] text-slate-500 shrink-0">Kls {st.kelasLevel}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Monthly Matrix for Routine Monthly Fee */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">Status Iuran Rutin Bulanan</h3>
              <p className="text-xs text-slate-500">Menampilkan bulan yang sudah lunas dan yang belum dibayarkan</p>
            </div>
            <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-5 sm:divide-y-0 sm:divide-x">
              {MONTHS.map((m) => {
                const routineSchema = db.feeSchemas.find((f) => f.type === 'Rutin Bulanan');
                const found = db.payments.find(
                  (p) =>
                    p.studentId === activeStudent.id &&
                    p.feeSchemaId === routineSchema?.id &&
                    p.periodMonth === m
                );
                return (
                  <div key={m} className="p-4 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{m}</p>
                      <p className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                        {routineSchema?.amount ? formatRupiah(routineSchema.amount) : '-'}
                      </p>
                    </div>
                    {found ? (
                      <div className="space-y-1">
                        <p
                          className={`text-xs font-bold ${
                            found.status === 'Lunas'
                              ? 'text-emerald-700'
                              : found.status === 'Menunggu Validasi'
                                ? 'text-amber-700'
                                : 'text-red-600'
                          }`}
                        >
                          {found.status}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">{found.method}</p>
                        <button
                          type="button"
                          onClick={() => onInspectReceipt(found)}
                          className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                        >
                          Lihat Kuitansi
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-red-600">Belum Lunas</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (routineSchema) handleSelectFee(routineSchema.id);
                            setPeriodMonth(m);
                            setSubTab('bayar');
                          }}
                          className="rounded-md bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                        >
                          {isKetua ? 'Catat Dana Masuk' : 'Bayar Sekarang'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Non-Routine (Insidental & Sukarela) Control Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">Pos Dana Insidental &amp; Sumbangan Sukarela</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Pos Iuran</th>
                    <th className="px-4 py-3 font-semibold">Kategori</th>
                    <th className="px-4 py-3 font-semibold text-right">Patokan</th>
                    <th className="px-4 py-3 font-semibold text-right">Terbayar</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {applicableFeeSchemas
                    .filter((f) => f.type !== 'Rutin Bulanan')
                    .map((schema) => {
                      const stPays = db.payments.filter(
                        (p) => p.studentId === activeStudent.id && p.feeSchemaId === schema.id
                      );
                      const paidSum = stPays
                        .filter((p) => p.status === 'Lunas')
                        .reduce((s, p) => s + p.amount, 0);
                      const pendingPay = stPays.find((p) => p.status === 'Menunggu Validasi');
                      const isLunas =
                        schema.amount !== null ? paidSum >= schema.amount : paidSum > 0;

                      return (
                        <tr key={schema.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-semibold text-slate-900">{schema.name}</td>
                          <td className="px-4 py-3 text-slate-600">{schema.type}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                            {schema.amount === null ? 'Sukarela' : formatRupiah(schema.amount)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatRupiah(paidSum)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isLunas ? (
                              <span className="font-semibold text-emerald-700">Lunas</span>
                            ) : pendingPay ? (
                              <span className="font-semibold text-amber-700">Menunggu Validasi</span>
                            ) : (
                              <span className="font-semibold text-slate-500">
                                {schema.type === 'Sumbangan Sukarela' ? 'Opsional' : 'Belum Bayar'}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            {stPays[0] ? (
                              <button
                                type="button"
                                onClick={() => onInspectReceipt(stPays[0])}
                                className="font-semibold text-emerald-800 hover:underline mr-3 cursor-pointer"
                              >
                                Kuitansi
                              </button>
                            ) : null}
                            {(!isLunas || schema.type === 'Sumbangan Sukarela') && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectFee(schema.id);
                                  setSubTab('bayar');
                                }}
                                className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                              >
                                {isKetua ? 'Input Masuk' : 'Bayar'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BAYAR / INPUT DANA MASUK */}
      {subTab === 'bayar' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePaySubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isKetua
                  ? `Input Dana Masuk Santri Kelas ${ketuaLevel}`
                  : 'Formulir Pembayaran & Upload Bukti Iuran'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isKetua
                  ? `Pilih santri Kelas ${ketuaLevel} yang menyetorkan iuran tunai atau transfer BSI ${PONDOK_BSI_ACCOUNT}. Pencatatan oleh Ketua Angkatan langsung berstatus Lunas & menerbitkan kuitansi.`
                  : `Upload bukti transfer ke rekening pondok BSI ${PONDOK_BSI_ACCOUNT}, laporkan pembayaran tunai langsung ke Ketua Angkatan, atau bayar instan via QRIS/VA.`}
              </p>
            </div>

            {/* Live-Typing Student Picker inside Payment Form */}
            <div className="space-y-2 text-xs">
              <label className="block font-medium text-slate-700">
                Nama Santri {isKetua ? `(Khusus Kelas ${ketuaLevel})` : ''}
              </label>
              {isWali ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 font-semibold text-slate-900">
                  {activeStudent?.nis} — {activeStudent?.name} ({activeStudent?.kelas})
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={studentPickerQuery}
                      onChange={(e) => setStudentPickerQuery(e.target.value)}
                      placeholder="Ketik nama santri atau NIS..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {searchedSelectableStudents.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedStudentId(s.id)}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs cursor-pointer ${
                          activeStudent?.id === s.id
                            ? 'bg-emerald-50 font-semibold text-emerald-900'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>
                          {s.name} <span className="font-mono text-[11px] text-slate-500">({s.nis})</span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Kelas {s.kelasLevel} · {s.kelas}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Jenis Iuran</label>
                <select
                  value={selectedFeeId}
                  onChange={(e) => handleSelectFee(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {applicableFeeSchemas.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.amount === null ? 'Sukarela' : formatRupiah(f.amount)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Periode Pembayaran</label>
                <select
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="Tahun Ajaran 2026/2027">Tahun Ajaran 2026/2027</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-medium text-slate-700">
                Nominal Pembayaran (Rp) {activeSchema?.amount === null ? '— Bebas / Sukarela' : ''}
              </label>
              <input
                type="number"
                min={1000}
                required
                readOnly={activeSchema?.amount !== null}
                value={activeSchema?.amount !== null ? activeSchema.amount : customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-semibold text-slate-900 read-only:bg-slate-50"
              />
            </div>

            {/* Method Selection */}
            <div className="text-xs">
              <label className="block font-medium text-slate-700 mb-2">Kanal Pembayaran</label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {availableMethods.map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`rounded-lg border px-3 py-2.5 text-left font-medium transition-colors cursor-pointer ${
                      method === m
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <p className="font-semibold">{m}</p>
                    <p className="text-[11px] text-slate-500">
                      {m === 'Transfer BSI 7177124359'
                        ? isAdmin || isKetua
                          ? 'Rekening Pondok · Lunas Langsung'
                          : 'Upload bukti transfer · Validasi adm'
                        : m === 'Tunai ke Ketua Angkatan'
                          ? isKetua || isAdmin
                            ? 'Setoran tunai santri · Lunas Langsung'
                            : `Bayar langsung ke Ketua Angkatan ${activeStudent?.kelasLevel || ''}`
                          : 'Verifikasi Otomatis Instan'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {(method === 'Transfer BSI 7177124359' || method === 'Transfer Manual') && (
              <div className="space-y-2 text-xs">
                <label className="block font-medium text-slate-700">
                  Unggah Foto Bukti Transfer BSI {PONDOK_BSI_ACCOUNT} (PNG/JPG, maks 2MB){' '}
                  {requiresProofForWali ? '(Wajib untuk Wali)' : '(Opsional untuk adm/Ketua)'}
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-slate-600 hover:border-emerald-700 hover:text-emerald-800">
                  <Upload className="h-4 w-4" />
                  <span>
                    {proofImage
                      ? 'Foto bukti transfer terlampir (klik untuk ganti)'
                      : 'Pilih foto struk/mutasi transfer BSI 7177124359'}
                  </span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleProofFileChange} className="hidden" />
                </label>
                {proofImage && (
                  <img
                    src={proofImage}
                    alt="Pratinjau bukti transfer"
                    className="h-32 w-auto rounded-lg border border-slate-200 object-contain"
                  />
                )}
              </div>
            )}

            <div className="text-xs">
              <label className="block font-medium text-slate-700">Catatan Tambahan (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  method === 'Tunai ke Ketua Angkatan'
                    ? `Mis. Diserahkan tunai oleh santri kepada Ketua Angkatan ${activeStudent?.kelasLevel || ''}`
                    : 'Mis. Transfer a.n. Ibu Hj. Siti via BSI Mobile'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || (requiresProofForWali && !proofImage)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              <CreditCard className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Memproses...'
                  : isKetua || isAdmin
                    ? `Catat Dana Masuk LUNAS (${method})`
                    : method === 'Transfer BSI 7177124359'
                      ? 'Kirim Bukti Transfer BSI 7177124359'
                      : method === 'Tunai ke Ketua Angkatan'
                        ? `Konfirmasi Bayar Tunai ke Ketua Angkatan ${activeStudent?.kelasLevel || ''}`
                        : `Bayar & Verifikasi Instan (${method})`}
              </span>
            </button>
          </form>

          {/* Payment Instructions Preview Panel */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-semibold text-emerald-800">INSTRUKSI PEMBAYARAN RESMI</p>
                <h3 className="text-sm font-bold text-slate-900">{method}</h3>
              </div>
              <QrCode className="h-5 w-5 text-emerald-700" />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Santri</span>
                <span className="font-semibold text-slate-900">
                  {activeStudent?.name} (Kls {activeStudent?.kelasLevel})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pos Iuran</span>
                <span className="font-semibold text-slate-900">{activeSchema?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Kode Referensi</span>
                <span className="font-mono font-bold text-emerald-800">{generatedVaCode}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100">
                <span className="font-medium text-slate-700">Total Nominal</span>
                <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatRupiah(activeSchema?.amount !== null ? activeSchema.amount : Number(customAmount) || 0)}
                </span>
              </div>
            </div>

            {method === 'Transfer BSI 7177124359' ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-slate-800 space-y-2">
                <p className="font-bold text-emerald-900">Rekening Resmi {db.appSettings?.institutionName || 'Pondok Pesantren Trubus Iman'}</p>
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5">
                  <div>
                    <p className="text-[11px] text-slate-500">Bank Syariah Indonesia (BSI)</p>
                    <p className="text-lg font-mono font-extrabold tracking-wider text-slate-900">
                      {bsiAccount}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyBsi}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    {copiedBsi ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedBsi ? 'Disalin' : 'Salin No. Rek'}</span>
                  </button>
                </div>
                <p>
                  Atas Nama: <strong>{bsiAccountName}</strong>
                </p>
                <p className="text-slate-600 leading-relaxed">
                  Setelah transfer ke BSI <strong className="font-mono">{bsiAccount}</strong>, unggah foto bukti transfer pada formulir di samping agar segera divalidasi oleh <strong>adm</strong> dan terbit kuitansi resmi.
                </p>
              </div>
            ) : method === 'Tunai ke Ketua Angkatan' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
                <p className="font-bold text-slate-900">
                  Pembayaran Tunai Langsung ke Ketua Angkatan {activeStudent?.kelasLevel || ''}
                </p>
                <p className="leading-relaxed">
                  Siswa/santri dapat menyerahkan uang iuran secara tunai langsung kepada <strong>Ketua Angkatan {activeStudent?.kelasLevel || ''}</strong> (sesuai kelas santri).
                </p>
                <p className="text-slate-500 leading-relaxed">
                  {isKetua || isAdmin
                    ? 'Sebagai pengurus yang menerima dana tunai, pencatatan ini langsung berstatus LUNAS dan kuitansi digital langsung dapat diunduh atau dikirim via WhatsApp.'
                    : `Konfirmasi ini akan masuk ke antrean Ketua Angkatan ${activeStudent?.kelasLevel || ''} & adm untuk divalidasi saat uang tunai diterima.`}
                </p>
              </div>
            ) : method === 'QRIS' ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-5 text-center">
                <svg viewBox="0 0 120 120" className="h-36 w-36 bg-white p-2 rounded border border-slate-200" aria-label="QRIS Trubus Iman">
                  <rect x="6" y="6" width="28" height="28" fill="none" stroke="#0F172A" strokeWidth="6" />
                  <rect x="14" y="14" width="12" height="12" fill="#065F46" />
                  <rect x="86" y="6" width="28" height="28" fill="none" stroke="#0F172A" strokeWidth="6" />
                  <rect x="94" y="14" width="12" height="12" fill="#065F46" />
                  <rect x="6" y="86" width="28" height="28" fill="none" stroke="#0F172A" strokeWidth="6" />
                  <rect x="14" y="94" width="12" height="12" fill="#065F46" />
                  <rect x="44" y="10" width="8" height="8" fill="#0F172A" />
                  <rect x="60" y="10" width="14" height="8" fill="#0F172A" />
                  <rect x="44" y="26" width="22" height="8" fill="#0F172A" />
                  <rect x="10" y="46" width="16" height="8" fill="#0F172A" />
                  <rect x="34" y="46" width="26" height="10" fill="#065F46" />
                  <rect x="68" y="46" width="14" height="10" fill="#0F172A" />
                  <rect x="90" y="46" width="22" height="8" fill="#0F172A" />
                  <rect x="10" y="64" width="28" height="8" fill="#0F172A" />
                  <rect x="48" y="64" width="20" height="14" fill="#0F172A" />
                  <rect x="76" y="64" width="34" height="8" fill="#065F46" />
                  <rect x="46" y="88" width="14" height="22" fill="#0F172A" />
                  <rect x="68" y="88" width="12" height="10" fill="#0F172A" />
                  <rect x="88" y="88" width="22" height="22" fill="#0F172A" />
                  <rect x="68" y="104" width="14" height="6" fill="#065F46" />
                </svg>
                <p className="mt-2.5 text-xs font-semibold text-slate-900">NMID: ID1026002011TRUBUSIMAN</p>
                <p className="text-[11px] text-slate-500">
                  Pindai QRIS dengan BSI Mobile / m-Banking / e-Wallet lalu klik bayar untuk menerbitkan kuitansi otomatis.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
                <p className="font-semibold text-slate-900">Nomor Pembayaran {method}</p>
                <p className="text-lg font-mono font-bold tracking-wider text-emerald-800">{generatedVaCode}</p>
                <p className="text-slate-500">
                  Pembayaran via kanal otomatis langsung mengubah status menjadi LUNAS dan menerbitkan Kuitansi Digital Berstempel.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RIWAYAT PEMBAYARAN (LIVE SEARCH + PARTIAL/ALL CHECKLIST FILTER) */}
      {subTab === 'riwayat' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Riwayat Dana Masuk {isKetua ? `(Khusus Kelas ${ketuaLevel})` : isWali ? '(Pribadi Santri)' : '(Seluruh Angkatan 1–6)'}
              </h2>
              <p className="text-xs text-slate-500">
                Ketik nama, NIS, nomor kuitansi, kelas, atau metode lalu ceklis sebagian atau semua transaksi untuk memfilter tampilan &amp; ekspor
              </p>
            </div>
            <SearchChecklistFilter
              placeholder="Ketik santri, NIS, kelas, BSI, tunai..."
              searchQuery={historySearch}
              onSearchChange={setHistorySearch}
              options={historyFilterOptions}
              selectedIds={historySelectedIds}
              onSelectedIdsChange={setHistorySelectedIds}
              filterButtonLabel="Filter Riwayat"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">No. Kuitansi &amp; Waktu</th>
                  <th className="px-4 py-3 font-semibold">Santri &amp; Kelas</th>
                  <th className="px-4 py-3 font-semibold">Pos Iuran</th>
                  <th className="px-4 py-3 font-semibold">Metode</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Nominal</th>
                  <th className="px-5 py-3 font-semibold text-right">Kuitansi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistoryPayments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      Tidak ada data pembayaran yang cocok dengan filter pencarian/ceklis.
                    </td>
                  </tr>
                ) : (
                  filteredHistoryPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-mono font-medium text-slate-800">{p.receiptNumber}</p>
                        <p className="text-[11px] font-mono text-slate-500">{formatDateTimeID(p.paidAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.studentName}</p>
                        <p className="text-[11px] text-slate-500">
                          {p.studentNis} · Kelas {p.studentKelasLevel} ({p.studentKelas})
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">{p.feeName}</p>
                        <p className="text-[11px] text-slate-500">{p.periodMonth}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{p.method}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            p.status === 'Lunas'
                              ? 'text-emerald-700'
                              : p.status === 'Menunggu Validasi'
                                ? 'text-amber-700'
                                : 'text-red-600'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(p.amount)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectReceipt(p)}
                          className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                        >
                          Kuitansi
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: VALIDASI PEMBAYARAN (adm untuk semua, Ketua Angkatan untuk Tunai kelasnya) */}
      {subTab === 'validasi' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Antrean Validasi Transfer BSI &amp; Setoran Tunai</h2>
              <p className="text-xs text-slate-500">
                <strong>adm</strong> memvalidasi semua transfer BSI {PONDOK_BSI_ACCOUNT} &amp; tunai; <strong>Ketua Angkatan 1–6</strong> dapat memvalidasi setoran tunai kelasnya
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <SearchChecklistFilter
                placeholder="Ketik santri, NIS, metode..."
                searchQuery={validasiSearch}
                onSearchChange={setValidasiSearch}
                options={validasiFilterOptions}
                selectedIds={validasiSelectedIds}
                onSelectedIdsChange={setValidasiSelectedIds}
                filterButtonLabel="Filter Antrean"
              />
              {!isAdmin && !isKetua && (
                <button
                  type="button"
                  onClick={onRequestAuth}
                  className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Masuk adm / Ketua Angkatan
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Waktu &amp; Ref</th>
                  <th className="px-4 py-3 font-semibold">Santri</th>
                  <th className="px-4 py-3 font-semibold">Pos Iuran &amp; Metode</th>
                  <th className="px-4 py-3 font-semibold text-right">Nominal</th>
                  <th className="px-4 py-3 font-semibold">Bukti Transfer</th>
                  <th className="px-5 py-3 font-semibold text-right">Keputusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPendingPayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Seluruh pembayaran sudah tervalidasi. Tidak ada antrean tertunda.
                    </td>
                  </tr>
                ) : (
                  filteredPendingPayments.map((p) => {
                    const canValidateThis =
                      isAdmin ||
                      (isKetua &&
                        ketuaLevel === p.studentKelasLevel &&
                        p.method === 'Tunai ke Ketua Angkatan');

                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3">
                          <p className="font-mono text-slate-700">{formatDateTimeID(p.paidAt)}</p>
                          <p className="font-mono text-[11px] text-slate-500">{p.vaOrRefCode}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{p.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.studentNis} · Kelas {p.studentKelasLevel} ({p.studentKelas})
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-800 font-medium">{p.feeName}</p>
                          <p className="text-[11px] text-emerald-800">{p.method}</p>
                          {p.notes && <p className="text-[11px] text-slate-500">{p.notes}</p>}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatRupiah(p.amount)}
                        </td>
                        <td className="px-4 py-3">
                          {p.proofImageUrl ? (
                            <button
                              type="button"
                              onClick={() => setProofPreviewUrl(p.proofImageUrl || null)}
                              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Lihat Bukti</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">Setoran tunai / tanpa foto</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {canValidateThis ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onValidatePayment(p.id, 'approve')}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-800 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Setujui Lunas</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onValidatePayment(p.id, 'reject', 'Mutasi / setoran belum diterima')}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Tolak</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">
                              {p.method === 'Tunai ke Ketua Angkatan'
                                ? `Khusus adm / Ketua Angk. ${p.studentKelasLevel}`
                                : 'Khusus adm'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PENGINGAT TAGIHAN OTOMATIS (AUTO-REMINDER WA) */}
      {subTab === 'reminder' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-slate-900">Pengaturan Template Pengingat WA</h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Pos Iuran yang Diingatkan</label>
                <select
                  value={reminderFeeId}
                  onChange={(e) => setReminderFeeId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {db.feeSchemas
                    .filter((f) => f.type !== 'Sumbangan Sukarela')
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.amount ? formatRupiah(f.amount) : '-'})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Periode Tagihan</label>
                <select
                  value={reminderPeriod}
                  onChange={(e) => setReminderPeriod(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Format Pesan Santun (WhatsApp)</label>
                <textarea
                  rows={5}
                  value={reminderTemplate}
                  onChange={(e) => setReminderTemplate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Variabel otomatis: {'{WALI}'}, {'{SANTRI}'}, {'{KELAS}'}, {'{IURAN}'}, {'{NOMINAL}'}, {'{PERIODE}'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Daftar Santri Belum Lunas ({filteredUnpaidReminder.length} dari {unpaidForReminder.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Ketik nama/kelas &amp; ceklis sebagian atau semua santri untuk mengirim pengingat WA
                </p>
              </div>
              <SearchChecklistFilter
                placeholder="Ketik nama santri, NIS, kelas..."
                searchQuery={reminderSearch}
                onSearchChange={setReminderSearch}
                options={reminderFilterOptions}
                selectedIds={reminderSelectedIds}
                onSelectedIdsChange={setReminderSelectedIds}
                filterButtonLabel="Filter Santri"
              />
            </div>
            <div className="divide-y divide-slate-100">
              {filteredUnpaidReminder.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  {unpaidForReminder.length === 0
                    ? 'Alhamdulillah seluruh santri aktif sudah melunasi pos iuran pada periode ini.'
                    : 'Tidak ada santri yang sesuai filter pencarian/ceklis.'}
                </div>
              ) : (
                filteredUnpaidReminder.map((st) => {
                  const schema = db.feeSchemas.find((f) => f.id === reminderFeeId);
                  const msg = reminderTemplate
                    .replace(/\{WALI\}/g, st.waliName)
                    .replace(/\{SANTRI\}/g, st.name)
                    .replace(/\{KELAS\}/g, st.kelas)
                    .replace(/\{IURAN\}/g, schema?.name || '')
                    .replace(/\{NOMINAL\}/g, schema?.amount ? formatRupiah(schema.amount) : '-')
                    .replace(/\{PERIODE\}/g, reminderPeriod)
                    .replace(/\{TANGGAL\}/g, `Tgl ${schema?.dueDay || 10}`);
                  const waHref = buildWhatsAppUrl(st.waliPhone, msg);

                  return (
                    <div key={st.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {st.name} · <span className="font-mono text-slate-500">{st.nis}</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Kelas {st.kelasLevel} ({st.kelas}) · Wali: {st.waliName} ({st.waliPhone})
                        </p>
                      </div>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Kirim Pengingat WA</span>
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Proof Image Lightbox */}
      {proofPreviewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setProofPreviewUrl(null)}
        >
          <div className="max-w-lg rounded-xl bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-xs font-bold text-slate-900">Lampiran Foto Bukti Transfer</span>
              <button
                type="button"
                onClick={() => setProofPreviewUrl(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <img
              src={proofPreviewUrl}
              alt="Bukti Transfer Wali Santri"
              className="mt-3 max-h-[70vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
