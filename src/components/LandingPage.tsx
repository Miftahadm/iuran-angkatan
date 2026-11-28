import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  LogIn,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import React, { useState } from 'react';
import { DEFAULT_APP_SETTINGS, LANDING_ADART_IMAGE, LANDING_HERO_IMAGE } from '../data/seedData.ts';
import type { PublicLandingData, UserRole } from '../types.ts';

interface LandingPageProps {
  landing: PublicLandingData;
  onOpenAuth: (initialRole?: UserRole) => void;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstallPwa: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  landing,
  onOpenAuth,
  isInstallable,
  isInstalled,
  onInstallPwa,
}) => {
  const { appSettings, totals, currentAppVersion } = landing;
  const content = appSettings.landingContent || DEFAULT_APP_SETTINGS.landingContent;
  const chapters = appSettings.adArtChapters || [];
  const pillars = content.pillars?.length ? content.pillars : DEFAULT_APP_SETTINGS.landingContent.pillars;

  const [activeBabIndex, setActiveBabIndex] = useState(0);
  const [copiedBsi, setCopiedBsi] = useState(false);

  const safeBabIndex = chapters.length > 0 ? Math.min(activeBabIndex, chapters.length - 1) : 0;
  const activeChapter = chapters[safeBabIndex] || null;

  const handleCopyBsi = () => {
    navigator.clipboard?.writeText(appSettings.bsiAccount);
    setCopiedBsi(true);
    setTimeout(() => setCopiedBsi(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#FAFBF9] text-slate-900">
      {/* 3-Zone Top Bar Contract: [Brand + Logo] — [4 anchor links] — [1 primary CTA] */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#FAFBF9]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a href="#beranda" className="flex items-center gap-3 min-w-0 shrink-0">
            <img
              src={appSettings.logoUrl || '/logo-trubus-iman.png'}
              alt={`Logo ${appSettings.institutionName}`}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shrink-0"
            />
            <span className="text-sm font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              {appSettings.appName}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-600">
            <a href="#tujuan" className="hover:text-emerald-800 transition-colors whitespace-nowrap">
              Tujuan &amp; Pilar
            </a>
            <a href="#ad-art" className="hover:text-emerald-800 transition-colors whitespace-nowrap">
              AD/ART
            </a>
            <a href="#pembayaran" className="hover:text-emerald-800 transition-colors whitespace-nowrap">
              Rekening Resmi
            </a>
            <a href="#peran" className="hover:text-emerald-800 transition-colors whitespace-nowrap">
              Peran Akses
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install App</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('admin')}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Masuk Aplikasi</span>
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section id="beranda" className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wider text-emerald-800 uppercase">
                {content.heroEyebrow}
              </p>
              <h1
                className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                {content.heroTitle}
              </h1>
              <p className="mt-5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl whitespace-pre-line">
                {content.heroDescription}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('wali')}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
                >
                  <span>Masuk Sesuai Peran Akses</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#ad-art"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Pelajari AD/ART</span>
                </a>
              </div>

              <p className="mt-5 text-xs text-slate-500">
                Menu pengelolaan, kartu kontrol pribadi, dan data santri baru terbuka setelah Anda memilih peran masuk (adm, Ketua Angkatan 1–6, atau Wali Santri).
              </p>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 min-h-[280px]">
                <img
                  src={content.heroImageUrl || LANDING_HERO_IMAGE}
                  alt={content.heroImageCaption || `Lingkungan ${appSettings.institutionName}`}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6 text-white">
                  <p className="text-xs font-medium text-emerald-200">
                    {content.heroImageCaption || appSettings.appSubtitle}
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-snug">
                    {content.heroImageDescription}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Grounded Institutional Summary Band */}
          <div className="mt-12 grid grid-cols-2 gap-4 border-t border-slate-200 pt-8 lg:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Cakupan Angkatan</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                Kelas 1 – 6
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{totals.activeStudentsCount} santri aktif terdaftar</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Rekening Pondok Resmi</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-800">
                {appSettings.bsiAccount}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Bank Syariah Indonesia (BSI)</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Pemisahan Hak Akses</p>
              <p className="mt-1 text-xl font-bold text-slate-900">3 Peran Terpisah</p>
              <p className="mt-0.5 text-xs text-slate-500">adm · Ketua Angk. 1–6 · Wali Santri</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Mode &amp; Versi Sistem</p>
              <p className="mt-1 text-xl font-bold font-mono text-slate-900">{currentAppVersion}</p>
              <p className="mt-0.5 text-xs text-slate-500">Offline IndexedDB &amp; Online Sync</p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Tujuan & Pilar Pengelolaan (Asymmetric Editorial Split) */}
      <section id="tujuan" className="border-b border-slate-200/80 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5 space-y-5">
              <div>
                <p className="text-xs font-semibold tracking-wider text-emerald-800 uppercase">
                  {content.tujuanEyebrow}
                </p>
                <h2
                  className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  {content.tujuanTitle}
                </h2>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {content.tujuanDescription}
                </p>
              </div>
              <figure className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <img
                  src={content.tujuanImageUrl || LANDING_ADART_IMAGE}
                  alt={content.tujuanImageCaption || 'Pembukuan dan musyawarah pengelolaan dana angkatan'}
                  className="aspect-4/3 w-full object-cover"
                />
                {content.tujuanImageCaption && (
                  <figcaption className="border-t border-slate-100 px-4 py-3 text-xs text-slate-600 leading-relaxed">
                    {content.tujuanImageCaption}
                  </figcaption>
                )}
              </figure>
            </div>

            <div className="lg:col-span-7 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {pillars.map((pillar, idx) => (
                <div key={`${pillar.code}-${idx}`} className="p-6 sm:p-7">
                  <p className="text-xs font-mono font-semibold text-emerald-800 uppercase">{pillar.code}</p>
                  <h3 className="mt-1.5 text-lg font-bold text-slate-900">{pillar.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: AD/ART Iuran Angkatan Interactive Chapter Reader */}
      <section id="ad-art" className="border-b border-slate-200/80 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-wider text-emerald-800 uppercase">
              Pedoman Resmi Pengelolaan
            </p>
            <h2
              className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Anggaran Dasar &amp; Anggaran Rumah Tangga (AD/ART)
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {appSettings.adArtIntro}
            </p>
          </div>

          {chapters.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-slate-200 bg-[#FAFBF9] p-8 text-center text-sm text-slate-500">
              Belum ada BAB AD/ART yang dipublikasikan. Pengelola aplikasi (adm) dapat menambahkannya melalui menu Pengaturan Aplikasi.
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Chapter List */}
              <div className="lg:col-span-4 space-y-2">
                {chapters.map((ch, idx) => {
                  const isActive = idx === safeBabIndex;
                  return (
                    <button
                      key={`${ch.bab}-${idx}`}
                      type="button"
                      onClick={() => setActiveBabIndex(idx)}
                      className={`w-full rounded-xl border px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-emerald-800 bg-emerald-800 text-white'
                          : 'border-slate-200 bg-[#FAFBF9] text-slate-700 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <p className={`text-[11px] font-mono font-semibold ${isActive ? 'text-emerald-200' : 'text-emerald-800'}`}>
                        {ch.bab}
                      </p>
                      <p className="mt-0.5 text-sm font-bold">{ch.title}</p>
                    </button>
                  );
                })}
              </div>

              {/* Active Chapter Content */}
              <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-[#FAFBF9] p-6 sm:p-8">
                {activeChapter && (
                  <>
                    <p className="text-xs font-mono font-semibold text-emerald-800">{activeChapter.bab}</p>
                    <h3 className="mt-1 text-xl font-bold text-slate-900">{activeChapter.title}</h3>
                    <ol className="mt-6 space-y-4">
                      {activeChapter.points.map((pt, i) => (
                        <li key={i} className="flex gap-3.5 text-sm text-slate-700 leading-relaxed">
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-200 bg-white font-mono text-xs font-bold text-emerald-800">
                            {i + 1}
                          </span>
                          <span className="whitespace-pre-line">{pt}</span>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Rekening Resmi Pondok & Mekanisme Pembayaran */}
      <section id="pembayaran" className="border-b border-slate-200/80 py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-900 p-6 sm:p-8 text-white">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold tracking-wider text-emerald-200 uppercase">
                  {content.paymentBannerEyebrow}
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight">
                  {content.paymentBannerTitle}
                </h2>
                <p className="mt-2.5 text-sm text-emerald-100/90 leading-relaxed whitespace-pre-line">
                  {content.paymentBannerDescription}
                </p>
              </div>
              <div className="lg:col-span-5 rounded-xl bg-white p-5 text-slate-900">
                <p className="text-xs text-slate-500">Bank Syariah Indonesia (BSI)</p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="text-2xl font-extrabold font-mono tracking-wider text-emerald-900">
                    {appSettings.bsiAccount}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyBsi}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedBsi ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedBsi ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <p className="mt-2 text-xs font-medium text-slate-700">{appSettings.bsiAccountName}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: 3 Role Entry Cards (Direct Auth Gateway) */}
      <section id="peran" className="bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-emerald-800 uppercase">
              {content.rolesEyebrow}
            </p>
            <h2
              className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              {content.rolesTitle}
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {content.rolesDescription}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Role 1: adm */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#FAFBF9] p-6">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-200 bg-white text-emerald-800">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">adm (Pengelola Aplikasi)</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  Membuka seluruh data dan dasbor global atau filter per angkatan (Kelas 1–6). Dilengkapi menu <strong>Pengaturan Aplikasi</strong> untuk memperbarui logo &amp; nama aplikasi, mengelola Landing Page &amp; AD/ART, menetapkan PIN Ketua Angkatan 1–6, impor Excel data santri + template, skema iuran per angkatan, serta kelola berita acara &amp; voting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('admin')}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 transition-colors hover:border-emerald-800 hover:bg-emerald-800 hover:text-white cursor-pointer"
              >
                <span>Masuk sebagai adm</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Role 2: Ketua Angkatan 1-6 */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#FAFBF9] p-6">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-200 bg-white text-emerald-800">
                  <UserCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">Ketua Angkatan (Kelas 1–6)</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  Hanya mengakses daftar anggota santri dan dasbor kelasnya sendiri (Kelas 1, 2, 3, 4, 5, atau 6), menu Penerimaan Dana BSI {appSettings.bsiAccount} / tunai &amp; Kartu Kontrol kelas, serta Pengajuan Pencairan Dana dan pantauan RAB.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('ketua')}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 transition-colors hover:border-emerald-800 hover:bg-emerald-800 hover:text-white cursor-pointer"
              >
                <span>Masuk sebagai Ketua Angkatan</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Role 3: Wali Santri */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-300 bg-white text-emerald-800">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">Wali Santri</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  Setelah memilih nama santrinya, hanya membuka informasi milik santri tersebut: ringkasan pribadi, Kartu Kontrol Digital, upload bukti transfer ke BSI {appSettings.bsiAccount} (atau konfirmasi tunai ke Ketua Angkatan), unduh kuitansi resmi, berita acara, dan ikut Voting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('wali')}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 cursor-pointer"
              >
                <span>Masuk sebagai Wali Santri</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-slate-200 bg-[#FAFBF9] py-8 text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img
              src={appSettings.logoUrl || '/logo-trubus-iman.png'}
              alt={`Logo ${appSettings.institutionName}`}
              className="h-6 w-6 rounded border border-slate-200 bg-white object-contain p-0.5"
            />
            <span className="font-semibold text-slate-700">
              {appSettings.appName} — {appSettings.institutionName}
            </span>
          </div>
          <span>Transparansi · Kemudahan Pembayaran · Akuntabilitas Pelaporan · {currentAppVersion}</span>
        </div>
      </footer>
    </div>
  );
};
