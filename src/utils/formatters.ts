export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateID(isoOrDate: string): string {
  if (!isoOrDate) return '-';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeID(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function terbilangRupiah(nilai: number): string {
  const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

  const convert = (n: number): string => {
    const num = Math.floor(Math.abs(n));
    if (num < 12) return satuan[num];
    if (num < 20) return `${convert(num - 10)} Belas`;
    if (num < 100) return `${convert(Math.floor(num / 10))} Puluh ${convert(num % 10)}`.trim();
    if (num < 200) return `Seratus ${convert(num - 100)}`.trim();
    if (num < 1000) return `${convert(Math.floor(num / 100))} Ratus ${convert(num % 100)}`.trim();
    if (num < 2000) return `Seribu ${convert(num - 1000)}`.trim();
    if (num < 1000000) return `${convert(Math.floor(num / 1000))} Ribu ${convert(num % 1000)}`.trim();
    if (num < 1000000000) return `${convert(Math.floor(num / 1000000))} Juta ${convert(num % 1000000)}`.trim();
    return `${convert(Math.floor(num / 1000000000))} Miliar ${convert(num % 1000000000)}`.trim();
  };

  if (!Number.isFinite(nilai) || nilai <= 0) return 'Nol Rupiah';
  return `${convert(nilai)} Rupiah`.replace(/\s+/g, ' ').trim();
}

export function buildWhatsAppUrl(phone: string | undefined, text: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(text);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
