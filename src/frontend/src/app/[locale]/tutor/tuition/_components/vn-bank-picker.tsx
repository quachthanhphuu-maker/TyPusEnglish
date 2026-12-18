'use client';

import * as React from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface VnBankOption {
  code: string;
  shortName: string;
  fullName: string;
  bin: string;
  logoCode: string;
}

export const VN_BANKS: readonly VnBankOption[] = [
  { code: 'VCB', shortName: 'Vietcombank', fullName: 'Ngân hàng TMCP Ngoại thương Việt Nam', bin: '970436', logoCode: 'VCB' },
  { code: 'TCB', shortName: 'Techcombank', fullName: 'Ngân hàng TMCP Kỹ thương Việt Nam', bin: '970407', logoCode: 'TCB' },
  { code: 'MB', shortName: 'MB Bank', fullName: 'Ngân hàng TMCP Quân đội', bin: '970422', logoCode: 'MB' },
  { code: 'BIDV', shortName: 'BIDV', fullName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', bin: '970418', logoCode: 'BIDV' },
  { code: 'ICB', shortName: 'VietinBank', fullName: 'Ngân hàng TMCP Công thương Việt Nam', bin: '970415', logoCode: 'ICB' },
  { code: 'VBA', shortName: 'Agribank', fullName: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn', bin: '970405', logoCode: 'VBA' },
  { code: 'ACB', shortName: 'ACB', fullName: 'Ngân hàng TMCP Á Châu', bin: '970416', logoCode: 'ACB' },
  { code: 'VPB', shortName: 'VPBank', fullName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', bin: '970432', logoCode: 'VPB' },
  { code: 'TPB', shortName: 'TPBank', fullName: 'Ngân hàng TMCP Tiên Phong', bin: '970423', logoCode: 'TPB' },
  { code: 'STB', shortName: 'Sacombank', fullName: 'Ngân hàng TMCP Sài Gòn Thương Tín', bin: '970403', logoCode: 'STB' },
  { code: 'HDB', shortName: 'HDBank', fullName: 'Ngân hàng TMCP Phát triển TP.HCM', bin: '970437', logoCode: 'HDB' },
  { code: 'VIB', shortName: 'VIB', fullName: 'Ngân hàng TMCP Quốc tế Việt Nam', bin: '970441', logoCode: 'VIB' },
  { code: 'SHB', shortName: 'SHB', fullName: 'Ngân hàng TMCP Sài Gòn - Hà Nội', bin: '970443', logoCode: 'SHB' },
  { code: 'OCB', shortName: 'OCB', fullName: 'Ngân hàng TMCP Phương Đông', bin: '970448', logoCode: 'OCB' },
  { code: 'MSB', shortName: 'MSB', fullName: 'Ngân hàng TMCP Hàng Hải Việt Nam', bin: '970426', logoCode: 'MSB' },
  { code: 'EIB', shortName: 'Eximbank', fullName: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam', bin: '970431', logoCode: 'EIB' },
  { code: 'LPB', shortName: 'LPBank', fullName: 'Ngân hàng TMCP Lộc Phát Việt Nam', bin: '970449', logoCode: 'LPB' },
  { code: 'SEAB', shortName: 'SeABank', fullName: 'Ngân hàng TMCP Đông Nam Á', bin: '970440', logoCode: 'SEAB' },
  { code: 'NAB', shortName: 'Nam A Bank', fullName: 'Ngân hàng TMCP Nam Á', bin: '970428', logoCode: 'NAB' },
  { code: 'BAB', shortName: 'Bac A Bank', fullName: 'Ngân hàng TMCP Bắc Á', bin: '970409', logoCode: 'BAB' },
  { code: 'CAKE', shortName: 'CAKE by VPBank', fullName: 'Ngân hàng số CAKE by VPBank', bin: '546034', logoCode: 'CAKE' },
  { code: 'TIMO', shortName: 'Timo', fullName: 'Ngân hàng số Timo by Ban Viet Bank', bin: '963388', logoCode: 'TIMO' },
] as const;

export function findVnBankByBin(bin: string): VnBankOption | undefined {
  return VN_BANKS.find((bank) => bank.bin === bin.trim());
}

export function VnBankLogo({
  logoCode,
  shortName,
  size = 'md',
}: {
  logoCode?: string | null;
  shortName: string;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [logoCode]);

  const dimClass = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  const initials = shortName
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'VN';

  if (!logoCode || failed) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-[10px] font-extrabold text-sky-300 ${dimClass}`}
      >
        {initials}
      </span>
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/20 bg-white p-1 ${dimClass}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://api.vietqr.io/img/${encodeURIComponent(logoCode)}.png`}
        alt={shortName}
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </span>
  );
}

export interface VnBankPickerProps {
  selectedBin: string;
  onSelect: (bank: VnBankOption) => void;
  label: string;
  searchPlaceholder: string;
  emptyText: string;
}

export function VnBankPicker({
  selectedBin,
  onSelect,
  label,
  searchPlaceholder,
  emptyText,
}: VnBankPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const containerRef = React.useRef<HTMLDivElement>(null);

  const selectedBank = findVnBankByBin(selectedBin) ?? VN_BANKS[0];

  React.useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [open]);

  const filteredBanks = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return VN_BANKS;
    return VN_BANKS.filter(
      (b) =>
        b.shortName.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.fullName.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
        {label}
      </label>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-2 text-left transition-colors hover:border-sky-500/50 focus:border-sky-500 focus:outline-none"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <VnBankLogo
            logoCode={selectedBank.logoCode}
            shortName={selectedBank.shortName}
            size="sm"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white">
              {selectedBank.shortName}{' '}
              <span className="font-medium text-slate-400">
                ({selectedBank.code})
              </span>
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {selectedBank.fullName}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-2 rounded-2xl border border-[#243244] bg-[#0E1722] p-2.5 shadow-2xl">
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-8 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
            />
          </div>

          {filteredBanks.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">{emptyText}</p>
          ) : (
            <ul className="max-h-60 space-y-1 overflow-y-auto pr-1">
              {filteredBanks.map((bank) => {
                const isSelected = bank.bin === selectedBank.bin;
                return (
                  <li key={bank.bin}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(bank);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        isSelected
                          ? 'border border-sky-500/40 bg-sky-500/15'
                          : 'border border-transparent hover:bg-[#131E2B]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <VnBankLogo
                          logoCode={bank.logoCode}
                          shortName={bank.shortName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">
                            {bank.shortName}{' '}
                            <span className="font-medium text-sky-300">
                              ({bank.code})
                            </span>
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {bank.fullName}
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-sky-400"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
