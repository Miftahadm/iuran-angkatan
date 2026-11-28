import { FileSpreadsheet, FileText } from 'lucide-react';
import React from 'react';
import {
  exportOfficialExcel,
  exportOfficialPdf,
  type OfficialExportOptions,
} from '../utils/exportOfficial.ts';

interface ExportToolbarProps {
  options: OfficialExportOptions;
  compact?: boolean;
}

export const ExportToolbar: React.FC<ExportToolbarProps> = ({ options, compact = false }) => {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={() => exportOfficialPdf(options)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
        title="Unduh dokumen PDF berformat resmi Kop Pondok Pesantren Trubus Iman"
      >
        <FileText className="h-3.5 w-3.5 text-emerald-700" />
        <span>{compact ? 'PDF' : 'Unduh PDF Resmi'}</span>
      </button>
      <button
        type="button"
        onClick={() => exportOfficialExcel(options)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
        title="Unduh spreadsheet Excel (.xlsx) resmi Trubus Iman"
      >
        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
        <span>{compact ? 'Excel' : 'Unduh Excel'}</span>
      </button>
    </div>
  );
};
