import { Check, Megaphone, Pencil, Plus, Trash2, Vote, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { Announcement, AppDatabase, Poll, SessionUser } from '../types.ts';
import { formatDateID } from '../utils/formatters.ts';
import { ExportToolbar } from './ExportToolbar.tsx';
import { SearchChecklistFilter } from './SearchChecklistFilter.tsx';

interface CommunicationViewProps {
  db: AppDatabase;
  sessionUser: SessionUser | null;
  onSaveAnnouncement: (
    payload: {
      title: string;
      category: Announcement['category'];
      content: string;
      pinned?: boolean;
    },
    editingId?: string
  ) => Promise<boolean>;
  onDeleteAnnouncement: (id: string) => Promise<boolean>;
  onSavePoll: (
    payload: {
      title: string;
      description: string;
      deadline: string;
      options: string[];
      status?: 'Dibuka' | 'Ditutup';
    },
    editingId?: string
  ) => Promise<boolean>;
  onDeletePoll: (id: string) => Promise<boolean>;
  onVotePoll: (pollId: string, optionId: string) => Promise<boolean>;
  onTogglePollStatus: (pollId: string) => Promise<boolean>;
  onRequestAuth: () => void;
}

export const CommunicationView: React.FC<CommunicationViewProps> = ({
  db,
  sessionUser,
  onSaveAnnouncement,
  onDeleteAnnouncement,
  onSavePoll,
  onDeletePoll,
  onVotePoll,
  onTogglePollStatus,
  onRequestAuth,
}) => {
  const [subTab, setSubTab] = useState<'announcements' | 'polls'>('announcements');
  const [annModal, setAnnModal] = useState(false);
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [pollModal, setPollModal] = useState(false);
  const [editingPoll, setEditingPoll] = useState<Poll | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Live-Typing Search + Partial/All Checklist Filter states
  const [annSearch, setAnnSearch] = useState('');
  const [annSelectedIds, setAnnSelectedIds] = useState<string[]>([]);
  const [pollSearch, setPollSearch] = useState('');
  const [pollSelectedIds, setPollSelectedIds] = useState<string[]>([]);

  const [annForm, setAnnForm] = useState({
    title: '',
    category: 'Notulensi Rapat' as Announcement['category'],
    content: '',
    pinned: false,
  });

  const [pollForm, setPollForm] = useState({
    title: '',
    description: '',
    deadline: '2026-12-20',
    option1: '',
    option2: '',
    option3: '',
    status: 'Dibuka' as 'Dibuka' | 'Ditutup',
  });

  // Strict RBAC: Only adm manages announcements & polls; Wali Santri & adm can vote
  const isAdmin = sessionUser?.role === 'admin';
  const isKetua = sessionUser?.role === 'ketua';
  const canVoteRole = sessionUser?.role === 'wali' || sessionUser?.role === 'admin';
  const voterKey = sessionUser
    ? sessionUser.nis || `${sessionUser.role}:${sessionUser.name}`
    : '';

  const annFilterOptions = useMemo(
    () =>
      db.announcements.map((a) => ({
        id: a.id,
        label: a.title,
        sublabel: `${a.category} · ${formatDateID(a.date)} · ${a.source}`,
      })),
    [db.announcements]
  );

  const filteredAnnouncements = useMemo(() => {
    const q = annSearch.trim().toLowerCase();
    return db.announcements.filter((a) => {
      if (annSelectedIds.length > 0 && !annSelectedIds.includes(a.id)) return false;
      if (!q) return true;
      return `${a.title} ${a.category} ${a.content} ${a.author} ${a.source}`.toLowerCase().includes(q);
    });
  }, [db.announcements, annSearch, annSelectedIds]);

  const pollFilterOptions = useMemo(
    () =>
      db.polls.map((p) => ({
        id: p.id,
        label: p.title,
        sublabel: `${p.status} · Batas ${formatDateID(p.deadline)} · ${p.options.reduce((s, o) => s + o.votes, 0)} suara`,
      })),
    [db.polls]
  );

  const filteredPolls = useMemo(() => {
    const q = pollSearch.trim().toLowerCase();
    return db.polls.filter((p) => {
      if (pollSelectedIds.length > 0 && !pollSelectedIds.includes(p.id)) return false;
      if (!q) return true;
      const optLabels = p.options.map((o) => o.label).join(' ');
      return `${p.title} ${p.description} ${p.status} ${optLabels}`.toLowerCase().includes(q);
    });
  }, [db.polls, pollSearch, pollSelectedIds]);

  const openCreateAnn = () => {
    setEditingAnn(null);
    setAnnForm({ title: '', category: 'Notulensi Rapat', content: '', pinned: false });
    setAnnModal(true);
  };

  const openEditAnn = (ann: Announcement) => {
    setEditingAnn(ann);
    setAnnForm({
      title: ann.title,
      category: ann.category,
      content: ann.content,
      pinned: Boolean(ann.pinned),
    });
    setAnnModal(true);
  };

  const submitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSaveAnnouncement(annForm, editingAnn?.id);
    setSaving(false);
    if (ok) {
      setAnnModal(false);
      setEditingAnn(null);
      setAnnForm({ title: '', category: 'Notulensi Rapat', content: '', pinned: false });
    }
  };

  const openCreatePoll = () => {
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
    setPollModal(true);
  };

  const openEditPoll = (poll: Poll) => {
    setEditingPoll(poll);
    setPollForm({
      title: poll.title,
      description: poll.description,
      deadline: poll.deadline,
      option1: poll.options[0]?.label || '',
      option2: poll.options[1]?.label || '',
      option3: poll.options[2]?.label || '',
      status: poll.status,
    });
    setPollModal(true);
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
    if (ok) {
      setPollModal(false);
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
    }
  };

  const announcementsExport = useMemo(
    () => ({
      reportTitle: 'Arsip Papan Pengumuman & Berita Acara Komite',
      subtitle: `Menampilkan ${filteredAnnouncements.length} berita acara & info pusat GitHub`,
      fileNameBase: 'Berita-Acara-Pengumuman',
      headers: ['Tanggal', 'Kategori', 'Sumber', 'Judul', 'Penulis', 'Ringkasan Isi'],
      rows: filteredAnnouncements.map((a) => [
        formatDateID(a.date),
        a.category,
        a.source,
        a.title,
        a.author,
        a.content.slice(0, 140),
      ]),
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    }),
    [filteredAnnouncements, db.appSettings]
  );

  const pollsExport = useMemo(() => {
    const rows: (string | number)[][] = [];
    filteredPolls.forEach((p) => {
      const totalVotes = p.options.reduce((s, o) => s + o.votes, 0);
      p.options.forEach((o) => {
        const pct = totalVotes > 0 ? `${Math.round((o.votes / totalVotes) * 100)}%` : '0%';
        rows.push([p.title, p.status, formatDateID(p.deadline), o.label, o.votes, pct]);
      });
    });
    return {
      reportTitle: 'Berita Acara Hasil Voting & Jajak Pendapat Wali Santri',
      subtitle: `Menampilkan ${filteredPolls.length} agenda voting`,
      fileNameBase: 'Hasil-Voting-Angkatan',
      headers: ['Agenda Voting', 'Status', 'Batas Waktu', 'Pilihan Opsi', 'Jumlah Suara', 'Persentase'],
      rows,
      landscape: true,
      appName: db.appSettings?.appName,
      institutionName: db.appSettings?.institutionName,
      logoUrl: db.appSettings?.logoUrl,
    };
  }, [filteredPolls, db.appSettings]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Komunikasi, Berita Acara &amp; Voting Partisipasi</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Notulensi rapat, dokumentasi kegiatan, info pusat GitHub, serta jajak pendapat resmi Wali Santri
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('announcements')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'announcements' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengumuman &amp; Berita Acara ({db.announcements.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('polls')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                subTab === 'polls' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Voting / Jajak Pendapat ({db.polls.length})
            </button>
          </div>
          <ExportToolbar options={subTab === 'announcements' ? announcementsExport : pollsExport} compact />
        </div>
      </div>

      {subTab === 'announcements' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <SearchChecklistFilter
              placeholder="Ketik judul, kategori, isi berita acara..."
              searchQuery={annSearch}
              onSearchChange={setAnnSearch}
              options={annFilterOptions}
              selectedIds={annSelectedIds}
              onSelectedIdsChange={setAnnSelectedIds}
              filterButtonLabel="Filter Pengumuman"
            />
            {isAdmin ? (
              <button
                type="button"
                onClick={openCreateAnn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Terbitkan Berita Acara</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500">Penerbitan berita acara dikelola adm</span>
            )}
          </div>

          {filteredAnnouncements.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Tidak ada pengumuman yang cocok dengan pencarian/ceklis.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {filteredAnnouncements.map((ann) => (
                <article key={ann.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                  {ann.imageUrl && (
                    <div className="h-44 w-full overflow-hidden bg-slate-100">
                      <img
                        src={ann.imageUrl}
                        alt={ann.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-emerald-800">{ann.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateID(ann.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ann.source}</span>
                        </div>
                        {isAdmin && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditAnn(ann)}
                              className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            {confirmDeleteId === ann.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteAnnouncement(ann.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="font-semibold text-red-600 hover:underline cursor-pointer"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-slate-500 hover:underline cursor-pointer"
                                >
                                  Batal
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(ann.id)}
                                className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900 leading-snug">{ann.title}</h2>
                      <p className="mt-2 text-xs text-slate-600 leading-relaxed whitespace-pre-line">{ann.content}</p>
                    </div>
                    <p className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                      Diterbitkan oleh: <strong className="text-slate-700">{ann.author}</strong>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <SearchChecklistFilter
              placeholder="Ketik judul voting, opsi, atau status..."
              searchQuery={pollSearch}
              onSearchChange={setPollSearch}
              options={pollFilterOptions}
              selectedIds={pollSelectedIds}
              onSelectedIdsChange={setPollSelectedIds}
              filterButtonLabel="Filter Voting"
            />
            {isAdmin ? (
              <button
                type="button"
                onClick={openCreatePoll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Buat Voting Baru</span>
              </button>
            ) : !sessionUser ? (
              <button
                type="button"
                onClick={onRequestAuth}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Masuk sebagai Wali Santri untuk ikut Voting
              </button>
            ) : isKetua ? (
              <span className="text-xs text-slate-500">
                Hak suara voting dibuka khusus untuk Wali Santri &amp; adm
              </span>
            ) : null}
          </div>

          {filteredPolls.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Tidak ada agenda voting yang cocok dengan pencarian/ceklis.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {filteredPolls.map((poll) => {
                const totalVotes = poll.options.reduce((s, o) => s + o.votes, 0);
                const alreadyVoted = Boolean(voterKey && poll.votedIdentifiers.includes(voterKey));

                return (
                  <div key={poll.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className={`font-semibold ${poll.status === 'Dibuka' ? 'text-emerald-700' : 'text-slate-500'}`}>
                            {poll.status}
                          </span>
                          <span>·</span>
                          <span>Batas {formatDateID(poll.deadline)}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{totalVotes} suara</span>
                        </div>
                        <h3 className="mt-1 text-base font-bold text-slate-900">{poll.title}</h3>
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">{poll.description}</p>
                      </div>
                      {isAdmin && (
                        <div className="flex flex-col items-end gap-1.5 shrink-0 text-xs">
                          <button
                            type="button"
                            onClick={() => onTogglePollStatus(poll.id)}
                            className="font-semibold text-slate-600 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                          >
                            {poll.status === 'Dibuka' ? 'Tutup Voting' : 'Buka Kembali'}
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditPoll(poll)}
                              className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            {confirmDeleteId === poll.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeletePoll(poll.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="font-semibold text-red-600 hover:underline cursor-pointer"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-slate-500 hover:underline cursor-pointer"
                                >
                                  Batal
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(poll.id)}
                                className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {poll.options.map((opt) => {
                        const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                        const canVoteNow = poll.status === 'Dibuka' && !alreadyVoted && (!sessionUser || canVoteRole);

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!canVoteNow}
                            onClick={() => {
                              if (!sessionUser) {
                                onRequestAuth();
                                return;
                              }
                              if (!canVoteRole) return;
                              onVotePoll(poll.id, opt.id);
                            }}
                            className={`w-full rounded-lg border p-3 text-left transition-colors ${
                              canVoteNow
                                ? 'border-slate-200 hover:border-emerald-700 hover:bg-emerald-50/40 cursor-pointer'
                                : 'border-slate-200 bg-slate-50/60 cursor-default'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-900">{opt.label}</span>
                              <span className="font-mono font-semibold tabular-nums text-emerald-800 shrink-0">
                                {opt.votes} ({pct}%)
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>Dibuat oleh {poll.createdBy}</span>
                      {alreadyVoted ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          <span>Suara Anda sudah tercatat</span>
                        </span>
                      ) : isKetua ? (
                        <span className="text-slate-400">Hanya pantau (Khusus Wali Santri &amp; adm)</span>
                      ) : poll.status === 'Dibuka' ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Vote className="h-3.5 w-3.5" />
                          <span>Klik pilihan di atas untuk memberikan suara</span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Announcement Modal (adm only) */}
      {annModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-emerald-800" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingAnn ? 'Edit Pengumuman / Berita Acara' : 'Terbitkan Pengumuman / Berita Acara'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAnnModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAnnouncement} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Kategori</label>
                <select
                  value={annForm.category}
                  onChange={(e) => setAnnForm({ ...annForm, category: e.target.value as Announcement['category'] })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="Notulensi Rapat">Notulensi Rapat</option>
                  <option value="Dokumentasi Kegiatan">Dokumentasi Kegiatan</option>
                  <option value="Kebijakan">Kebijakan Komite</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul Berita Acara</label>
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAnnModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editingAnn ? 'Simpan Perubahan' : 'Terbitkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Poll Modal (adm only) */}
      {pollModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingPoll ? 'Edit Voting / Jajak Pendapat' : 'Buat Voting / Jajak Pendapat'}
              </h3>
              <button
                type="button"
                onClick={() => setPollModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitPoll} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Judul Jajak Pendapat</label>
                <input
                  required
                  value={pollForm.title}
                  onChange={(e) => setPollForm({ ...pollForm, title: e.target.value })}
                  placeholder="Mis. Penentuan Tanggal Haflah Akhirussanah"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Keterangan Singkat</label>
                <textarea
                  rows={2}
                  value={pollForm.description}
                  onChange={(e) => setPollForm({ ...pollForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">Batas Waktu Voting</label>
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
                <button
                  type="button"
                  onClick={() => setPollModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editingPoll ? 'Simpan Perubahan' : 'Buka Voting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
