import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Cloud,
  CloudOff,
  CreditCard,
  Eye,
  RefreshCw,
  Share2,
  Wallet,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AngkatanLevel, AppDatabase, Payment, SessionUser } from '../types.ts';
import { formatDateTimeID, formatRupiah } from '../utils/formatters.ts';
import { ExportToolbar } from './ExportToolbar.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface DashboardViewProps {
  db: AppDatabase;
  sessionUser: SessionUser;
  appMode: 'online' | 'offline';
  syncing: boolean;
  syncMessage: string;
  onToggleMode: (next: 'online' | 'offline') => void;
  onTriggerShareApk: () => void;
  onNavigate: (tab: string) => void;
  onInspectReceipt: (payment: Payment) => void;
}

const ANGKATAN_LEVELS: AngkatanLevel[] = [1, 2, 3, 4, 5, 6];

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  sessionUser,
  appMode,
  syncing,
  syncMessage,
  onToggleMode,
  onTriggerShareApk,
  onNavigate,
  onInspectReceipt,
}) => {
  const isAdmin = sessionUser.role === 'admin';
  const isKetua = sessionUser.role === 'ketua';
  const isWali = sessionUser.role === 'wali';

  // For adm: Global or Filter specific Angkatan 1-6
  const [adminLevelFilter, setAdminLevelFilter] = useState<'all' | AngkatanLevel>('all');
  const [txSearch, setTxSearch] = useState('');
  const [txSelectedIds, setTxSelectedIds] = useState<string[]>([]);

  // For Wali Santri: dynamic monthly Jumlah Tujuan selector + Angkatan Pemasukan/Pengeluaran ledger filters
  const [selectedGoalMonth, setSelectedGoalMonth] = useState<string>(
    db.angkatanTransparency?.currentMonthLabel || 'November 2026'
  );
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'Semua' | 'Pemasukan' | 'Pengeluaran'>('Semua');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerSelectedIds, setLedgerSelectedIds] = useState<string[]>([]);
  const [notaPreviewUrl, setNotaPreviewUrl] = useState<string | null>(null);

  const bsiAccount = db.appSettings?.bsiAccount || '7177124359';
  const ownStudent = isWali ? db.students[0] : undefined;

  // Filtered datasets when adm picks a specific Angkatan (for Ketua/Wali, server already scoped db)
  const scopedStudents = useMemo(() => {
    if (isAdmin && adminLevelFilter !== 'all') {
      return db.students.filter((s) => s.kelasLevel === adminLevelFilter);
    }
    return db.students;
  }, [db.students, isAdmin, adminLevelFilter]);

  const scopedPayments = useMemo(() => {
    if (isAdmin && adminLevelFilter !== 'all') {
      return db.payments.filter((p) => p.studentKelasLevel === adminLevelFilter);
    }
    return db.payments;
  }, [db.payments, isAdmin, adminLevelFilter]);

  const scopedExpenses = useMemo(() => {
    if (isAdmin && adminLevelFilter !== 'all') {
      return db.expenses.filter((e) => e.requestedByLevel === adminLevelFilter);
    }
    return db.expenses;
  }, [db.expenses, isAdmin, adminLevelFilter]);

  const scopedFeeSchemas = useMemo(() => {
    if (isAdmin && adminLevelFilter !== 'all') {
      return db.feeSchemas.filter(
        (f) => !f.angkatanLevels?.length || f.angkatanLevels.includes(adminLevelFilter)
      );
    }
    return db.feeSchemas;
  }, [db.feeSchemas, isAdmin, adminLevelFilter]);

  const stats = useMemo(() => {
    const paidPayments = scopedPayments.filter((p) => p.status === 'Lunas');
    const pendingPayments = scopedPayments.filter((p) => p.status === 'Menunggu Validasi');
    const approvedExpenses = scopedExpenses.filter((e) => e.status === 'Disetujui');
    const pendingExpenses = scopedExpenses.filter((e) => e.status === 'Menunggu Persetujuan adm');

    const totalInflow = paidPayments.reduce((sum, p) => sum + p.amount, 0);
    const totalOutflow = approvedExpenses.reduce((sum, e) => sum + e.amount, 0);
    const currentBalance = totalInflow - totalOutflow;
    const totalTarget = scopedFeeSchemas
      .filter((f) => f.active)
      .reduce((sum, f) => sum + f.targetTotal, 0);
    const pctTarget = totalTarget > 0 ? Math.min(100, Math.round((totalInflow / totalTarget) * 1000) / 10) : 0;

    return {
      totalInflow,
      totalOutflow,
      currentBalance,
      totalTarget,
      pctTarget,
      paidCount: paidPayments.length,
      approvedExpensesCount: approvedExpenses.length,
      pendingPaymentsCount: pendingPayments.length,
      pendingExpensesCount: pendingExpenses.length,
      activeStudentsCount: scopedStudents.filter((s) => s.status === 'Aktif').length,
    };
  }, [scopedPayments, scopedExpenses, scopedFeeSchemas, scopedStudents]);

  const txFilterOptions = useMemo(
    () =>
      scopedPayments.map((p) => ({
        id: p.id,
        label: `${p.studentName} (${p.studentNis})`,
        sublabel: `${p.studentKelas} · ${p.feeName} · ${formatRupiah(p.amount)} · ${p.method} · ${p.status}`,
      })),
    [scopedPayments]
  );

  const visiblePayments = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    const list = scopedPayments.filter((p) => {
      if (txSelectedIds.length > 0 && !txSelectedIds.includes(p.id)) return false;
      if (!q) return true;
      return `${p.studentName} ${p.studentNis} ${p.studentKelas} kelas ${p.studentKelasLevel} ${p.feeName} ${p.method} ${p.status} ${p.receiptNumber}`
        .toLowerCase()
        .includes(q);
    });
    return txSelectedIds.length > 0 || q ? list : list.slice(0, 8);
  }, [scopedPayments, txSearch, txSelectedIds]);

  const monthlyChartData = useMemo(() => {
    const months = ['Agustus', 'September', 'Oktober', 'November'];
    const map: Record<string, { bulan: string; Pemasukan: number; Pengeluaran: number }> = {};
    months.forEach((m) => {
      map[m] = { bulan: m.slice(0, 3), Pemasukan: 0, Pengeluaran: 0 };
    });

    scopedPayments
      .filter((p) => p.status === 'Lunas')
      .forEach((p) => {
        const key = months.find((m) => p.periodMonth.toLowerCase().includes(m.toLowerCase())) || 'November';
        map[key].Pemasukan += p.amount;
      });

    scopedExpenses
      .filter((e) => e.status === 'Disetujui')
      .forEach((e) => {
        const mIdx = new Date(e.date).getMonth();
        const key = mIdx === 7 ? 'Agustus' : mIdx === 8 ? 'September' : mIdx === 9 ? 'Oktober' : 'November';
        map[key].Pengeluaran += e.amount;
      });

    return months.map((m) => map[m]);
  }, [scopedPayments, scopedExpenses]);

  const rabSummary = useMemo(() => {
    return db.rabItems.map((rab) => {
      const spent = scopedExpenses
        .filter((e) => e.rabItemId === rab.id && e.status === 'Disetujui')
        .reduce((s, e) => s + e.amount, 0);
      const pct = rab.allocatedAmount > 0 ? Math.min(100, Math.round((spent / rab.allocatedAmount) * 100)) : 0;
      return { ...rab, spent, pct };
    });
  }, [db.rabItems, scopedExpenses]);

  const scopeLabel = isWali
    ? `${ownStudent?.name || 'Santri'} (${ownStudent?.kelas || ''})`
    : isKetua
      ? `Angkatan ${sessionUser.ketuaLevel} (Kelas ${sessionUser.ketuaLevel})`
      : adminLevelFilter === 'all'
        ? 'Global Semua Angkatan (Kelas 1–6)'
        : `Angkatan ${adminLevelFilter} (Kelas ${adminLevelFilter})`;

  const exportCashflowOptions = useMemo(() => {
    const rows: (string | number)[][] = [];
    const hasFilter = txSelectedIds.length > 0 || Boolean(txSearch.trim());
    const sourcePayments = hasFilter
      ? visiblePayments
      : scopedPayments.filter((p) => p.status === 'Lunas');

    sourcePayments.forEach((p) => {
      rows.push([
        formatDateTimeID(p.paidAt),
        'Pemasukan',
        `${p.feeName} (${p.studentName} · ${p.studentKelas})`,
        `${p.method} · ${p.status}`,
        formatRupiah(p.amount),
        '-',
      ]);
    });

    if (!hasFilter && !isWali) {
      scopedExpenses
        .filter((e) => e.status === 'Disetujui')
        .forEach((e) => {
          rows.push([
            e.date,
            'Pengeluaran',
            `${e.title} (${e.vendor})`,
            `Disetujui ${e.approvedBy || 'adm'}`,
            '-',
            formatRupiah(e.amount),
          ]);
        });
    }

    return {
      reportTitle: isWali
        ? `Ringkasan Pembayaran Pribadi — ${ownStudent?.name || ''}`
        : `Laporan Arus Kas — ${scopeLabel}`,
      subtitle: `${db.appSettings?.institutionName || 'Pondok Pesantren Trubus Iman'} · Rekening BSI ${bsiAccount} · Versi ${db.syncConfig.currentAppVersion}`,
      fileNameBase: isWali ? `Ringkasan-${ownStudent?.nis || 'Santri'}` : 'Ringkasan-Arus-Kas',
      headers: ['Tanggal', 'Jenis', 'Uraian Transaksi', 'Keterangan / Metode', 'Masuk (Rp)', 'Keluar (Rp)'],
      rows,
      summaryLines: [
        { label: 'Total Pemasukan Lunas (Terfilter)', value: formatRupiah(stats.totalInflow) },
        ...(!isWali
          ? [
              { label: 'Total Pengeluaran Disetujui adm', value: formatRupiah(stats.totalOutflow) },
              { label: 'Saldo Kas Real-Time', value: formatRupiah(stats.currentBalance) },
            ]
          : []),
      ],
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    };
  }, [
    txSelectedIds.length,
    txSearch,
    visiblePayments,
    scopedPayments,
    isWali,
    scopedExpenses,
    ownStudent,
    scopeLabel,
    db.appSettings,
    bsiAccount,
    db.syncConfig.currentAppVersion,
    stats,
  ]);

  // =========================================================
  // DEDICATED PERSONAL + OWN-ANGKATAN TRANSPARENCY DASHBOARD FOR WALI SANTRI
  // =========================================================
  if (isWali && ownStudent) {
    const pendingOwn = scopedPayments.filter((p) => p.status === 'Menunggu Validasi');
    const angkatan = db.angkatanTransparency;
    const monthlyTargets = angkatan?.monthlyTargets || [];
    const isAllGoalMonths = selectedGoalMonth === 'ALL';

    const allMonthsGoal = (() => {
      const routineTarget = monthlyTargets.reduce((sum, m) => sum + m.routineTarget, 0);
      const nonRoutineTarget = (angkatan?.schemaProgress || [])
        .filter((sp) => sp.type !== 'Rutin Bulanan')
        .reduce((sum, sp) => sum + sp.targetAmount, 0);
      const monthlyTarget = routineTarget + nonRoutineTarget;
      const monthlyCollected =
        angkatan?.totalInflow ?? monthlyTargets.reduce((sum, m) => sum + m.monthlyCollected, 0);
      const monthlyPercent =
        monthlyTarget > 0
          ? Math.min(100, Math.round((monthlyCollected / monthlyTarget) * 1000) / 10)
          : monthlyCollected > 0
            ? 100
            : 0;
      return {
        monthLabel: 'Semua Bulan',
        routineTarget,
        nonRoutineTarget,
        monthlyTarget,
        monthlyCollected,
        monthlyPercent,
      };
    })();

    const activeMonthGoal = isAllGoalMonths
      ? allMonthsGoal
      : monthlyTargets.find((m) => m.monthLabel === selectedGoalMonth) ||
        monthlyTargets.find((m) => m.monthLabel === angkatan?.currentMonthLabel) ||
        monthlyTargets[0];

    const angkatanLedger = angkatan?.ledger || [];
    const ledgerFilterOptions = angkatanLedger.map((entry) => ({
      id: entry.id,
      label: `${entry.type}: ${entry.title}`,
      sublabel: `${entry.category} · ${entry.recordedBy} · ${formatRupiah(entry.amount)}`,
    }));

    const filteredLedger = angkatanLedger.filter((entry) => {
      if (ledgerTypeFilter !== 'Semua' && entry.type !== ledgerTypeFilter) return false;
      if (ledgerSelectedIds.length > 0 && !ledgerSelectedIds.includes(entry.id)) return false;
      const q = ledgerSearch.trim().toLowerCase();
      if (!q) return true;
      return `${entry.title} ${entry.category} ${entry.methodOrSource} ${entry.recordedBy} ${entry.type} ${entry.periodMonth || ''}`
        .toLowerCase()
        .includes(q);
    });

    const angkatanLedgerExportOptions = {
      reportTitle: `Riwayat Pemasukan & Pengeluaran Angkatan ${ownStudent.kelasLevel} (Kelas ${ownStudent.kelasLevel})`,
      subtitle: `${db.appSettings?.institutionName || 'Pondok Pesantren Trubus Iman'} · ${filteredLedger.length} transaksi ditampilkan`,
      fileNameBase: `Kas-Transparan-Angkatan-${ownStudent.kelasLevel}`,
      headers: ['Tanggal', 'Jenis', 'Uraian', 'Kategori / Kanal', 'Input / Verifikasi', 'Masuk (Rp)', 'Keluar (Rp)'],
      rows: filteredLedger.map((e) => [
        formatDateTimeID(e.dateIso),
        e.type,
        e.title,
        `${e.category} · ${e.methodOrSource}`,
        e.recordedBy,
        e.type === 'Pemasukan' ? formatRupiah(e.amount) : '-',
        e.type === 'Pengeluaran' ? formatRupiah(e.amount) : '-',
      ]),
      summaryLines: [
        { label: `Total Pemasukan Angkatan ${ownStudent.kelasLevel}`, value: formatRupiah(angkatan?.totalInflow ?? 0) },
        { label: `Total Pengeluaran Angkatan ${ownStudent.kelasLevel}`, value: formatRupiah(angkatan?.totalOutflow ?? 0) },
        { label: `Saldo Kas Transparan Angkatan ${ownStudent.kelasLevel}`, value: formatRupiah(angkatan?.currentBalance ?? 0) },
        { label: `Prosentase Iuran Angkatan Terbayar`, value: `${angkatan?.overallPercentPaid ?? 0}%` },
      ],
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    };

    return (
      <div className="space-y-6">
        {/* Header Portal Pribadi Wali Santri */}
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-800 uppercase">
              Portal Pribadi Wali Santri · Angkatan {ownStudent.kelasLevel}
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
              {ownStudent.name} · <span className="font-mono text-base text-slate-600">{ownStudent.nis}</span>
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Kelas {ownStudent.kelasLevel} ({ownStudent.kelas}) · {ownStudent.asrama} · Wali: {ownStudent.waliName}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Buka Kartu Kontrol &amp; Bayar</span>
            </button>
            <ExportToolbar options={exportCashflowOptions} compact />
          </div>
        </div>

        {/* Row 1: 4 Primary KPIs (Personal + Saldo Kas Transparan Angkatan) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Total Iuran Lunas Ananda</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-800">
              {formatRupiah(stats.totalInflow)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.paidCount} kuitansi lunas · {pendingOwn.length} menunggu validasi
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
            <p className="text-xs font-semibold text-emerald-900">
              Saldo Kas Transparan Angkatan {ownStudent.kelasLevel}
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-900">
              {formatRupiah(angkatan?.currentBalance ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              Masuk {formatRupiah(angkatan?.totalInflow ?? 0)} · Keluar {formatRupiah(angkatan?.totalOutflow ?? 0)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                {isAllGoalMonths ? 'Jumlah Tujuan (Semua Bulan)' : 'Jumlah Tujuan (Bulanan)'}
              </p>
              <Calendar className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatRupiah(activeMonthGoal?.monthlyTarget ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {isAllGoalMonths
                ? `Semua Bulan (${monthlyTargets.length} periode)`
                : activeMonthGoal?.monthLabel || 'Bulan berjalan'}{' '}
              · Terkumpul{' '}
              <span className="font-mono font-semibold text-emerald-800">
                {formatRupiah(activeMonthGoal?.monthlyCollected ?? 0)} ({activeMonthGoal?.monthlyPercent ?? 0}%)
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Prosentase Iuran Angkatan {ownStudent.kelasLevel}</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {angkatan?.overallPercentPaid ?? 0}%
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                style={{ width: `${Math.min(100, angkatan?.overallPercentPaid ?? 0)}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Terkumpul {formatRupiah(angkatan?.totalInflow ?? 0)} dari {formatRupiah(angkatan?.totalTarget ?? 0)}
            </p>
          </div>
        </div>

        {/* Dynamic Monthly Goal ("Jumlah Tujuan" per Bulan) + Skema Iuran Sesuai Kelasnya */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Dynamic Monthly Target Selector & Breakdown */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Jumlah Tujuan Angkatan {ownStudent.kelasLevel} (Dinamis per Bulan)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Dihitung otomatis dari skema iuran aktif Kelas {ownStudent.kelasLevel} × {angkatan?.activeStudentsCount ?? 0} santri aktif
                </p>
              </div>
              {monthlyTargets.length > 0 && (
                <select
                  aria-label="Pilih bulan Jumlah Tujuan"
                  value={isAllGoalMonths ? 'ALL' : activeMonthGoal?.monthLabel || ''}
                  onChange={(e) => setSelectedGoalMonth(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="ALL">Semua Bulan</option>
                  {monthlyTargets.map((m) => (
                    <option key={m.monthLabel} value={m.monthLabel}>
                      {m.monthLabel}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {activeMonthGoal && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700">
                    {isAllGoalMonths
                      ? `Jumlah Tujuan Semua Bulan (${monthlyTargets.length} Bln)`
                      : `Jumlah Tujuan ${activeMonthGoal.monthLabel}`}
                  </span>
                  <span className="font-mono text-base font-extrabold tabular-nums text-emerald-900">
                    {formatRupiah(activeMonthGoal.monthlyTarget)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white border border-emerald-200">
                  <div
                    className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                    style={{ width: `${Math.min(100, activeMonthGoal.monthlyPercent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span>
                    {isAllGoalMonths ? 'Total terkumpul semua bulan:' : 'Terkumpul bulan ini:'}{' '}
                    <strong className="font-mono text-emerald-900">{formatRupiah(activeMonthGoal.monthlyCollected)}</strong>
                  </span>
                  <span className="font-mono font-bold text-emerald-800">{activeMonthGoal.monthlyPercent}%</span>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-emerald-200/70 pt-2.5 text-[11px]">
                  <div>
                    <p className="text-slate-500">
                      {isAllGoalMonths ? `Target Iuran Rutin (${monthlyTargets.length} Bln)` : 'Target Iuran Rutin'}
                    </p>
                    <p className="font-mono font-semibold text-slate-900">{formatRupiah(activeMonthGoal.routineTarget)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Target Insidental / Sukarela</p>
                    <p className="font-mono font-semibold text-slate-900">{formatRupiah(activeMonthGoal.nonRoutineTarget)}</p>
                  </div>
                </div>

                {isAllGoalMonths && monthlyTargets.length > 0 && (
                  <div className="border-t border-emerald-200/70 pt-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold text-slate-700">
                      Rincian per Bulan (klik untuk detail):
                    </p>
                    <div className="divide-y divide-emerald-100 rounded-lg border border-emerald-200/70 bg-white">
                      {monthlyTargets.map((m) => (
                        <button
                          key={m.monthLabel}
                          type="button"
                          onClick={() => setSelectedGoalMonth(m.monthLabel)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-emerald-50/70 cursor-pointer"
                        >
                          <span className="font-medium text-slate-700">{m.monthLabel}</span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {formatRupiah(m.monthlyCollected)} / {formatRupiah(m.monthlyTarget)}{' '}
                            <strong className="text-emerald-800">({m.monthlyPercent}%)</strong>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Rekening Pondok Resmi (BSI)</span>
                <span className="font-mono font-bold text-emerald-800">{bsiAccount}</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Setoran dapat ditransfer ke BSI {bsiAccount} atau tunai langsung kepada Ketua Angkatan {ownStudent.kelasLevel}.
              </p>
            </div>
          </div>

          {/* Right: Skema Iuran (Sesuai Kelasnya) + Prosentase Iuran Angkatan Terbayar */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden lg:col-span-7">
            <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Skema Iuran Kelas {ownStudent.kelasLevel} &amp; Prosentase Terbayar Angkatan
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Capaian dana masuk per pos iuran berdasarkan Kas Transparan Angkatan {ownStudent.kelasLevel} yang terkumpul
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-800">
                Total: {angkatan?.overallPercentPaid ?? 0}%
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {(angkatan?.schemaProgress || []).length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  Belum ada skema iuran aktif untuk Kelas {ownStudent.kelasLevel}.
                </p>
              ) : (
                (angkatan?.schemaProgress || []).map((sp) => (
                  <div key={sp.schemaId} className="p-4 sm:px-5 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {sp.name}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-500">({sp.code})</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {sp.type} · Nominal:{' '}
                          <strong className="font-mono text-slate-700">
                            {sp.amount === null ? 'Sukarela (Bebas)' : formatRupiah(sp.amount)}
                          </strong>{' '}
                          · Jatuh tempo tgl {sp.dueDay} · {sp.periodLabel}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-extrabold text-emerald-800">{sp.percentCollected}%</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {formatRupiah(sp.collectedAmount)} / {formatRupiah(sp.targetAmount)}
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                        style={{ width: `${Math.min(100, sp.percentCollected)}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{sp.description}</span>
                      <span className="shrink-0 font-medium text-slate-600">
                        {sp.paidCount} dari {sp.activeStudentsCount} santri angkatan tercatat lunas
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Riwayat Pemasukan & Pengeluaran Angkatan (Input oleh adm atau Ketua Angkatan) */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Riwayat Pemasukan &amp; Pengeluaran Angkatan {ownStudent.kelasLevel}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Catatan kas transparan Angkatan {ownStudent.kelasLevel} berdasarkan input data oleh <strong>adm</strong> maupun <strong>Ketua Angkatan {ownStudent.kelasLevel}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs">
                {(['Semua', 'Pemasukan', 'Pengeluaran'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLedgerTypeFilter(t)}
                    className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                      ledgerTypeFilter === t
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <ExportToolbar options={angkatanLedgerExportOptions} compact />
            </div>
          </div>

          <div className="border-b border-slate-100 px-5 py-3">
            <SearchChecklistFilter
              placeholder="Ketik uraian pemasukan/pengeluaran, kategori, atau penginput (adm / Ketua)..."
              searchQuery={ledgerSearch}
              onSearchChange={setLedgerSearch}
              options={ledgerFilterOptions}
              selectedIds={ledgerSelectedIds}
              onSelectedIdsChange={setLedgerSelectedIds}
              filterButtonLabel="Filter Transaksi Angkatan"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Arus</th>
                  <th className="px-4 py-3 font-semibold">Uraian &amp; Kategori</th>
                  <th className="px-4 py-3 font-semibold">Diinput / Diverifikasi</th>
                  <th className="px-4 py-3 font-semibold text-right">Nominal</th>
                  <th className="px-5 py-3 font-semibold text-right">Bukti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLedger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Belum ada catatan pemasukan atau pengeluaran untuk Angkatan {ownStudent.kelasLevel} pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((entry) => (
                    <tr
                      key={entry.id}
                      className={entry.isOwnStudent ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {formatDateTimeID(entry.dateIso)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            entry.type === 'Pemasukan' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {entry.type === 'Pemasukan' ? (
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          )}
                          <span>{entry.type}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{entry.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {entry.category} · {entry.methodOrSource}
                          {entry.periodMonth ? ` · ${entry.periodMonth}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">{entry.recordedBy}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          entry.type === 'Pemasukan' ? 'text-emerald-800' : 'text-red-700'
                        }`}
                      >
                        {entry.type === 'Pemasukan' ? '+' : '-'} {formatRupiah(entry.amount)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {entry.receiptImageUrl ? (
                          <button
                            type="button"
                            onClick={() => setNotaPreviewUrl(entry.receiptImageUrl || null)}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Nota</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Terverifikasi</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Own Student Personal Payment History Table ONLY */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Riwayat Pembayaran &amp; Kuitansi Pribadi — {ownStudent.name}
              </h2>
              <p className="text-xs text-slate-500">
                Menampilkan khusus catatan kuitansi resmi milik ananda {ownStudent.name} ({ownStudent.nis})
              </p>
            </div>
            <SearchChecklistFilter
              placeholder="Ketik jenis iuran, periode, BSI..."
              searchQuery={txSearch}
              onSearchChange={setTxSearch}
              options={txFilterOptions}
              selectedIds={txSelectedIds}
              onSelectedIdsChange={setTxSelectedIds}
              filterButtonLabel="Filter Kuitansi"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">No. Kuitansi</th>
                  <th className="px-4 py-3 font-semibold">Jenis Iuran &amp; Periode</th>
                  <th className="px-4 py-3 font-semibold">Metode</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Nominal</th>
                  <th className="px-5 py-3 font-semibold text-right">Kuitansi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Belum ada riwayat pembayaran untuk ananda {ownStudent.name}.
                    </td>
                  </tr>
                ) : (
                  visiblePayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-slate-700 whitespace-nowrap">{p.receiptNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.feeName}</p>
                        <p className="text-[11px] text-slate-500">{p.periodMonth}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.method}</td>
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
                          Unduh / Lihat
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Pratinjau Nota Belanja Pengeluaran Angkatan */}
        {notaPreviewUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">Bukti Nota Pengeluaran Angkatan</h3>
                <button
                  type="button"
                  onClick={() => setNotaPreviewUrl(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-4 bg-slate-50 flex justify-center">
                <img
                  src={notaPreviewUrl}
                  alt="Lampiran nota belanja pengeluaran angkatan"
                  className="max-h-[70vh] w-auto rounded-lg border border-slate-200 object-contain bg-white"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // ADM (GLOBAL / FILTER ANGKATAN) & KETUA ANGKATAN (CLASS-SCOPED) DASHBOARD
  // =========================================================
  return (
    <div className="space-y-6">
      {/* Workspace Action Toolbar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {isKetua
                ? `Dasbor Angkatan ${sessionUser.ketuaLevel} (Kelas ${sessionUser.ketuaLevel})`
                : adminLevelFilter === 'all'
                  ? 'Dasbor Global Transparansi Kas Angkatan'
                  : `Dasbor Angkatan ${adminLevelFilter} (Filter Kelas ${adminLevelFilter})`}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {db.appSettings?.institutionName} · {stats.activeStudentsCount} Santri Aktif ({scopeLabel}) · Rekening BSI{' '}
              <span className="font-mono font-semibold text-emerald-800">{bsiAccount}</span> · Versi{' '}
              {db.syncConfig.currentAppVersion}
            </p>
            {syncMessage && (
              <p className="mt-1.5 text-xs font-medium text-emerald-800">{syncMessage}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Dual Mode Segmented Switch */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => onToggleMode('offline')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  appMode === 'offline'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CloudOff className="h-3.5 w-3.5 text-amber-700" />
                <span>Mode Offline</span>
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={() => onToggleMode('online')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  appMode === 'online'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-700 hover:text-emerald-800'
                }`}
              >
                {syncing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                <span>{syncing ? 'Menyinkronkan...' : 'Online · Sinkron GitHub'}</span>
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onTriggerShareApk}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Bagikan &amp; Unduh APK</span>
              </button>
            )}

            <ExportToolbar options={exportCashflowOptions} compact />
          </div>
        </div>

        {/* adm Global vs Per-Angkatan Filter Bar */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <span className="mr-1 text-xs font-medium text-slate-500">Cakupan Dasbor:</span>
            <button
              type="button"
              onClick={() => {
                setAdminLevelFilter('all');
                setTxSelectedIds([]);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                adminLevelFilter === 'all'
                  ? 'bg-emerald-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              Global (Semua Angkatan)
            </button>
            {ANGKATAN_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setAdminLevelFilter(lvl);
                  setTxSelectedIds([]);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  adminLevelFilter === lvl
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                Angkatan {lvl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pending Action Notice Row */}
      {(stats.pendingPaymentsCount > 0 || stats.pendingExpensesCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-3 text-xs text-amber-950">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {stats.pendingPaymentsCount > 0 && (
              <span>
                <strong>{stats.pendingPaymentsCount} konfirmasi pembayaran</strong> menunggu validasi.
              </span>
            )}
            {stats.pendingExpensesCount > 0 && (
              <span>
                <strong>{stats.pendingExpensesCount} pengajuan pencairan dana</strong> menunggu persetujuan adm.
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {stats.pendingPaymentsCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                Tinjau Validasi Bayar
              </button>
            )}
            {stats.pendingExpensesCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('outflow')}
                className="font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                Tinjau Pencairan Dana
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4-Column Flat KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Saldo Kas Real-Time</span>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(stats.currentBalance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">{scopeLabel}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Pemasukan (Lunas)</span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-emerald-800">
            {formatRupiah(stats.totalInflow)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">{stats.paidCount} transaksi terverifikasi</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Pengeluaran Disetujui</span>
            <ArrowUpRight className="h-4 w-4 text-slate-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(stats.totalOutflow)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {stats.approvedExpensesCount} pencairan bernota &amp; disetujui adm
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Capaian Target Skema</span>
            <span className="font-mono font-semibold text-emerald-800 tabular-nums">{stats.pctTarget}%</span>
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(stats.totalTarget)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${Math.max(4, stats.pctTarget)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main 2-Column Analytical Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Arus Kas Bulanan ({scopeLabel})</h2>
              <p className="text-xs text-slate-500">Pemasukan lunas vs pencairan disetujui adm</p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                Lihat Arus Kas Lengkap
              </button>
            )}
          </div>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatRupiah(Number(value) || 0)}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Pemasukan" fill="#065F46" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="Pengeluaran" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* RAB Realization Progress */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Alokasi Rencana Anggaran (RAB)</h2>
              <p className="text-xs text-slate-500">Realisasi pencairan terhadap pagu anggaran</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('outflow')}
              className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
            >
              Detail RAB
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {rabSummary.map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800 truncate">{item.title}</p>
                  <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                    {formatRupiah(item.spent)} / {formatRupiah(item.allocatedAmount)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-700"
                      style={{ width: `${Math.min(100, item.pct)}%` }}
                    />
                  </div>
                  <span className="w-9 text-right text-[11px] font-mono tabular-nums text-slate-500">
                    {item.pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Verified Payments Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Transaksi Pemasukan ({scopeLabel})</h2>
            <p className="text-xs text-slate-500">
              Ketik nama santri/NIS/metode untuk mencari &amp; ceklis sebagian atau semua
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SearchChecklistFilter
              placeholder="Ketik santri, NIS, kelas, BSI, tunai..."
              searchQuery={txSearch}
              onSearchChange={setTxSearch}
              options={txFilterOptions}
              selectedIds={txSelectedIds}
              onSelectedIdsChange={setTxSelectedIds}
              filterButtonLabel="Filter Transaksi"
            />
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
            >
              Penerimaan &amp; Kartu Kontrol
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Santri &amp; NIS</th>
                <th className="px-4 py-3 font-semibold">Pos Iuran</th>
                <th className="px-4 py-3 font-semibold">Metode</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Nominal</th>
                <th className="px-5 py-3 font-semibold text-right">Kuitansi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visiblePayments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Tidak ada transaksi pemasukan pada cakupan ini.
                  </td>
                </tr>
              ) : (
                visiblePayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{p.studentName}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {p.studentNis} · {p.studentKelas} (Angk. {p.studentKelasLevel})
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{p.feeName}</p>
                      <p className="text-[11px] text-slate-500">{p.periodMonth}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.method}</td>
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
    </div>
  );
};
