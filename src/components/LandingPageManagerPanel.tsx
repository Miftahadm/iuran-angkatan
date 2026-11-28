import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Image as ImageIcon,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  DEFAULT_APP_SETTINGS,
  LANDING_ADART_IMAGE,
  LANDING_HERO_IMAGE,
} from '../data/seedData.ts';
import type {
  AdArtChapter,
  AppSettings,
  LandingPageContent,
  LandingPillar,
} from '../types.ts';

interface LandingPageManagerPanelProps {
  appSettings: AppSettings;
  onSaveAppSettings: (settings: Partial<AppSettings>) => Promise<boolean>;
}

type ManagerSection = 'media' | 'texts' | 'adart';

export const LandingPageManagerPanel: React.FC<LandingPageManagerPanelProps> = ({
  appSettings,
  onSaveAppSettings,
}) => {
  const [section, setSection] = useState<ManagerSection>('media');
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Editable copy of landingContent
  const [contentForm, setContentForm] = useState<LandingPageContent>(
    () => appSettings.landingContent || structuredClone(DEFAULT_APP_SETTINGS.landingContent)
  );
  const [adArtIntro, setAdArtIntro] = useState(appSettings.adArtIntro);
  const [chapters, setChapters] = useState<AdArtChapter[]>(appSettings.adArtChapters || []);

  // AD/ART chapter modal state
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapterIdx, setEditingChapterIdx] = useState<number | null>(null);
  const [chapterForm, setChapterForm] = useState<{ bab: string; title: string; points: string[] }>({
    bab: '',
    title: '',
    points: [''],
  });

  // Inline confirmation states (avoid window.confirm in iframe)
  const [confirmDeleteBabIdx, setConfirmDeleteBabIdx] = useState<number | null>(null);
  const [confirmResetLanding, setConfirmResetLanding] = useState(false);
  const [confirmResetAdArt, setConfirmResetAdArt] = useState(false);

  useEffect(() => {
    setContentForm(appSettings.landingContent || structuredClone(DEFAULT_APP_SETTINGS.landingContent));
    setAdArtIntro(appSettings.adArtIntro);
    setChapters(appSettings.adArtChapters || []);
  }, [appSettings]);

  const handleImageUpload = (
    field: 'heroImageUrl' | 'tujuanImageUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setUploadError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('Format gambar harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Ukuran gambar maksimal 2MB agar Landing Page tetap cepat dimuat.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setContentForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveLandingContent = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    await onSaveAppSettings({ landingContent: contentForm });
    setSaving(false);
  };

  const handleResetLandingDefaults = async () => {
    const defaults = structuredClone(DEFAULT_APP_SETTINGS.landingContent);
    setContentForm(defaults);
    setConfirmResetLanding(false);
    setSaving(true);
    await onSaveAppSettings({ landingContent: defaults });
    setSaving(false);
  };

  // Pillar helpers
  const updatePillar = (idx: number, field: keyof LandingPillar, value: string) => {
    setContentForm((prev) => {
      const nextPillars = prev.pillars.map((p, i) => (i === idx ? { ...p, [field]: value } : p));
      return { ...prev, pillars: nextPillars };
    });
  };

  const addPillar = () => {
    if (contentForm.pillars.length >= 10) return;
    const nextNum = String(contentForm.pillars.length + 1).padStart(2, '0');
    setContentForm((prev) => ({
      ...prev,
      pillars: [
        ...prev.pillars,
        {
          code: `${nextNum}. PILAR BARU`,
          title: '',
          description: '',
        },
      ],
    }));
  };

  const removePillar = (idx: number) => {
    if (contentForm.pillars.length <= 1) return;
    setContentForm((prev) => ({
      ...prev,
      pillars: prev.pillars.filter((_, i) => i !== idx),
    }));
  };

  // AD/ART CRUD helpers
  const handleSaveAdArtIntro = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSaveAppSettings({ adArtIntro });
    setSaving(false);
  };

  const openAddChapter = () => {
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const nextLabel = `BAB ${roman[chapters.length] || chapters.length + 1}`;
    setEditingChapterIdx(null);
    setChapterForm({ bab: nextLabel, title: '', points: [''] });
    setChapterModalOpen(true);
  };

  const openEditChapter = (idx: number) => {
    const ch = chapters[idx];
    if (!ch) return;
    setEditingChapterIdx(idx);
    setChapterForm({
      bab: ch.bab,
      title: ch.title,
      points: ch.points.length > 0 ? [...ch.points] : [''],
    });
    setChapterModalOpen(true);
  };

  const submitChapterModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPoints = chapterForm.points.map((p) => p.trim()).filter(Boolean);
    if (!chapterForm.bab.trim() || !chapterForm.title.trim() || cleanedPoints.length === 0) return;

    const nextChapter: AdArtChapter = {
      bab: chapterForm.bab.trim(),
      title: chapterForm.title.trim(),
      points: cleanedPoints,
    };

    const nextList =
      editingChapterIdx !== null
        ? chapters.map((ch, i) => (i === editingChapterIdx ? nextChapter : ch))
        : [...chapters, nextChapter];

    setSaving(true);
    const ok = await onSaveAppSettings({ adArtIntro, adArtChapters: nextList });
    setSaving(false);
    if (ok) {
      setChapters(nextList);
      setChapterModalOpen(false);
      setEditingChapterIdx(null);
    }
  };

  const handleDeleteChapter = async (idx: number) => {
    const nextList = chapters.filter((_, i) => i !== idx);
    setSaving(true);
    const ok = await onSaveAppSettings({ adArtChapters: nextList });
    setSaving(false);
    if (ok) {
      setChapters(nextList);
      setConfirmDeleteBabIdx(null);
    }
  };

  const handleMoveChapter = async (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= chapters.length) return;
    const nextList = [...chapters];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(target, 0, moved);
    setSaving(true);
    const ok = await onSaveAppSettings({ adArtChapters: nextList });
    setSaving(false);
    if (ok) setChapters(nextList);
  };

  const handleResetAdArtDefaults = async () => {
    const defIntro = DEFAULT_APP_SETTINGS.adArtIntro;
    const defChapters = structuredClone(DEFAULT_APP_SETTINGS.adArtChapters);
    setConfirmResetAdArt(false);
    setSaving(true);
    const ok = await onSaveAppSettings({ adArtIntro: defIntro, adArtChapters: defChapters });
    setSaving(false);
    if (ok) {
      setAdArtIntro(defIntro);
      setChapters(defChapters);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation within Landing Page & AD/ART Manager */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSection('media')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              section === 'media'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Gambar &amp; Deskripsi Visual</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('texts')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              section === 'texts'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            <span>Teks Landing Page &amp; Pilar</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('adart')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              section === 'adart'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Kelola AD/ART ({chapters.length} BAB)</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Seluruh perubahan langsung tampil pada halaman depan (Landing Page) sebelum masuk peran.
        </p>
      </div>

      {/* SECTION 1: GAMBAR & DESKRIPSI VISUAL LANDING PAGE */}
      {section === 'media' && (
        <form onSubmit={handleSaveLandingContent} className="space-y-6">
          {uploadError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {uploadError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Hero Image Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">1. Gambar Utama (Hero Landing Page)</h2>
                <p className="mt-0.5 text-slate-500">
                  Tampil di sisi kanan bagian atas halaman depan beserta label dan deskripsi singkatnya.
                </p>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-16/10">
                <img
                  src={contentForm.heroImageUrl || LANDING_HERO_IMAGE}
                  alt="Pratinjau Gambar Utama Landing Page"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-4 text-white">
                  <p className="text-[11px] font-medium text-emerald-200">
                    {contentForm.heroImageCaption || 'Label gambar utama'}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold leading-snug">
                    {contentForm.heroImageDescription || 'Deskripsi singkat di atas gambar utama'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-emerald-700 bg-emerald-50/50 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Unggah Gambar Hero (PNG/JPG/WEBP, maks 2MB)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleImageUpload('heroImageUrl', e)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setContentForm((prev) => ({ ...prev, heroImageUrl: LANDING_HERO_IMAGE }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Gambar Default</span>
                </button>
              </div>

              <div>
                <label className="block font-medium text-slate-700">Label Atas Gambar Hero</label>
                <input
                  required
                  value={contentForm.heroImageCaption}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, heroImageCaption: e.target.value }))
                  }
                  placeholder="Mis. Santri-Santriwati Pondok Pesantren Trubus Iman"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700">Deskripsi Gambar Hero</label>
                <textarea
                  required
                  rows={2}
                  value={contentForm.heroImageDescription}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, heroImageDescription: e.target.value }))
                  }
                  placeholder="Keterangan singkat yang tampil di bagian bawah gambar utama..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Tujuan / AD/ART Image Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">2. Gambar Bagian Tujuan &amp; Pembukuan</h2>
                <p className="mt-0.5 text-slate-500">
                  Tampil di sisi kiri bagian Landasan &amp; Tujuan beserta keterangan di bawah gambar.
                </p>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={contentForm.tujuanImageUrl || LANDING_ADART_IMAGE}
                  alt="Pratinjau Gambar Tujuan"
                  className="aspect-16/10 w-full object-cover"
                />
                <div className="border-t border-slate-200 bg-white px-3.5 py-2.5 text-[11px] text-slate-600">
                  {contentForm.tujuanImageCaption || 'Deskripsi/keterangan gambar bagian tujuan'}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-emerald-700 bg-emerald-50/50 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Unggah Gambar Tujuan (PNG/JPG/WEBP, maks 2MB)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleImageUpload('tujuanImageUrl', e)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setContentForm((prev) => ({ ...prev, tujuanImageUrl: LANDING_ADART_IMAGE }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Gambar Default</span>
                </button>
              </div>

              <div>
                <label className="block font-medium text-slate-700">Deskripsi / Keterangan Gambar Tujuan</label>
                <textarea
                  required
                  rows={3}
                  value={contentForm.tujuanImageCaption}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, tujuanImageCaption: e.target.value }))
                  }
                  placeholder="Keterangan singkat yang menjelaskan foto kegiatan atau pembukuan..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <span className="text-xs text-slate-500">
              Klik simpan untuk memperbarui gambar dan deskripsi pada Landing Page.
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Gambar & Deskripsi Visual'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 2: TEKS LANDING PAGE & PILAR TUJUAN */}
      {section === 'texts' && (
        <form onSubmit={handleSaveLandingContent} className="space-y-6 text-xs">
          {/* Hero Texts */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Teks Utama (Hero Section)</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700">Label Atas (Eyebrow)</label>
                <input
                  required
                  value={contentForm.heroEyebrow}
                  onChange={(e) => setContentForm((prev) => ({ ...prev, heroEyebrow: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul Utama Landing Page</label>
                <input
                  required
                  value={contentForm.heroTitle}
                  onChange={(e) => setContentForm((prev) => ({ ...prev, heroTitle: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700">Paragraf Deskripsi Utama</label>
              <textarea
                required
                rows={3}
                value={contentForm.heroDescription}
                onChange={(e) => setContentForm((prev) => ({ ...prev, heroDescription: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          {/* Tujuan & Pilar */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Bagian Tujuan &amp; Pilar Pengelolaan</h2>
                <p className="mt-0.5 text-slate-500">
                  Atur judul, pengantar, serta daftar pilar utama yang ditampilkan di Landing Page.
                </p>
              </div>
              <button
                type="button"
                onClick={addPillar}
                disabled={contentForm.pillars.length >= 10}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50/60 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100/70 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Pilar</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700">Label Bagian Tujuan</label>
                <input
                  required
                  value={contentForm.tujuanEyebrow}
                  onChange={(e) => setContentForm((prev) => ({ ...prev, tujuanEyebrow: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul Bagian Tujuan</label>
                <input
                  required
                  value={contentForm.tujuanTitle}
                  onChange={(e) => setContentForm((prev) => ({ ...prev, tujuanTitle: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700">Deskripsi Pengantar Tujuan</label>
              <textarea
                required
                rows={2}
                value={contentForm.tujuanDescription}
                onChange={(e) => setContentForm((prev) => ({ ...prev, tujuanDescription: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              {contentForm.pillars.map((pillar, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-emerald-800">Pilar #{idx + 1}</span>
                    {contentForm.pillars.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePillar(idx)}
                        className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus Pilar</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block font-medium text-slate-700">Kode / Label Pilar</label>
                      <input
                        required
                        value={pillar.code}
                        onChange={(e) => updatePillar(idx, 'code', e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-slate-700">Judul Pilar</label>
                      <input
                        required
                        value={pillar.title}
                        onChange={(e) => updatePillar(idx, 'title', e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">Penjelasan Pilar</label>
                    <textarea
                      required
                      rows={2}
                      value={pillar.description}
                      onChange={(e) => updatePillar(idx, 'description', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 leading-relaxed text-slate-900"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Payment Banner & Roles Texts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Teks Banner Rekening Resmi</h2>
              <div>
                <label className="block font-medium text-slate-700">Label Atas</label>
                <input
                  required
                  value={contentForm.paymentBannerEyebrow}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, paymentBannerEyebrow: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul Banner</label>
                <input
                  required
                  value={contentForm.paymentBannerTitle}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, paymentBannerTitle: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Deskripsi Penyetoran</label>
                <textarea
                  required
                  rows={3}
                  value={contentForm.paymentBannerDescription}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, paymentBannerDescription: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Teks Bagian Pemilihan Peran</h2>
              <div>
                <label className="block font-medium text-slate-700">Label Atas</label>
                <input
                  required
                  value={contentForm.rolesEyebrow}
                  onChange={(e) => setContentForm((prev) => ({ ...prev, rolesEyebrow: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Judul Bagian Peran</label>
                <input
                  required
                  value={contentForm.rolesTitle}
                  onChange={(e) => setContentForm((prev) => ({ ...prev, rolesTitle: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Deskripsi Pengantar Peran</label>
                <textarea
                  required
                  rows={3}
                  value={contentForm.rolesDescription}
                  onChange={(e) =>
                    setContentForm((prev) => ({ ...prev, rolesDescription: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div>
              {confirmResetLanding ? (
                <div className="inline-flex items-center gap-2">
                  <span className="font-medium text-red-700">Kembalikan semua teks &amp; gambar ke default?</span>
                  <button
                    type="button"
                    onClick={handleResetLandingDefaults}
                    className="rounded-md bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    Ya, Reset Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetLanding(false)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-slate-600 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetLanding(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Teks &amp; Gambar Default</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Semua Teks & Pilar'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 3: KELOLA ANGGARAN DASAR & ANGGARAN RUMAH TANGGA (AD/ART) */}
      {section === 'adart' && (
        <div className="space-y-6 text-xs">
          {/* AD/ART Intro Editor */}
          <form onSubmit={handleSaveAdArtIntro} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Pengantar AD/ART pada Landing Page</h2>
                <p className="mt-0.5 text-slate-500">
                  Paragraf pembuka sebelum daftar BAB Anggaran Dasar &amp; Anggaran Rumah Tangga.
                </p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengantar'}</span>
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={adArtIntro}
              onChange={(e) => setAdArtIntro(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
            />
          </form>

          {/* AD/ART Chapters List & CRUD */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Daftar BAB Anggaran Dasar &amp; Anggaran Rumah Tangga ({chapters.length} BAB)
                </h2>
                <p className="mt-0.5 text-slate-500">
                  Tambah, edit isi pasal/poin, ubah urutan, atau hapus BAB AD/ART yang tampil di Landing Page.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {confirmResetAdArt ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
                    <span className="font-medium text-red-700">Reset AD/ART ke standar?</span>
                    <button
                      type="button"
                      onClick={handleResetAdArtDefaults}
                      className="font-bold text-red-700 hover:underline cursor-pointer"
                    >
                      Ya
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAdArt(false)}
                      className="text-slate-600 hover:underline cursor-pointer"
                    >
                      Batal
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAdArt(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Default AD/ART</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={openAddChapter}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah BAB AD/ART</span>
                </button>
              </div>
            </div>

            {chapters.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                Belum ada BAB AD/ART. Klik <strong>Tambah BAB AD/ART</strong> untuk menambahkan pasal baru.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {chapters.map((ch, idx) => (
                  <div key={`${ch.bab}-${idx}`} className="p-5 space-y-3 hover:bg-slate-50/50">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[11px] font-bold text-emerald-800">{ch.bab}</p>
                        <h3 className="text-sm font-bold text-slate-900">{ch.title}</h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0 || saving}
                          onClick={() => handleMoveChapter(idx, -1)}
                          title="Pindah ke atas"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-white disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === chapters.length - 1 || saving}
                          onClick={() => handleMoveChapter(idx, 1)}
                          title="Pindah ke bawah"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-white disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditChapter(idx)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteBabIdx === idx ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDeleteChapter(idx)}
                              className="font-bold text-red-700 hover:underline cursor-pointer"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBabIdx(null)}
                              className="text-slate-600 hover:underline cursor-pointer"
                            >
                              Batal
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBabIdx(idx)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <ol className="space-y-1.5 pl-1">
                      {ch.points.map((pt, pIdx) => (
                        <li key={pIdx} className="flex gap-2.5 text-slate-600 leading-relaxed">
                          <span className="font-mono font-semibold text-emerald-800 shrink-0">
                            {pIdx + 1}.
                          </span>
                          <span className="whitespace-pre-line">{pt}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit BAB AD/ART */}
      {chapterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-800" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingChapterIdx !== null ? 'Edit BAB AD/ART' : 'Tambah BAB AD/ART Baru'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChapterModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitChapterModal} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block font-medium text-slate-700">Nomor / Label BAB</label>
                  <input
                    required
                    value={chapterForm.bab}
                    onChange={(e) => setChapterForm((prev) => ({ ...prev, bab: e.target.value }))}
                    placeholder="Mis. BAB VI"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700">Judul BAB</label>
                  <input
                    required
                    value={chapterForm.title}
                    onChange={(e) => setChapterForm((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="Mis. Ketentuan Tambahan & Perubahan AD/ART"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-medium text-slate-700">
                    Daftar Poin / Pasal ({chapterForm.points.length})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setChapterForm((prev) => ({ ...prev, points: [...prev.points, ''] }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-700 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Tambah Poin / Pasal</span>
                  </button>
                </div>

                {chapterForm.points.map((pt, pIdx) => (
                  <div key={pIdx} className="flex items-start gap-2">
                    <span className="mt-2.5 w-6 text-center font-mono font-bold text-emerald-800 shrink-0">
                      {pIdx + 1}.
                    </span>
                    <textarea
                      required
                      rows={2}
                      value={pt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setChapterForm((prev) => ({
                          ...prev,
                          points: prev.points.map((item, i) => (i === pIdx ? val : item)),
                        }));
                      }}
                      placeholder={`Isi poin atau pasal ke-${pIdx + 1}...`}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                    {chapterForm.points.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setChapterForm((prev) => ({
                            ...prev,
                            points: prev.points.filter((_, i) => i !== pIdx),
                          }))
                        }
                        title="Hapus poin ini"
                        className="mt-1.5 rounded-md p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setChapterModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Menyimpan...' : editingChapterIdx !== null ? 'Simpan Perubahan BAB' : 'Tambahkan BAB'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
