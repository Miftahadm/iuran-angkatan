import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import type { Payment } from '../types.ts';
import { formatDateID, formatDateTimeID, formatRupiah, terbilangRupiah } from './formatters.ts';

export interface OfficialExportOptions {
  reportTitle: string;
  subtitle?: string;
  fileNameBase: string;
  headers: string[];
  rows: (string | number)[][];
  summaryLines?: { label: string; value: string }[];
  landscape?: boolean;
  appName?: string;
  institutionName?: string;
  logoUrl?: string;
}

const DEFAULT_SCHOOL_NAME = 'PONDOK PESANTREN TRUBUS IMAN';
const COMMITTEE_NAME = 'PENGURUS IURAN ANGKATAN SANTRI-SANTRIWATI';
const SCHOOL_ADDRESS =
  'Jl. Negara Km. 12, Padang Pengrapat, Tanah Grogot, Kab. Paser, Kalimantan Timur · Telp. (0543) 21102';

let cachedDefaultLogoDataUrl: string | null = null;

async function getOfficialLogoDataUrl(customLogoUrl?: string): Promise<string | null> {
  if (customLogoUrl && customLogoUrl.startsWith('data:image/')) {
    return customLogoUrl;
  }
  if (cachedDefaultLogoDataUrl) return cachedDefaultLogoDataUrl;
  try {
    const res = await fetch(customLogoUrl || '/logo-trubus-iman.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read logo'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl.startsWith('data:image/')) {
      cachedDefaultLogoDataUrl = dataUrl;
      return dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

function getLogoFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function drawOfficialHeader(
  doc: jsPDF,
  pageWidth: number,
  reportTitle: string,
  subtitle?: string,
  logoDataUrl?: string | null,
  institutionName?: string,
  appName?: string
): number {
  const schoolHeading = (institutionName || DEFAULT_SCHOOL_NAME).toUpperCase();
  const subHeading = appName
    ? `PENGELOLA ${appName.toUpperCase()} SANTRI-SANTRIWATI`
    : COMMITTEE_NAME;

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, getLogoFormat(logoDataUrl), 14, 9.5, 22, 22);
  } else {
    doc.setDrawColor(6, 95, 70);
    doc.setFillColor(6, 95, 70);
    doc.circle(24, 21, 9.5, 'F');
    doc.setDrawColor(217, 165, 52);
    doc.setLineWidth(0.7);
    doc.circle(24, 21, 8, 'S');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('TI', 24, 22.5, { align: 'center' });
  }

  // Official Letterhead Text
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('YAYASAN SOSIAL DAN PENDIDIKAN ISLAM', pageWidth / 2 + 5, 14, { align: 'center' });

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(schoolHeading, pageWidth / 2 + 5, 20.5, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setTextColor(6, 95, 70);
  doc.text(subHeading, pageWidth / 2 + 5, 26, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(SCHOOL_ADDRESS, pageWidth / 2 + 5, 30.8, { align: 'center' });

  // Double official letterhead rule
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.9);
  doc.line(14, 34, pageWidth - 14, 34);
  doc.setLineWidth(0.3);
  doc.line(14, 35.3, pageWidth - 14, 35.3);

  // Report title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(reportTitle.toUpperCase(), pageWidth / 2, 43, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const metaLine = `${subtitle ? `${subtitle}  |  ` : ''}Dicetak resmi pada ${formatDateTimeID(new Date().toISOString())}`;
  doc.text(metaLine, pageWidth / 2, 48.2, { align: 'center' });

  return 53;
}

export async function exportOfficialPdf(opts: OfficialExportOptions): Promise<void> {
  const logoDataUrl = await getOfficialLogoDataUrl(opts.logoUrl);
  const doc = new jsPDF({
    orientation: opts.landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const startY = drawOfficialHeader(
    doc,
    pageWidth,
    opts.reportTitle,
    opts.subtitle,
    logoDataUrl,
    opts.institutionName,
    opts.appName
  );

  autoTable(doc, {
    startY,
    head: [opts.headers],
    body: opts.rows.map((r) => r.map((cell) => String(cell ?? '-'))),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY) + 6;
  let cursorY = finalY;

  if (opts.summaryLines && opts.summaryLines.length > 0) {
    if (cursorY > pageHeight - 55) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    const boxH = opts.summaryLines.length * 6 + 6;
    doc.roundedRect(14, cursorY, pageWidth - 28, boxH, 2, 2, 'FD');

    doc.setFontSize(8.5);
    opts.summaryLines.forEach((line, idx) => {
      const y = cursorY + 5.5 + idx * 6;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(line.label, 18, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(line.value, pageWidth - 18, y, { align: 'right' });
    });
    cursorY += boxH + 10;
  }

  if (cursorY > pageHeight - 40) {
    doc.addPage();
    cursorY = 24;
  }

  // Official Signature Block
  const leftX = 45;
  const rightX = pageWidth - 45;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Tanah Grogot, ${formatDateID(new Date().toISOString())}`, rightX, cursorY, { align: 'center' });
  doc.text('Mengetahui,', leftX, cursorY + 5, { align: 'center' });
  doc.text('Ketua Angkatan Trubus Iman', leftX, cursorY + 9.5, { align: 'center' });
  doc.text('Pengelola Aplikasi (adm)', rightX, cursorY + 9.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('( Ketua Angkatan 1–6 )', leftX, cursorY + 26, { align: 'center' });
  doc.text('( adm — Iuran Angkatan )', rightX, cursorY + 26, { align: 'center' });

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Dokumen Resmi Iuran Angkatan Pondok Pesantren Trubus Iman · Halaman ${i} dari ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`${opts.fileNameBase}-TrubusIman-${stamp}.pdf`);
}

export async function exportOfficialExcel(opts: OfficialExportOptions): Promise<void> {
  const schoolHeading = (opts.institutionName || DEFAULT_SCHOOL_NAME).toUpperCase();
  const subHeading = opts.appName
    ? `PENGELOLA ${opts.appName.toUpperCase()} SANTRI-SANTRIWATI`
    : COMMITTEE_NAME;

  const data: Row[] = [
    [{ value: `YAYASAN PENDIDIKAN ISLAM — ${schoolHeading}`, fontWeight: 'bold', textColor: '#065F46' }],
    [{ value: subHeading, fontWeight: 'bold' }],
    [{ value: SCHOOL_ADDRESS, textColor: '#475569' }],
    [],
    [{ value: opts.reportTitle.toUpperCase(), fontWeight: 'bold' }],
    [
      { value: opts.subtitle || 'Laporan Data Resmi', textColor: '#475569' },
      { value: `Dicetak: ${formatDateTimeID(new Date().toISOString())}`, textColor: '#475569' },
    ],
    [],
    opts.headers.map((h) => ({
      value: h,
      fontWeight: 'bold' as const,
      backgroundColor: '#065F46',
      textColor: '#FFFFFF',
    })),
    ...opts.rows.map((r) =>
      r.map((cell) =>
        typeof cell === 'number'
          ? { type: Number, value: cell }
          : { type: String, value: String(cell ?? '-') }
      )
    ),
  ];

  if (opts.summaryLines && opts.summaryLines.length > 0) {
    data.push([]);
    data.push([{ value: 'RINGKASAN LAPORAN', fontWeight: 'bold', textColor: '#065F46' }]);
    for (const s of opts.summaryLines) {
      data.push([{ value: s.label }, { value: s.value, fontWeight: 'bold' }]);
    }
  }

  data.push([]);
  data.push([
    { value: 'Mengetahui, Ketua Angkatan 1–6', fontWeight: 'bold' },
    { value: '' },
    { value: '' },
    { value: 'Pengelola Aplikasi (adm)', fontWeight: 'bold' },
  ]);
  data.push([
    { value: '( Ketua Angkatan Trubus Iman )' },
    { value: '' },
    { value: '' },
    { value: `( adm — ${opts.appName || 'Iuran Angkatan'} )` },
  ]);

  const columns = opts.headers.map((h, i) => {
    const maxDataLen = opts.rows.reduce((max, row) => Math.max(max, String(row[i] ?? '').length), h.length);
    return { width: Math.min(44, Math.max(16, maxDataLen + 4)) };
  });

  const stamp = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(data, {
    columns,
    sheet: 'Laporan Resmi',
    orientation: opts.landscape ? 'landscape' : undefined,
  }).toFile(`${opts.fileNameBase}-TrubusIman-${stamp}.xlsx`);
}

export async function exportOfficialReceiptPdf(
  payment: Payment,
  branding?: { appName?: string; institutionName?: string; logoUrl?: string }
): Promise<void> {
  const schoolHeading = (branding?.institutionName || DEFAULT_SCHOOL_NAME).toUpperCase();
  const appHeading = (branding?.appName || 'Iuran Angkatan').toUpperCase();
  const logoDataUrl = await getOfficialLogoDataUrl(branding?.logoUrl);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Border frame
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.8);
  doc.rect(8, 8, w - 16, h - 16);

  // Header
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, getLogoFormat(logoDataUrl), 13, 12, 17, 17);
  } else {
    doc.setFillColor(6, 95, 70);
    doc.circle(22, 21, 7.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('TI', 22, 22.5, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text(schoolHeading, 34, 18.5);
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text(`KUITANSI DIGITAL RESMI — ${appHeading} SANTRI-SANTRIWATI`, 34, 23.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`No. Kuitansi: ${payment.receiptNumber}`, w - 14, 18.5, { align: 'right' });
  doc.text(`Ref: ${payment.vaOrRefCode}`, w - 14, 23.5, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(14, 30, w - 14, 30);

  // Details
  const rows: [string, string][] = [
    ['Telah Diterima Dari', `${payment.studentName} (NIS: ${payment.studentNis} · ${payment.studentKelas})`],
    ['Untuk Pembayaran', `${payment.feeName} (${payment.feeType})`],
    ['Periode / Pos', payment.periodMonth],
    ['Metode Pembayaran', `${payment.method} · Status: ${payment.status.toUpperCase()}`],
    ['Tanggal Pembayaran', formatDateTimeID(payment.paidAt)],
    ['Terbilang', terbilangRupiah(payment.amount)],
  ];

  let y = 39;
  rows.forEach(([label, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 16, y);
    doc.text(':', 56, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, 60, y, { maxWidth: w - 76 });
    y += 8.5;
  });

  // Amount highlight box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(6, 95, 70);
  doc.roundedRect(16, y + 3, 76, 16, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('JUMLAH DITERIMA', 21, y + 8.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(formatRupiah(payment.amount), 21, y + 15.5);

  // Digital Verification Stamp
  const stampX = w - 48;
  const stampY = y + 11;
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.7);
  doc.circle(stampX, stampY, 13, 'S');
  doc.setLineWidth(0.3);
  doc.circle(stampX, stampY, 11, 'S');
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(payment.status === 'Lunas' ? 'LUNAS' : 'PENDING', stampX, stampY - 1, { align: 'center' });
  doc.setFontSize(5.5);
  doc.text('TRUBUS IMAN', stampX, stampY + 3.5, { align: 'center' });
  doc.text('TERVERIFIKASI', stampX, stampY + 6.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Diverifikasi oleh: ${payment.verifiedBy || 'Menunggu Validasi adm'} · Tanda terima sah dicetak secara digital.`,
    16,
    h - 12
  );

  doc.save(`Kuitansi-${payment.receiptNumber.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`);
}
