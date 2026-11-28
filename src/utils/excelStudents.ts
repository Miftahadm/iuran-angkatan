import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import type { AngkatanLevel, Student } from '../types.ts';

export interface ParsedStudentRow {
  nis: string;
  name: string;
  gender: 'Putra' | 'Putri';
  kelasLevel: AngkatanLevel;
  kelas: string;
  jurusan: Student['jurusan'];
  status: Student['status'];
  waliName: string;
  waliPhone: string;
  asrama: string;
}

const TEMPLATE_HEADERS = [
  'NIS',
  'Nama Santri',
  'Unit (Putra/Putri)',
  'Angkatan (1-6)',
  'Nama Kelas',
  'Jurusan (KMI Reguler/IPA/IPS/Keagamaan)',
  'Status (Aktif/Cuti/Alumni)',
  'Nama Wali',
  'No WA Wali (628...)',
  'Asrama',
];

export async function downloadStudentsExcelTemplate(defaultLevel?: AngkatanLevel): Promise<void> {
  const lvl = defaultLevel || 6;
  const jurusanSample = lvl >= 4 ? 'IPA' : 'KMI Reguler';
  const data: Row[] = [
    TEMPLATE_HEADERS.map((h) => ({
      value: h,
      fontWeight: 'bold' as const,
      backgroundColor: '#065F46',
      textColor: '#FFFFFF',
    })),
    [
      { type: String, value: `TI-K${lvl}-101` },
      { type: String, value: 'Abdullah Azzam' },
      { type: String, value: 'Putra' },
      { type: Number, value: lvl },
      { type: String, value: `Kelas ${lvl}A Putra` },
      { type: String, value: jurusanSample },
      { type: String, value: 'Aktif' },
      { type: String, value: 'Bpk. Sulaiman Hakim' },
      { type: String, value: '6281254009901' },
      { type: String, value: 'Asrama Al-Farabi Lt. 1' },
    ],
    [
      { type: String, value: `TI-K${lvl}-102` },
      { type: String, value: 'Hafshah Nur Azizah' },
      { type: String, value: 'Putri' },
      { type: Number, value: lvl },
      { type: String, value: `Kelas ${lvl}B Putri` },
      { type: String, value: jurusanSample },
      { type: String, value: 'Aktif' },
      { type: String, value: 'Ibu Aminah Rahmah' },
      { type: String, value: '6281347009902' },
      { type: String, value: 'Asrama Khadijah Lt. 2' },
    ],
  ];

  const columns = [
    { width: 16 },
    { width: 28 },
    { width: 18 },
    { width: 16 },
    { width: 20 },
    { width: 28 },
    { width: 20 },
    { width: 24 },
    { width: 20 },
    { width: 24 },
  ];

  await writeXlsxFile(data, {
    columns,
    sheet: `Template Santri Kelas ${lvl}`,
  }).toFile(`Template-Impor-Santri-Kelas-${lvl}-TrubusIman.xlsx`);
}

function normalizeLevel(val: unknown, fallback: AngkatanLevel): AngkatanLevel {
  const digits = String(val ?? '').replace(/[^0-9]/g, '');
  const n = Number(digits);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 || n === 6) return n;
  return fallback;
}

function normalizeJurusan(val: unknown): Student['jurusan'] {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'ipa') return 'IPA';
  if (s === 'ips') return 'IPS';
  if (s.includes('agama') || s.includes('keagamaan')) return 'Keagamaan';
  return 'KMI Reguler';
}

function normalizeStatus(val: unknown): Student['status'] {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'cuti') return 'Cuti';
  if (s === 'alumni') return 'Alumni';
  return 'Aktif';
}

function normalizeGender(val: unknown): 'Putra' | 'Putri' {
  const s = String(val ?? '').trim().toLowerCase();
  if (s.includes('putri') || s === 'p' || s === 'perempuan' || s === 'santriwati') return 'Putri';
  return 'Putra';
}

function mapRawRowsToStudents(rawRows: unknown[][], defaultLevel: AngkatanLevel): ParsedStudentRow[] {
  if (rawRows.length < 2) return [];

  // Map header positions flexibly so slightly renamed columns still import cleanly
  const headerRow = rawRows[0].map((cell) => String(cell ?? '').trim().toLowerCase());
  const findCol = (keywords: string[], fallbackIdx: number): number => {
    const found = headerRow.findIndex((h) => keywords.some((k) => h.includes(k)));
    return found >= 0 ? found : fallbackIdx;
  };

  const idxNis = findCol(['nis'], 0);
  const idxName = findCol(['nama santri', 'nama lengkap', 'nama'], 1);
  const idxGender = findCol(['unit', 'gender', 'putra', 'jenis kelamin'], 2);
  const idxLevel = findCol(['angkatan', 'tingkat', 'level'], 3);
  const idxKelas = findCol(['nama kelas', 'rombel', 'kelas'], 4);
  const idxJurusan = findCol(['jurusan', 'program'], 5);
  const idxStatus = findCol(['status'], 6);
  const idxWali = findCol(['wali', 'orang tua'], 7);
  const idxPhone = findCol(['wa', 'hp', 'telp', 'telepon', 'kontak'], 8);
  const idxAsrama = findCol(['asrama', 'kamar'], 9);

  const parsed: ParsedStudentRow[] = [];
  for (let i = 1; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!row || row.every((c) => c === null || c === undefined || String(c).trim() === '')) continue;

    const nis = String(row[idxNis] ?? '').trim().toUpperCase();
    const name = String(row[idxName] ?? '').trim();
    if (!nis && !name) continue;

    const kelasLevel = normalizeLevel(row[idxLevel], defaultLevel);
    const kelasRaw = String(row[idxKelas] ?? '').trim();
    parsed.push({
      nis: nis || `TI-K${kelasLevel}-${String(i).padStart(3, '0')}`,
      name: name || 'Santri Baru',
      gender: normalizeGender(row[idxGender]),
      kelasLevel,
      kelas: kelasRaw || `Kelas ${kelasLevel}A`,
      jurusan: normalizeJurusan(row[idxJurusan]),
      status: normalizeStatus(row[idxStatus]),
      waliName: String(row[idxWali] ?? '').trim() || '-',
      waliPhone: String(row[idxPhone] ?? '').replace(/[^0-9]/g, ''),
      asrama: String(row[idxAsrama] ?? '').trim() || '-',
    });
  }
  return parsed;
}

export async function parseStudentsExcelFile(
  file: File,
  defaultLevel: AngkatanLevel = 6
): Promise<ParsedStudentRow[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const rawRows = lines.map((line) => line.split(/[,;]/).map((cell) => cell.trim().replace(/^"|"$/g, '')));
    return mapRawRowsToStudents(rawRows, defaultLevel);
  }

  const sheetData = await readSheet(file);
  return mapRawRowsToStudents(sheetData as unknown[][], defaultLevel);
}
