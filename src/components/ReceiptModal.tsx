import { CheckCircle2, Download, MessageCircle, X } from 'lucide-react';
import React from 'react';
import type { AppSettings, Payment, Student } from '../types.ts';
import { exportOfficialReceiptPdf } from '../utils/exportOfficial.ts';
import { buildWhatsAppUrl, formatDateTimeID, formatRupiah, terbilangRupiah } from '../utils/formatters.ts';

interface ReceiptModalProps {
  payment: Payment | null;
  student?: Student;
  appSettings?: AppSettings;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ payment, student, appSettings, onClose }) => {
  if (!payment) return null;

  const appName = appSettings?.appName || 'Iuran Angkatan';
  const institutionName = appSettings?.institutionName || 'Pondok Pesantren Trubus Iman';
  const logoUrl = appSettings?.logoUrl || '/logo-trubus-iman.png';

  const waText = [
    `Assalamu'alaikum Wr. Wb.`,
    `KUITANSI DIGITAL RESMI — ${appName.toUpperCase()} ${institutionName.toUpperCase()}`,
    `No. Kuitansi: ${payment.receiptNumber}`,
    `Nama Santri: ${payment.studentName} (${payment.studentNis})`,
    `Kelas: ${payment.studentKelas}`,
    `Pos Iuran: ${payment.feeName} (${payment.periodMonth})`,
    `Nominal: ${formatRupiah(payment.amount)}`,
    `Metode: ${payment.method}`,
    `Status: ${payment.status.toUpperCase()}`,
    `Diverifikasi: ${payment.verifiedBy || 'Menunggu Validasi'}`,
    `Jazakumullahu khairan katsiran atas amanah Bapak/Ibu Wali Santri.`,
  ].join('\n');

  const waUrl = buildWhatsAppUrl(student?.waliPhone, waText);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src={logoUrl}
              alt={`Logo ${institutionName}`}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-lg border border-slate-200 object-contain bg-white p-0.5"
            />
            <div>
              <p className="text-xs font-semibold text-emerald-800 uppercase">{institutionName}</p>
              <h3 className="text-base font-bold text-slate-900">Kuitansi Digital Resmi</h3>
              <p className="text-xs font-mono text-slate-500">{payment.receiptNumber}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
            aria-label="Tutup kuitansi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Nama Santri</dt>
              <dd className="col-span-2 font-medium text-slate-900">
                {payment.studentName} · <span className="font-mono text-xs text-slate-600">{payment.studentNis}</span>
              </dd>
            </div>
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Kelas</dt>
              <dd className="col-span-2 text-slate-900">{payment.studentKelas}</dd>
            </div>
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Jenis Iuran</dt>
              <dd className="col-span-2 font-medium text-slate-900">
                {payment.feeName} <span className="text-xs text-slate-500">({payment.feeType})</span>
              </dd>
            </div>
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Periode</dt>
              <dd className="col-span-2 text-slate-900">{payment.periodMonth}</dd>
            </div>
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Metode &amp; Ref</dt>
              <dd className="col-span-2 text-slate-900">
                {payment.method} · <span className="font-mono text-xs text-slate-600">{payment.vaOrRefCode}</span>
              </dd>
            </div>
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Waktu Bayar</dt>
              <dd className="col-span-2 font-mono text-xs text-slate-700">{formatDateTimeID(payment.paidAt)}</dd>
            </div>
            <div className="grid grid-cols-3 py-2">
              <dt className="text-slate-500">Terbilang</dt>
              <dd className="col-span-2 italic text-slate-700">{terbilangRupiah(payment.amount)}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
            <div>
              <p className="text-xs font-medium text-emerald-800">Jumlah Diterima</p>
              <p className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-emerald-950">
                {formatRupiah(payment.amount)}
              </p>
              <p className="mt-1 text-xs text-emerald-800/80">
                Verifikator: {payment.verifiedBy || 'Menunggu Validasi adm'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-lg border-2 border-dashed border-emerald-700/60 bg-white px-4 py-2.5 text-emerald-800">
              <CheckCircle2 className="h-6 w-6 shrink-0" />
              <div className="leading-tight">
                <p className="text-xs font-extrabold tracking-wide">
                  {payment.status === 'Lunas' ? 'STEMPEL LUNAS' : payment.status.toUpperCase()}
                </p>
                <p className="text-[11px] font-medium text-emerald-700">{appName}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4 text-emerald-700" />
              <span>Kirim ke WhatsApp Wali</span>
            </a>
            <button
              type="button"
              onClick={() => exportOfficialReceiptPdf(payment, { appName, institutionName, logoUrl })}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Unduh Kuitansi PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
