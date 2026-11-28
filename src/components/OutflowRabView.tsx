import { CheckCircle2, Eye, Plus, Receipt, Upload, X, XCircle } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { AppDatabase, RabItem, SessionUser } from '../types.ts';
import { formatDateID, formatDateTimeID, formatRupiah } from '../utils/formatters.ts';
import { ExportToolbar } from './ExportToolbar.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface OutflowRabViewProps {
  db: AppDatabase;
  sessionUser: SessionUser | null;
  onAddRab: (payload: Partial<RabItem>) => Promise<boolean>;
  onAddExpense: (payload: {
    rabItemId: string;
    title: string;
    amount: number;
    date: string;
    vendor: string;
    description: string;
    receiptImageUrl: string;
  }) => Promise<boolean>;
  onApproveExpense: (
    expenseId: string,
    decision: 'approve' | 'reject',
    meta?: { reason?: string; pembinaApprovedBy?: string }
  ) => Promise<boolean>;
  onRequestAuth: () => void;
}

export const OutflowRabView: React.FC<OutflowRabViewProps> = ({
  db,
  sessionUser,
  onAddRab,
  onAddExpense,
  onApproveExpense,
  onRequestAuth,
}) => {
  const [subTab, setSubTab] = useState<'expenses' | 'rab'>('expenses');
  const [rabModalOpen, setRabModalOpen] = useState(false);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Live-Typing Search + Partial/All Checklist Filter states
  const [expSearch, setExpSearch] = useState('');
  const [expSelectedIds, setExpSelectedIds] = useState<string[]>([]);
  const [rabSearch, setRabSearch] = useState('');
  const [rabSelectedIds, setRabSelectedIds] = useState<string[]>([]);

  const [rabForm, setRabForm] = useState({
    code: '',
    title: '',
    category: 'Wisuda / Haflah' as RabItem['category'],
    allocatedAmount: '2500000',
    period: 'TA 2026/2027',
    description: '',
  });

  const [expForm, setExpForm] = useState({
    rabItemId: db.rabItems[0]?.id || '',
    title: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    vendor: '',
    description: '',
    receiptImageUrl: '',
  });

  const [pembinaNote, setPembinaNote] = useState('Ust. Ahmad Syafii (Pembina)');

  const isAdmin = sessionUser?.role === 'admin';
  const isKetua = sessionUser?.role === 'ketua';
  const canRequestExpense = isAdmin || isKetua;

  const rabWithRealization = useMemo(() => {
    return db.rabItems.map((rab) => {
      const approvedSum = db.expenses
        .filter((e) => e.rabItemId === rab.id && e.status === 'Disetujui')
        .reduce((s, e) => s + e.amount, 0);
      const pendingSum = db.expenses
        .filter((e) => e.rabItemId === rab.id && e.status === 'Menunggu Persetujuan adm')
        .reduce((s, e) => s + e.amount, 0);
      const remaining = rab.allocatedAmount - approvedSum;
      const pct = rab.allocatedAmount > 0 ? Math.min(100, Math.round((approvedSum / rab.allocatedAmount) * 100)) : 0;
      return { ...rab, approvedSum, pendingSum, remaining, pct };
    });
  }, [db.rabItems, db.expenses]);

  const expFilterOptions = useMemo(
    () =>
      db.expenses.map((e) => ({
        id: e.id,
        label: e.title,
        sublabel: `${e.requestedBy} · ${e.rabTitle} · ${formatRupiah(e.amount)} · ${e.status}`,
      })),
    [db.expenses]
  );

  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return db.expenses.filter((e) => {
      if (expSelectedIds.length > 0 && !expSelectedIds.includes(e.id)) return false;
      if (!q) return true;
      return `${e.title} ${e.rabTitle} ${e.vendor} ${e.requestedBy} ${e.status} ${e.description}`
        .toLowerCase()
        .includes(q);
    });
  }, [db.expenses, expSearch, expSelectedIds]);

  const rabFilterOptions = useMemo(
    () =>
      rabWithRealization.map((r) => ({
        id: r.id,
        label: `${r.code} — ${r.title}`,
        sublabel: `${r.category} · Alokasi ${formatRupiah(r.allocatedAmount)} (${r.pct}%)`,
      })),
    [rabWithRealization]
  );

  const filteredRab = useMemo(() => {
    const q = rabSearch.trim().toLowerCase();
    return rabWithRealization.filter((r) => {
      if (rabSelectedIds.length > 0 && !rabSelectedIds.includes(r.id)) return false;
      if (!q) return true;
      return `${r.code} ${r.title} ${r.category} ${r.period} ${r.description}`.toLowerCase().includes(q);
    });
  }, [rabWithRealization, rabSearch, rabSelectedIds]);

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setExpForm((prev) => ({ ...prev, receiptImageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitRab = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onAddRab({
      ...rabForm,
      allocatedAmount: Number(rabForm.allocatedAmount) || 0,
    });
    setSaving(false);
    if (ok) {
      setRabModalOpen(false);
      setRabForm({
        code: '',
        title: '',
        category: 'Wisuda / Haflah',
        allocatedAmount: '2500000',
        period: 'TA 2026/2027',
        description: '',
      });
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.receiptImageUrl) return;
    setSaving(true);
    const ok = await onAddExpense({
      rabItemId: expForm.rabItemId,
      title: expForm.title,
      amount: Number(expForm.amount) || 0,
      date: expForm.date,
      vendor: expForm.vendor,
      description: expForm.description,
      receiptImageUrl: expForm.receiptImageUrl,
    });
    setSaving(false);
    if (ok) {
      setExpModalOpen(false);
      setExpForm({
        rabItemId: db.rabItems[0]?.id || '',
        title: '',
        amount: '',
        date: new Date().toISOString().slice(0, 10),
        vendor: '',
        description: '',
        receiptImageUrl: '',
      });
    }
  };

  const expensesExportOptions = useMemo(
    () => ({
      reportTitle: 'Laporan Pengajuan Pencairan & Pengeluaran Dana',
      subtitle: `${filteredExpenses.length} transaksi ditampilkan · Pengajuan oleh Ketua Angkatan 1–6 / adm, Persetujuan oleh adm`,
      fileNameBase: 'Laporan-Pengeluaran-Angkatan',
      headers: ['Tanggal', 'Uraian Pengeluaran', 'Diajukan Oleh', 'Pos RAB', 'Vendor', 'Status Persetujuan', 'Disetujui Oleh', 'Nominal'],
      rows: filteredExpenses.map((e) => [
        formatDateID(e.date),
        e.title,
        e.requestedBy,
        e.rabTitle,
        e.vendor,
        e.status,
        e.approvedBy || '-',
        formatRupiah(e.amount),
      ]),
      summaryLines: [
        {
          label: 'Total Pengeluaran Disetujui (Terfilter)',
          value: formatRupiah(filteredExpenses.filter((e) => e.status === 'Disetujui').reduce((s, e) => s + e.amount, 0)),
        },
        {
          label: 'Menunggu Persetujuan adm',
          value: `${filteredExpenses.filter((e) => e.status === 'Menunggu Persetujuan adm').length} pengajuan`,
        },
      ],
      landscape: true,
    }),
    [filteredExpenses]
  );

  const rabExportOptions = useMemo(
    () => ({
      reportTitle: 'Rencana Anggaran Biaya (RAB) & Realisasi Angkatan',
      subtitle: `Menampilkan ${filteredRab.length} pos anggaran`,
      fileNameBase: 'RAB-Angkatan-Trubus-Iman',
      headers: ['Kode', 'Pos Anggaran', 'Kategori', 'Alokasi RAB', 'Realisasi Disetujui', 'Sisa Anggaran', 'Serapan'],
      rows: filteredRab.map((r) => [
        r.code,
        r.title,
        r.category,
        formatRupiah(r.allocatedAmount),
        formatRupiah(r.approvedSum),
        formatRupiah(r.remaining),
        `${r.pct}%`,
      ]),
      summaryLines: [
        {
          label: 'Total Pagu RAB (Terfilter)',
          value: formatRupiah(filteredRab.reduce((s, r) => s + r.allocatedAmount, 0)),
        },
        {
          label: 'Total Realisasi Terpakai',
          value: formatRupiah(filteredRab.reduce((s, r) => s + r.approvedSum, 0)),
        },
      ],
      landscape: true,
    }),
    [filteredRab]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Pengajuan Pencairan Dana, RAB &amp; Persetujuan adm</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Ketua Angkatan 1–6 atau adm mengajukan pencairan beserta nota/bukti, dan <strong>adm</strong> menyetujui sebelum dana dicatat keluar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('expenses')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'expenses' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengeluaran &amp; Pencairan ({db.expenses.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('rab')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'rab' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rencana Anggaran / RAB ({db.rabItems.length})
            </button>
          </div>

          <ExportToolbar options={subTab === 'expenses' ? expensesExportOptions : rabExportOptions} compact />
        </div>
      </div>

      {subTab === 'expenses' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <SearchChecklistFilter
                placeholder="Ketik uraian, vendor, Ketua Angk., RAB..."
                searchQuery={expSearch}
                onSearchChange={setExpSearch}
                options={expFilterOptions}
                selectedIds={expSelectedIds}
                onSelectedIdsChange={setExpSelectedIds}
                filterButtonLabel="Filter Pengeluaran"
              />
              {isAdmin && (
                <div className="flex items-center gap-2 text-xs">
                  <label className="text-slate-500 whitespace-nowrap">Tembusan Pembina:</label>
                  <input
                    type="text"
                    value={pembinaNote}
                    onChange={(e) => setPembinaNote(e.target.value)}
                    className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
              )}
            </div>

            {canRequestExpense ? (
              <button
                type="button"
                onClick={() => setExpModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Ajukan Pencairan Dana + Nota</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestAuth}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Masuk Ketua Angkatan / adm
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Tanggal &amp; Uraian</th>
                  <th className="px-4 py-3 font-semibold">Pos RAB &amp; Vendor</th>
                  <th className="px-4 py-3 font-semibold">Bukti Nota</th>
                  <th className="px-4 py-3 font-semibold">Status &amp; Alur Approval</th>
                  <th className="px-4 py-3 font-semibold text-right">Nominal</th>
                  <th className="px-5 py-3 font-semibold text-right">Persetujuan adm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Tidak ada data pengajuan pencairan yang cocok dengan filter pencarian/ceklis.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{exp.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateID(exp.date)} · Diajukan oleh <strong className="text-slate-700">{exp.requestedBy}</strong>
                        </p>
                        {exp.description && (
                          <p className="mt-0.5 text-[11px] text-slate-600 max-w-xs">{exp.description}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{exp.rabTitle}</p>
                        <p className="text-[11px] text-slate-500">Vendor: {exp.vendor}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setReceiptPreview(exp.receiptImageUrl)}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat Nota Asli</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <p
                          className={`font-semibold ${
                            exp.status === 'Disetujui'
                              ? 'text-emerald-700'
                              : exp.status === 'Menunggu Persetujuan adm'
                                ? 'text-amber-700'
                                : 'text-red-600'
                          }`}
                        >
                          {exp.status}
                        </p>
                        {exp.approvedBy && (
                          <p className="text-[11px] text-slate-500">
                            {exp.approvedBy} · {exp.approvedAt ? formatDateTimeID(exp.approvedAt) : ''}
                          </p>
                        )}
                        {exp.pembinaApprovedBy && (
                          <p className="text-[11px] text-slate-500">Tembusan: {exp.pembinaApprovedBy}</p>
                        )}
                        {exp.rejectionReason && (
                          <p className="text-[11px] text-red-600">Catatan: {exp.rejectionReason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(exp.amount)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {exp.status === 'Menunggu Persetujuan adm' ? (
                          isAdmin ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onApproveExpense(exp.id, 'approve', {
                                    pembinaApprovedBy: pembinaNote.trim() || undefined,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-800 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Setujui</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onApproveExpense(exp.id, 'reject', {
                                    reason: 'Mohon lengkapi rincian nota vendor.',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Tolak</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-amber-700 font-medium">Menunggu adm</span>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">Selesai</span>
                        )}
                      </td>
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
              placeholder="Ketik kode, nama pos RAB, kategori..."
              searchQuery={rabSearch}
              onSearchChange={setRabSearch}
              options={rabFilterOptions}
              selectedIds={rabSelectedIds}
              onSelectedIdsChange={setRabSelectedIds}
              filterButtonLabel="Filter Pos RAB"
            />
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setRabModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Pos RAB</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500">Pengelolaan pos RAB khusus adm</span>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Kode &amp; Pos Anggaran</th>
                    <th className="px-4 py-3 font-semibold">Kategori</th>
                    <th className="px-4 py-3 font-semibold text-right">Alokasi RAB</th>
                    <th className="px-4 py-3 font-semibold text-right">Realisasi Disetujui</th>
                    <th className="px-4 py-3 font-semibold text-right">Sisa Anggaran</th>
                    <th className="px-5 py-3 font-semibold w-40">Serapan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRab.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                        Tidak ada pos RAB yang cocok dengan filter pencarian/ceklis.
                      </td>
                    </tr>
                  ) : (
                    filteredRab.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{r.title}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {r.code} · {r.period}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600 max-w-md">{r.description}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{r.category}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatRupiah(r.allocatedAmount)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-emerald-800 whitespace-nowrap">
                          {formatRupiah(r.approvedSum)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatRupiah(r.remaining)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-emerald-700" style={{ width: `${r.pct}%` }} />
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-slate-600">{r.pct}%</span>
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

      {/* Add RAB Modal (adm only) */}
      {rabModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">Tambah Pos Rencana Anggaran (RAB)</h3>
              <button
                type="button"
                onClick={() => setRabModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitRab} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Kode RAB</label>
                  <input
                    required
                    placeholder="RAB-2026-06"
                    value={rabForm.code}
                    onChange={(e) => setRabForm({ ...rabForm, code: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Kategori</label>
                  <select
                    value={rabForm.category}
                    onChange={(e) => setRabForm({ ...rabForm, category: e.target.value as RabItem['category'] })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Wisuda / Haflah">Wisuda / Haflah</option>
                    <option value="Kenang-kenangan">Kenang-kenangan</option>
                    <option value="Buku Tahunan">Buku Tahunan</option>
                    <option value="Dana Sosial">Dana Sosial</option>
                    <option value="Operasional">Operasional</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nama Pos Anggaran</label>
                <input
                  required
                  value={rabForm.title}
                  onChange={(e) => setRabForm({ ...rabForm, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Alokasi Anggaran (Rp)</label>
                  <input
                    type="number"
                    required
                    min={10000}
                    value={rabForm.allocatedAmount}
                    onChange={(e) => setRabForm({ ...rabForm, allocatedAmount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Periode</label>
                  <input
                    required
                    value={rabForm.period}
                    onChange={(e) => setRabForm({ ...rabForm, period: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Rincian Penggunaan Dana</label>
                <textarea
                  rows={3}
                  value={rabForm.description}
                  onChange={(e) => setRabForm({ ...rabForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRabModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan RAB'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Expense Proposal Modal (Ketua Angkatan 1-6 & adm) */}
      {expModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-emerald-800" />
                <h3 className="text-base font-bold text-slate-900">
                  Ajukan Pencairan Dana ({sessionUser?.name})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExpModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitExpense} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Pos RAB Sumber Dana</label>
                <select
                  value={expForm.rabItemId}
                  onChange={(e) => setExpForm({ ...expForm, rabItemId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {db.rabItems.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Uraian Pengajuan Pencairan</label>
                <input
                  required
                  placeholder="Mis. Pengajuan konsumsi rapat kelas / DP buku tahunan"
                  value={expForm.title}
                  onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={expForm.amount}
                    onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Tanggal Nota</label>
                  <input
                    type="date"
                    required
                    value={expForm.date}
                    onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Toko / Vendor</label>
                  <input
                    required
                    value={expForm.vendor}
                    onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Catatan Audit</label>
                <textarea
                  rows={2}
                  value={expForm.description}
                  onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Foto Nota / Struk / Proposal Belanja Asli (Wajib untuk Audit)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-slate-600 hover:border-emerald-700 hover:text-emerald-800">
                  <Upload className="h-4 w-4" />
                  <span>
                    {expForm.receiptImageUrl ? 'Foto nota terlampir (klik untuk ganti)' : 'Unggah foto nota belanja (PNG/JPG)'}
                  </span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleReceiptUpload} className="hidden" />
                </label>
                {expForm.receiptImageUrl && (
                  <img
                    src={expForm.receiptImageUrl}
                    alt="Pratinjau nota belanja"
                    className="mt-2 h-28 w-auto rounded-lg border border-slate-200 object-contain"
                  />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExpModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || !expForm.receiptImageUrl}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Mengajukan...' : 'Kirim ke adm untuk Persetujuan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Lightbox */}
      {receiptPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setReceiptPreview(null)}
        >
          <div className="max-w-lg rounded-xl bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-xs font-bold text-slate-900">Bukti Nota / Struk Belanja Asli</span>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <img
              src={receiptPreview}
              alt="Nota Belanja Pengeluaran"
              referrerPolicy="no-referrer"
              className="mt-3 max-h-[70vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
