import { Check, Copy, Download, MessageCircle, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { buildWhatsAppUrl, formatRupiah } from '../utils/formatters.ts';

interface ShareApkModalProps {
  open: boolean;
  onClose: () => void;
  appVersion: string;
  currentBalance: number;
  activeStudentsCount: number;
  hasCustomGithubApk: boolean;
}

export const ShareApkModal: React.FC<ShareApkModalProps> = ({
  open,
  onClose,
  appVersion,
  currentBalance,
  activeStudentsCount,
  hasCustomGithubApk,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  if (!open) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const apkEndpoint = `${appUrl}/api/download-apk`;

  const waShareMessage = [
    `Assalamu'alaikum Wr. Wb. Bapak/Ibu Wali Santri Angkatan Trubus Iman.`,
    ``,
    `Silakan unduh & pasang aplikasi resmi *Iuran Angkatan — Trubus Iman (${appVersion})* di HP Android untuk memantau saldo kas real-time, Kartu Kontrol Digital, dan kuitansi resmi:`,
    `Tautan Aplikasi & Instal Android: ${appUrl}`,
    `Unduh Paket APK Android: ${apkEndpoint}`,
    ``,
    `Ringkasan Kas Real-Time Saat Ini:`,
    `- Saldo Kas Bersih: ${formatRupiah(currentBalance)}`,
    `- Santri Aktif Terdaftar: ${activeStudentsCount} santri`,
    `- Mendukung Mode Offline (database tersimpan di perangkat) & Mode Online (sinkronisasi otomatis GitHub).`,
    ``,
    `Jazakumullahu khairan.`,
  ].join('\n');

  const waUrl = buildWhatsAppUrl('', waShareMessage);

  const handleDownloadApk = () => {
    const link = document.createElement('a');
    link.href = '/api/download-apk';
    link.download = `IuranAngkatan-TrubusIman-${appVersion}.apk`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setDownloaded(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waShareMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-emerald-800" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Bagikan & Unduh Aplikasi Android</h3>
              <p className="text-xs text-slate-500">Versi {appVersion} · Dual Mode Offline & Online GitHub</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 space-y-1.5">
            <p className="font-semibold">
              {downloaded
                ? 'Paket Android APK telah mulai diunduh ke perangkat Anda.'
                : 'Siap membagikan aplikasi ke grup WhatsApp Wali Santri:'}
            </p>
            <p className="text-emerald-900/80 leading-relaxed">
              {hasCustomGithubApk
                ? 'Tersambung ke berkas .apk GitHub Release resmi sekolah. File APK langsung terunduh otomatis.'
                : 'Berkas paket Android APK/TWA descriptor otomatis diunduh agar siap dibagikan via WhatsApp. Di Android Chrome, wali santri juga dapat langsung menginstal sebagai aplikasi mandiri (Mode Offline IndexedDB).'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadApk}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Unduh Paket APK ({appVersion})</span>
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-white px-4 py-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Bagikan via WhatsApp</span>
            </a>
          </div>

          {/* Native PWA Install Trigger */}
          {!isInstalled && (isInstallable || isIOS) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Pasang Langsung di Perangkat Ini</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {isIOS
                      ? 'Safari iOS: Ketuk tombol Share lalu pilih "Add to Home Screen".'
                      : 'Pasang aplikasi ke layar utama Android/Desktop untuk akses Offline cepat.'}
                  </p>
                </div>
                {isInstallable && (
                  <button
                    type="button"
                    onClick={install}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Install App
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Pratinjau Pesan WhatsApp</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin Teks'}</span>
              </button>
            </div>
            <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-xs text-slate-700 leading-relaxed">
              {waShareMessage}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
