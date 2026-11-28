import type {
  AngkatanLedgerEntry,
  AngkatanLevel,
  AngkatanMonthlyTarget,
  AngkatanSchemaProgress,
  AngkatanTransparencySummary,
  AppDatabase,
  FeeSchema,
} from '../types.ts';

const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DEFAULT_ACADEMIC_MONTHS = [
  'Agustus 2026',
  'September 2026',
  'Oktober 2026',
  'November 2026',
  'Desember 2026',
];

function schemaAppliesToLevel(schema: FeeSchema, level: AngkatanLevel): boolean {
  if (!Array.isArray(schema.angkatanLevels) || schema.angkatanLevels.length === 0) return true;
  return schema.angkatanLevels.includes(level);
}

export function getCurrentIndonesianMonthLabel(now = new Date()): string {
  return `${ID_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}

/**
 * Computes transparent aggregate cash balance, dynamic monthly target ("Jumlah Tujuan"),
 * per-class fee schema progress percentages, and sanitized Pemasukan & Pengeluaran ledger
 * strictly scoped to a single Angkatan (Kelas 1..6).
 */
export function computeAngkatanTransparency(
  db: AppDatabase,
  kelasLevel: AngkatanLevel,
  ownStudentId?: string
): AngkatanTransparencySummary {
  const classStudents = db.students.filter((s) => s.kelasLevel === kelasLevel);
  const activeStudentsCount = Math.max(
    1,
    classStudents.filter((s) => s.status === 'Aktif').length
  );
  const actualActiveStudentsCount = classStudents.filter((s) => s.status === 'Aktif').length;

  const applicableSchemas = db.feeSchemas.filter(
    (f) => f.active && schemaAppliesToLevel(f, kelasLevel)
  );

  const classPayments = db.payments.filter(
    (p) => p.studentKelasLevel === kelasLevel && p.status === 'Lunas'
  );
  const classExpenses = db.expenses.filter(
    (e) =>
      e.status === 'Disetujui' &&
      (e.requestedByLevel === kelasLevel || !e.requestedByLevel)
  );

  const totalInflow = classPayments.reduce((s, p) => s + p.amount, 0);
  const totalOutflow = classExpenses.reduce((s, e) => s + e.amount, 0);
  const currentBalance = totalInflow - totalOutflow;

  // Build dynamic list of months (default academic months + current calendar month + any payment month)
  const monthOrder: string[] = [...DEFAULT_ACADEMIC_MONTHS];
  const currentMonthLabel = getCurrentIndonesianMonthLabel();
  if (!monthOrder.includes(currentMonthLabel)) {
    monthOrder.push(currentMonthLabel);
  }
  classPayments.forEach((p) => {
    const pm = (p.periodMonth || '').trim();
    if (pm && ID_MONTHS.some((m) => pm.toLowerCase().includes(m.toLowerCase()))) {
      if (!monthOrder.includes(pm)) {
        monthOrder.push(pm);
      }
    }
  });

  // Determine how many routine months are active for cumulative routine schema target
  const distinctRoutineMonths = new Set<string>();
  classPayments
    .filter((p) => p.feeType === 'Rutin Bulanan')
    .forEach((p) => distinctRoutineMonths.add(p.periodMonth));
  const activeRoutineMonthsCount = Math.max(1, distinctRoutineMonths.size);

  // Per-schema progress for this class
  const schemaProgress: AngkatanSchemaProgress[] = applicableSchemas.map((schema) => {
    const levelCount =
      Array.isArray(schema.angkatanLevels) && schema.angkatanLevels.length > 0
        ? schema.angkatanLevels.length
        : 6;

    const schemaPayments = classPayments.filter((p) => p.feeSchemaId === schema.id);
    const collectedAmount = schemaPayments.reduce((s, p) => s + p.amount, 0);
    const paidStudentIds = new Set(schemaPayments.map((p) => p.studentId));

    let targetAmount = 0;
    if (schema.type === 'Rutin Bulanan' && schema.amount !== null) {
      targetAmount = schema.amount * activeStudentsCount * activeRoutineMonthsCount;
    } else if (schema.amount !== null) {
      targetAmount = schema.amount * activeStudentsCount;
    } else {
      // Sumbangan Sukarela: prorate targetTotal across applicable angkatan levels
      targetAmount = Math.round((schema.targetTotal || 0) / Math.max(1, levelCount));
    }

    const percentCollected =
      targetAmount > 0
        ? Math.min(100, Math.round((collectedAmount / targetAmount) * 1000) / 10)
        : collectedAmount > 0
          ? 100
          : 0;

    return {
      schemaId: schema.id,
      code: schema.code,
      name: schema.name,
      type: schema.type,
      amount: schema.amount,
      dueDay: schema.dueDay,
      periodLabel: schema.periodLabel,
      description: schema.description,
      targetAmount,
      collectedAmount,
      paidCount: paidStudentIds.size,
      activeStudentsCount: actualActiveStudentsCount,
      percentCollected,
    };
  });

  const totalTarget = schemaProgress.reduce((s, sp) => s + sp.targetAmount, 0);
  const overallPercentPaid =
    totalTarget > 0
      ? Math.min(100, Math.round((totalInflow / totalTarget) * 1000) / 10)
      : totalInflow > 0
        ? 100
        : 0;

  // Dynamic monthly target ("Jumlah Tujuan") per month based on applicable fee schemas
  const monthlyTargets: AngkatanMonthlyTarget[] = monthOrder.map((monthLabel) => {
    const monthName = monthLabel.split(' ')[0]?.toLowerCase() || '';
    const monthPayments = classPayments.filter((p) => {
      const pm = (p.periodMonth || '').toLowerCase();
      if (pm === monthLabel.toLowerCase()) return true;
      if (monthName && pm.includes(monthName)) return true;
      // Match non-routine payment paid in that month
      if (p.feeType !== 'Rutin Bulanan') {
        const dt = new Date(p.paidAt);
        if (!Number.isNaN(dt.getTime())) {
          const paidMonthLabel = `${ID_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`.toLowerCase();
          return paidMonthLabel === monthLabel.toLowerCase();
        }
      }
      return false;
    });

    const monthlyCollected = monthPayments.reduce((s, p) => s + p.amount, 0);

    // 1. Routine Monthly target: sum(amount * activeStudents) for all active Rutin Bulanan schemas
    const routineTarget = applicableSchemas
      .filter((f) => f.type === 'Rutin Bulanan' && f.amount !== null)
      .reduce((sum, f) => sum + (f.amount || 0) * activeStudentsCount, 0);

    // 2. Non-routine target active in this month (matches periodLabel or has activity in this month)
    const activeNonRoutineIdsInMonth = new Set(
      monthPayments.filter((p) => p.feeType !== 'Rutin Bulanan').map((p) => p.feeSchemaId)
    );
    const nonRoutineTarget = applicableSchemas
      .filter((f) => f.type !== 'Rutin Bulanan')
      .reduce((sum, f) => {
        const periodMatches =
          monthName && (f.periodLabel || '').toLowerCase().includes(monthName);
        if (!periodMatches && !activeNonRoutineIdsInMonth.has(f.id)) {
          return sum;
        }
        const levelCount =
          Array.isArray(f.angkatanLevels) && f.angkatanLevels.length > 0
            ? f.angkatanLevels.length
            : 6;
        if (f.amount !== null) {
          return sum + f.amount * activeStudentsCount;
        }
        return sum + Math.round((f.targetTotal || 0) / Math.max(1, levelCount));
      }, 0);

    const monthlyTarget = routineTarget + nonRoutineTarget;
    const monthlyPercent =
      monthlyTarget > 0
        ? Math.min(100, Math.round((monthlyCollected / monthlyTarget) * 1000) / 10)
        : monthlyCollected > 0
          ? 100
          : 0;

    return {
      monthLabel,
      routineTarget,
      nonRoutineTarget,
      monthlyTarget,
      monthlyCollected,
      monthlyPercent,
    };
  });

  // Sanitized Pemasukan & Pengeluaran Angkatan Ledger (input by adm / Ketua Angkatan)
  // Other students' personal names/phones are anonymized to protect family privacy,
  // while own student's payments are highlighted clearly.
  const ledger: AngkatanLedgerEntry[] = [];

  classPayments.forEach((p) => {
    const isOwn = Boolean(ownStudentId && p.studentId === ownStudentId);
    const payerLabel = isOwn
      ? `Ananda ${p.studentName} (${p.studentKelas})`
      : `Santri ${p.studentKelas}`;
    ledger.push({
      id: `in-${p.id}`,
      dateIso: p.paidAt,
      type: 'Pemasukan',
      title: `${p.feeName} — ${payerLabel}`,
      category: p.feeType,
      methodOrSource: p.method,
      recordedBy: p.verifiedBy || 'adm / Otomatis',
      status: p.status,
      amount: p.amount,
      periodMonth: p.periodMonth,
      isOwnStudent: isOwn,
    });
  });

  classExpenses.forEach((e) => {
    const scopeNote = e.requestedByLevel
      ? `Diajukan ${e.requestedBy}`
      : `Pengeluaran Bersama (${e.requestedBy})`;
    ledger.push({
      id: `out-${e.id}`,
      dateIso: e.approvedAt || e.date,
      type: 'Pengeluaran',
      title: `${e.title} (${e.vendor})`,
      category: e.category,
      methodOrSource: `RAB: ${e.rabTitle}`,
      recordedBy: `${scopeNote} · Disetujui ${e.approvedBy || 'adm'}`,
      status: e.status,
      amount: e.amount,
      receiptImageUrl: e.receiptImageUrl,
    });
  });

  ledger.sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());

  const defaultMonth =
    monthlyTargets.some((m) => m.monthLabel === currentMonthLabel)
      ? currentMonthLabel
      : monthlyTargets[monthlyTargets.length - 1]?.monthLabel || 'November 2026';

  return {
    kelasLevel,
    angkatanLabel: `Angkatan ${kelasLevel} (Kelas ${kelasLevel})`,
    activeStudentsCount: actualActiveStudentsCount,
    totalInflow,
    totalOutflow,
    currentBalance,
    totalTarget,
    overallPercentPaid,
    currentMonthLabel: defaultMonth,
    monthlyTargets,
    schemaProgress,
    ledger,
  };
}
