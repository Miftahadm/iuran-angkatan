import { Check, ChevronDown, Filter, Search, X } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';

export interface FilterableOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface SearchChecklistFilterProps {
  placeholder: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  options: FilterableOption[];
  selectedIds: string[]; // empty array = semua ditampilkan (tidak dibatasi ceklis)
  onSelectedIdsChange: (nextIds: string[]) => void;
  filterButtonLabel?: string;
}

/**
 * Pencarian data dengan teknis mengetik (live typeahead dropdown hasil instan)
 * sekaligus filter ceklis yang bisa dipilih sebagian atau semua item.
 */
export const SearchChecklistFilter: React.FC<SearchChecklistFilterProps> = ({
  placeholder,
  searchQuery,
  onSearchChange,
  options,
  selectedIds,
  onSelectedIdsChange,
  filterButtonLabel = 'Filter Ceklis',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const matchingOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, searchQuery]);

  const allSelected = selectedIds.length === 0 || selectedIds.length === options.length;

  const toggleItem = (id: string) => {
    if (selectedIds.length === 0) {
      // Dari mode "Semua", klik pertama memilih khusus item tersebut
      onSelectedIdsChange([id]);
      return;
    }
    if (selectedIds.includes(id)) {
      const next = selectedIds.filter((x) => x !== id);
      onSelectedIdsChange(next);
    } else {
      const next = [...selectedIds, id];
      if (next.length >= options.length) {
        onSelectedIdsChange([]); // semua terpilih kembali
      } else {
        onSelectedIdsChange(next);
      }
    }
  };

  const selectAllMatching = () => {
    if (!searchQuery.trim()) {
      onSelectedIdsChange([]);
      return;
    }
    const ids = matchingOptions.map((m) => m.id);
    if (ids.length === options.length) {
      onSelectedIdsChange([]);
    } else {
      onSelectedIdsChange(ids);
    }
  };

  const clearSelection = () => {
    onSelectedIdsChange([]);
    onSearchChange('');
  };

  const isChecked = (id: string) => selectedIds.length === 0 || selectedIds.includes(id);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      {/* Live Typeahead Search Input */}
      <div className="relative min-w-[230px] flex-1 sm:w-72 sm:flex-none">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onSearchChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Hapus pencarian"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Checklist Filter Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          selectedIds.length > 0
            ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
        }`}
      >
        <Filter className="h-3.5 w-3.5 text-emerald-700" />
        <span>
          {selectedIds.length > 0
            ? `${selectedIds.length} dari ${options.length} diceklis`
            : `${filterButtonLabel}: Semua (${options.length})`}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {(selectedIds.length > 0 || searchQuery.trim()) && (
        <button
          type="button"
          onClick={clearSelection}
          className="text-xs font-medium text-slate-500 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
        >
          Reset
        </button>
      )}

      {/* Live Results + Partial/All Checklist Popover */}
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-40 mt-1.5 w-80 max-w-[92vw] rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5 text-[11px]">
              <span className="font-semibold text-slate-700">
                Hasil ({matchingOptions.length}) · Ceklis Sebagian / Semua
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={selectAllMatching}
                  className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  {searchQuery.trim() ? 'Ceklis Hasil Ini' : 'Pilih Semua'}
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectedIdsChange([])}
                    className="font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Tampilkan Semua
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {matchingOptions.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500">
                  Tidak ditemukan data untuk &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                matchingOptions.map((opt) => {
                  const checked = isChecked(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className="flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(opt.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700 cursor-pointer"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900 truncate">{opt.label}</span>
                        {opt.sublabel && (
                          <span className="block text-[11px] text-slate-500 truncate">{opt.sublabel}</span>
                        )}
                      </span>
                      {checked && selectedIds.length > 0 && (
                        <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-2 text-[11px]">
              <span className="text-slate-500">
                {allSelected ? 'Menampilkan semua data' : `${selectedIds.length} item terpilih`}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md bg-emerald-800 px-3 py-1 font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
