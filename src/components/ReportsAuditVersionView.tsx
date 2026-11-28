import { Cloud, GitBranch, History, Plus, RefreshCw, Shield, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { AppDatabase, SessionUser, SyncConfig, VersionChangeItem } from '../types.ts';
import { formatDateID, formatDateTimeID, formatRupiah } from '../utils/formatters.ts';
import { ExportToolbar } from './ExportToolbar.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface ReportsAuditVersionViewProps {
  db: AppDatabase;
  sessionUser: SessionUser | null;
  appMode: 'online' | 'offline';
  syncing: boolean;
  onPublishVersion: (payload: {
    type: 'Major' | 'Minor' | 'Patch';
    title: string;
    changes: VersionChangeItem[];
  }) => Promise<boolean>;
  onSaveSyncConfig: (cfg: Partial<SyncConfig>) => Promise<boolean>;
  onRunOnlineSync: () => Promise<void>;
  onUpdateKetuaPin: (newPin: string) => Promise<boolean>;
  onRequestAuth: () => void;
}

export const ReportsAuditVersionView: React.FC<ReportsAuditVersionViewProps> = ({
  db,
  sessionUser,
  appMode,
  syncing,
  onPublishVersion,
  onSaveSyncConfig,
  onRunOnlineSync,
  onUpdateKetuaPin,
  onRequestAuth,
}) => {
  const [subTab, setSubTab] = useState<'cashflow' | 'audit' | 'versions' | 'sync'>('cashflow');
  const [flowFilter, setFlowFilter] = useState<'Semua' | 'Masuk' | 'Keluar'>('Semua');
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Live-Typing Search + Partial/All Checklist Filter states
  const [cfSearch, setCfSearch] = useState('');
  const [cfSelectedIds, setCfSelectedIds] = useState<string[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSelectedIds, setAuditSelectedIds] = useState<string[]>([]);
  const [verSearch, setVerSearch] = useState('');
  const [verSelectedIds, setVerSelectedIds] = useState<string[]>([]);

  // New version form
  const [verType, setVerType] = useState<'Major' | 'Minor' | 'Patch'>('Patch');
  const [verTitle, setVerTitle] = useState('');
  const [verKind, setVerKind] = useState<VersionChangeItem['kind']>('Penambahan');
  const [verDetailsText, setVerDetailsText] = useState('');

  // GitHub Sync config form
  const [syncForm, setSyncForm] = useState({
    repoOwner: db.syncConfig.repoOwner,
    repoName: db.syncConfig.repoName,
    branch: db.syncConfig.branch,
    manifestPath: db.syncConfig.manifestPath,
    apkReleaseUrl: db.syncConfig.apkReleaseUrl,
  });
  const [ketuaNewPin, setKetuaNewPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState('');

  const isAdmin = sessionUser?.role === 'admin';

  // Unified chronological Cash Flow rows
  const allCashflowRows = useMemo(() => {
    const items: {
      id: string;
      dateIso: string;
      displayDate: string;
      type: 'Masuk' | 'Keluar';
      category: string;
      description: string;
      reference: string;
      amount: number;
    }[] = [];

    db.payments
      .filter((p) => p.status === 'Lunas')
      .forEach((p) => {
        items.push({
          id: p.id,
          dateIso: p.paidAt,
          displayDate: formatDateTimeID(p.paidAt),
          type: 'Masuk',
          category: p.feeType,
          description: `${p.feeName} — ${p.studentName} (${p.studentNis} · Kls ${p.studentKelasLevel})`,
          reference: `${p.method} · ${p.receiptNumber}`,
          amount: p.amount,
        });
      });

    db.expenses
      .filter((e) => e.status === 'Disetujui')
      .forEach((e) => {
        items.push({
          id: e.id,
          dateIso: e.approvedAt || e.date,
          displayDate: formatDateID(e.date),
          type: 'Keluar',
          category: e.category,
          description: `${e.title} — Vendor: ${e.vendor} (${e.requestedBy})`,
          reference: `Disetujui ${e.approvedBy || 'adm'}`,
          amount: e.amount,
        });
      });

    items.sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());
    return items;
  }, [db.payments, db.expenses]);

  const cfFilterOptions = useMemo(
    () =>
      allCashflowRows.map((r) => ({
        id: r.id,
        label: r.description,
        sublabel: `${r.type} · ${r.displayDate} · ${formatRupiah(r.amount)}`,
      })),
    [allCashflowRows]
  );

  const cashflowRows = useMemo(() => {
    const q = cfSearch.trim().toLowerCase();
    return allCashflowRows.filter((i) => {
      if (flowFilter !== 'Semua' && i.type !== flowFilter) return false;
      if (cfSelectedIds.length > 0 && !cfSelectedIds.includes(i.id)) return false;
      if (!q) return true;
      return `${i.displayDate} ${i.type} ${i.category} ${i.description} ${i.reference}`.toLowerCase().includes(q);
    });
  }, [allCashflowRows, flowFilter, cfSearch, cfSelectedIds]);

  const auditFilterOptions = useMemo(
    () =>
      db.auditLogs.map((a) => ({
        id: a.id,
        label: `${a.action} — ${a.actorName}`,
        sublabel: `${a.actorRole} · ${a.summary.slice(0, 75)}`,
      })),
    [db.auditLogs]
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return db.auditLogs.filter((a) => {
      if (auditSelectedIds.length > 0 && !auditSelectedIds.includes(a.id)) return false;
      if (!q) return true;
      return `${a.actorName} ${a.actorRole} ${a.action} ${a.entityType} ${a.summary}`.toLowerCase().includes(q);
    });
  }, [db.auditLogs, auditSearch, auditSelectedIds]);

  const versionFilterOptions = useMemo(
    () =>
      db.versions.map((v) => ({
        id: v.id,
        label: `${v.version} — ${v.title}`,
        sublabel: `${v.type} · ${formatDateID(v.releaseDate)} · ${v.source}`,
      })),
    [db.versions]
  );

  const filteredVersions = useMemo(() => {
    const q = verSearch.trim().toLowerCase();
    return db.versions.filter((v) => {
      if (verSelectedIds.length > 0 && !verSelectedIds.includes(v.id)) return false;
      if (!q) return true;
      const details = v.changes.map((c) => `${c.kind} ${c.detail}`).join(' ');
      return `${v.version} ${v.title} ${v.type} ${v.source} ${v.author} ${details}`.toLowerCase().includes(q);
    });
  }, [db.versions, verSearch, verSelectedIds]);

  const totalMasuk = useMemo(
    () => cashflowRows.filter((r) => r.type === 'Masuk').reduce((s, r) => s + r.amount, 0),
    [cashflowRows]
  );
  const totalKeluar = useMemo(
    () => cashflowRows.filter((r) => r.type === 'Keluar').reduce((s, r) => s + r.amount, 0),
    [cashflowRows]
  );

  const cashflowExport = useMemo(
    () => ({
      reportTitle: 'Laporan Arus Kas (Cash Flow) Pertanggungjawaban Angkatan',
      subtitle: `Filter: ${flowFilter} · Total ${cashflowRows.length} transaksi terverifikasi`,
      fileNameBase: 'Laporan-Cash-Flow-Lengkap',
      headers: ['Tanggal', 'Arus', 'Kategori', 'Uraian Transaksi', 'Referensi / Verifikasi', 'Masuk', 'Keluar'],
      rows: cashflowRows.map((r) => [
        r.displayDate,
        r.type,
        r.category,
        r.description,
        r.reference,
        r.type === 'Masuk' ? formatRupiah(r.amount) : '-',
        r.type === 'Keluar' ? formatRupiah(r.amount) : '-',
      ]),
      summaryLines: [
        { label: 'Total Pemasukan Terverifikasi (Terfilter)', value: formatRupiah(totalMasuk) },
        { label: 'Total Pengeluaran Disetujui adm (Terfilter)', value: formatRupiah(totalKeluar) },
        { label: 'Selisih / Saldo Kas', value: formatRupiah(totalMasuk - totalKeluar) },
      ],
      landscape: true,
    }),
    [cashflowRows, flowFilter, totalMasuk, totalKeluar]
  );

  const auditExport = useMemo(
    () => ({
      reportTitle: 'Laporan Log Aktivitas Sistem (Audit Trail)',
      subtitle: `Menampilkan ${filteredAuditLogs.length} rekaman aktivitas sistem`,
      fileNameBase: 'Audit-Trail-Iuran-Angkatan',
      headers: ['Waktu', 'Aktor', 'Peran', 'Kode Aksi', 'Entitas', 'Ringkasan Perubahan'],
      rows: filteredAuditLogs.map((a) => [
        formatDateTimeID(a.timestamp),
        a.actorName,
        a.actorRole,
        a.action,
        a.entityType,
        a.summary,
      ]),
      landscape: true,
    }),
    [filteredAuditLogs]
  );

  const versionsExport = useMemo(() => {
    const rows: (string | number)[][] = [];
    filteredVersions.forEach((v) => {
      v.changes.forEach((c) => {
        rows.push([v.version, formatDateID(v.releaseDate), v.type, v.source, v.title, c.kind, c.detail]);
      });
    });
    return {
      reportTitle: 'Catatan Riwayat Versi & Pembaruan Aplikasi (Changelog)',
      subtitle: `Versi Berjalan Saat Ini: ${db.syncConfig.currentAppVersion} · ${filteredVersions.length} rilis ditampilkan`,
      fileNameBase: 'Riwayat-Versi-Aplikasi',
      headers: ['Versi', 'Tanggal Rilis', 'Tipe', 'Sumber', 'Judul Rilis', 'Kategori', 'Detail Perubahan'],
      rows,
      landscape: true,
    };
  }, [filteredVersions, db.syncConfig.currentAppVersion]);

  const handlePublishVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = verDetailsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!verTitle.trim() || lines.length === 0) return;

    setSaving(true);
    const ok = await onPublishVersion({
      type: verType,
      title: verTitle.trim(),
      changes: lines.map((detail) => ({ kind: verKind, detail })),
    });
    setSaving(false);
    if (ok) {
      setVersionModalOpen(false);
      setVerTitle('');
      setVerDetailsText('');
    }
  };

  const handleSaveSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSaveSyncConfig(syncForm);
    setSaving(false);
  };

  const handlePinUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ketuaNewPin.trim().length < 4) return;
    setSaving(true);
    const ok = await onUpdateKetuaPin(ketuaNewPin.trim());
    setSaving(false);
    if (ok) {
      setKetuaNewPin('');
      setPinSavedMsg('PIN Ketua Angkatan 1–6 berhasil diperbarui.');
      setTimeout(() => setPinSavedMsg(''), 3000);
    }
  };

  const currentExport =
    subTab === 'cashflow' ? cashflowExport : subTab === 'audit' ? auditExport : versionsExport;

  const githubManifestSample = `{
  "version": "v1.4.0",
  "releaseTitle": "Pembaruan Data Santri Kelas 1-6 & Info Haflah",
  "apkReleaseUrl": "https://github.com/${syncForm.repoOwner}/${syncForm.repoName}/releases/latest/download/iuran-angkatan.apk",
  "changes": [
    { "kind": "Penambahan", "detail": "Penambahan data santri baru hasil sinkronisasi pusat." },
    { "kind": "Perubahan", "detail": "Pembaruan jadwal pengumuman resmi Haflah Akhirussanah." }
  ],
  "students": [],
  "announcements": [
    {
      "title": "Jadwal Resmi Haflah Akhirussanah 2027",
      "category": "Info Pusat GitHub",
      "content": "Informasi resmi dari pengurus pusat Pondok Pesantren Trubus Iman.",
      "author": "adm Pusat GitHub",
      "date": "2026-12-01"
    }
  ]
}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Laporan Arus Kas, Audit Trail, Versi &amp; GitHub Sync</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Akuntabilitas pelaporan PDF/Excel berkop Trubus Iman, jejak audit sistem, otomasi versi, dan sinkronisasi GitHub
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('cashflow')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'cashflow' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arus Kas
            </button>
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'audit' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Audit Trail ({db.auditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('versions')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'versions' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Versi ({db.syncConfig.currentAppVersion})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('sync')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'sync' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              GitHub Sync &amp; Mode
            </button>
          </div>
          {subTab !== 'sync' && <ExportToolbar options={currentExport} compact />}
        </div>
      </div>

      {/* SUBTAB 1: CASH FLOW */}
      {subTab === 'cashflow' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <SearchChecklistFilter
                placeholder="Ketik uraian, santri, BSI, vendor..."
                searchQuery={cfSearch}
                onSearchChange={setCfSearch}
                options={cfFilterOptions}
                selectedIds={cfSelectedIds}
                onSelectedIdsChange={setCfSelectedIds}
                filterButtonLabel="Filter Arus Kas"
              />
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                {(['Semua', 'Masuk', 'Keluar'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFlowFilter(f)}
                    className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                      flowFilter === f ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span>
                Masuk: <strong className="font-mono tabular-nums text-emerald-800">{formatRupiah(totalMasuk)}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Keluar: <strong className="font-mono tabular-nums text-slate-900">{formatRupiah(totalKeluar)}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Saldo:{' '}
                <strong className="font-mono tabular-nums text-slate-950">{formatRupiah(totalMasuk - totalKeluar)}</strong>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Arus</th>
                  <th className="px-4 py-3 font-semibold">Uraian Transaksi</th>
                  <th className="px-4 py-3 font-semibold">Referensi</th>
                  <th className="px-5 py-3 font-semibold text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cashflowRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                      Tidak ada transaksi arus kas yang cocok dengan filter pencarian/ceklis.
                    </td>
                  </tr>
                ) : (
                  cashflowRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {row.displayDate}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${row.type === 'Masuk' ? 'text-emerald-700' : 'text-slate-700'}`}
                        >
                          {row.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{row.description}</p>
                        <p className="text-[11px] text-slate-500">{row.category}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{row.reference}</td>
                      <td
                        className={`px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          row.type === 'Masuk' ? 'text-emerald-800' : 'text-slate-900'
                        }`}
                      >
                        {row.type === 'Masuk' ? '+' : '-'} {formatRupiah(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: AUDIT TRAIL */}
      {subTab === 'audit' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Log Aktivitas Permanen (Audit Trail)</h2>
              <p className="text-xs text-slate-500">
                Merekam seluruh aktivitas adm, Ketua Angkatan 1–6, Wali Santri, dan sinkronisasi sistem
              </p>
            </div>
            <SearchChecklistFilter
              placeholder="Ketik aktor, kode aksi, ringkasan..."
              searchQuery={auditSearch}
              onSearchChange={setAuditSearch}
              options={auditFilterOptions}
              selectedIds={auditSelectedIds}
              onSelectedIdsChange={setAuditSelectedIds}
              filterButtonLabel="Filter Audit"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Aktor &amp; Peran</th>
                  <th className="px-4 py-3 font-semibold">Aksi</th>
                  <th className="px-5 py-3 font-semibold">Ringkasan Aktivitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                      Tidak ada log aktivitas yang cocok dengan filter pencarian/ceklis.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatDateTimeID(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{log.actorName}</p>
                        <p className="text-[11px] text-slate-500">{log.actorRole}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] font-medium text-emerald-800 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-5 py-3 text-slate-700">{log.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: AUTOMATED APP VERSIONING & CHANGELOG */}
      {subTab === 'versions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <SearchChecklistFilter
                placeholder="Ketik versi, judul rilis, detail perubahan..."
                searchQuery={verSearch}
                onSearchChange={setVerSearch}
                options={versionFilterOptions}
                selectedIds={verSelectedIds}
                onSelectedIdsChange={setVerSelectedIds}
                filterButtonLabel="Filter Versi"
              />
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <History className="h-4 w-4 text-emerald-800" />
                <span>
                  Versi aktif: <strong className="font-mono text-slate-900">{db.syncConfig.currentAppVersion}</strong>
                </span>
              </div>
            </div>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Catat Rilis Versi Otomatis</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestAuth}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Masuk adm untuk mencatat rilis baru
              </button>
            )}
          </div>

          <div className="space-y-4">
            {filteredVersions.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                Tidak ada catatan versi yang cocok dengan filter pencarian/ceklis.
              </div>
            ) : (
              filteredVersions.map((ver) => (
                <div key={ver.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono text-sm font-bold text-emerald-800">{ver.version}</span>
                        <span>·</span>
                        <span>{ver.type}</span>
                        <span>·</span>
                        <span>{formatDateID(ver.releaseDate)}</span>
                        <span>·</span>
                        <span>{ver.source}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-slate-900">{ver.title}</h3>
                    </div>
                    <span className="text-xs text-slate-500">Oleh: {ver.author}</span>
                  </div>

                  <ul className="mt-3 space-y-2 text-xs text-slate-700">
                    {ver.changes.map((c, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span
                          className={`font-semibold shrink-0 w-24 ${
                            c.kind === 'Penambahan'
                              ? 'text-emerald-700'
                              : c.kind === 'Keamanan'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {c.kind}
                        </span>
                        <span className="text-slate-700 leading-relaxed">{c.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: DUAL MODE & GITHUB SYNC SETTINGS */}
      {subTab === 'sync' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-emerald-800" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Konfigurasi Sinkronisasi GitHub (Mode Online)</h2>
                  <p className="text-xs text-slate-500">
                    Status saat ini: <strong className="text-slate-800">{appMode === 'offline' ? 'Mode Offline (IndexedDB Perangkat)' : 'Mode Online (Tersambung)'}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={syncing}
                onClick={onRunOnlineSync}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {syncing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                <span>{syncing ? 'Menyinkronkan...' : 'Sinkron GitHub Sekarang'}</span>
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Status Sinkronisasi Terakhir</p>
              <p className="mt-0.5">{db.syncConfig.lastSyncStatus}</p>
              {db.syncConfig.lastSyncedAt && (
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                  Terakhir: {formatDateTimeID(db.syncConfig.lastSyncedAt)}
                </p>
              )}
            </div>

            <form onSubmit={handleSaveSync} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">GitHub Owner / Organisasi</label>
                  <input
                    disabled={!isAdmin}
                    value={syncForm.repoOwner}
                    onChange={(e) => setSyncForm({ ...syncForm, repoOwner: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Nama Repository</label>
                  <input
                    disabled={!isAdmin}
                    value={syncForm.repoName}
                    onChange={(e) => setSyncForm({ ...syncForm, repoName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">Branch</label>
                  <input
                    disabled={!isAdmin}
                    value={syncForm.branch}
                    onChange={(e) => setSyncForm({ ...syncForm, branch: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Path Berkas Manifest JSON</label>
                  <input
                    disabled={!isAdmin}
                    value={syncForm.manifestPath}
                    onChange={(e) => setSyncForm({ ...syncForm, manifestPath: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">
                  URL Berkas .apk GitHub Releases (Opsional — untuk tombol Unduh APK Dasbor)
                </label>
                <input
                  disabled={!isAdmin}
                  placeholder="https://github.com/owner/repo/releases/latest/download/iuran-angkatan.apk"
                  value={syncForm.apkReleaseUrl}
                  onChange={(e) => setSyncForm({ ...syncForm, apkReleaseUrl: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                />
              </div>

              {isAdmin && (
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Konfigurasi GitHub'}
                  </button>
                </div>
              )}
            </form>

            {isAdmin && (
              <form onSubmit={handlePinUpdate} className="pt-5 border-t border-slate-200 space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-800" />
                  <h3 className="font-bold text-slate-900">Kelola PIN Ketua Angkatan 1–6</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    minLength={4}
                    placeholder="Masukkan PIN Ketua Angkatan baru (min. 4 karakter)"
                    value={ketuaNewPin}
                    onChange={(e) => setKetuaNewPin(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                  <button
                    type="submit"
                    disabled={saving || ketuaNewPin.trim().length < 4}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Perbarui PIN Ketua
                  </button>
                </div>
                {pinSavedMsg && <p className="font-medium text-emerald-700">{pinSavedMsg}</p>}
              </form>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-5">
            <h3 className="text-sm font-bold text-slate-900">Struktur Berkas GitHub Pusat</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Letakkan berkas <code className="font-mono text-emerald-800">{syncForm.manifestPath}</code> di repositori GitHub Anda. Saat wali santri atau pengurus menekan tombol <strong>Online · Sinkron GitHub</strong>, aplikasi otomatis menarik pembaruan data santri, pengumuman pusat, dan mencatat versi terbaru ke Changelog.
            </p>
            <pre className="max-h-80 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] text-emerald-200 leading-relaxed">
              {githubManifestSample}
            </pre>
          </div>
        </div>
      )}

      {/* New Version Release Modal */}
      {versionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">Catat Rilis Versi Otomatis</h3>
              <button
                type="button"
                onClick={() => setVersionModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePublishVersion} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Kenaikan Versi Otomatis</label>
                  <select
                    value={verType}
                    onChange={(e) => setVerType(e.target.value as 'Major' | 'Minor' | 'Patch')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Patch">Patch (Perbaikan Kecil)</option>
                    <option value="Minor">Minor (Fitur Baru)</option>
                    <option value="Major">Major (Pembaruan Besar)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Kategori Perubahan</label>
                  <select
                    value={verKind}
                    onChange={(e) => setVerKind(e.target.value as VersionChangeItem['kind'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Penambahan">Penambahan</option>
                    <option value="Perubahan">Perubahan</option>
                    <option value="Perbaikan">Perbaikan</option>
                    <option value="Keamanan">Keamanan</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul Rilis</label>
                <input
                  required
                  placeholder="Mis. Penambahan Pos Dana Rihlah & Optimasi Cetak PDF"
                  value={verTitle}
                  onChange={(e) => setVerTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">
                  Daftar Detail Perubahan (1 baris per poin)
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Contoh:&#10;Menambahkan kolom filter asrama pada ekspor Excel&#10;Memperbaiki format tanggal pada kuitansi digital"
                  value={verDetailsText}
                  onChange={(e) => setVerDetailsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVersionModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  {saving ? 'Mencatat...' : 'Simpan & Naikkan Versi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
