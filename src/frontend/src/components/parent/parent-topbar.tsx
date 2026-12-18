'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  Bell,
  Globe,
  ChevronDown,
  LogOut,
  Settings,
  ShieldCheck,
  SwitchCamera,
  Heart,
} from 'lucide-react';
import { logoutAction } from '@/modules/accounts/actions';
import { getStudentInitials } from '@/modules/dashboards/lib/student-helpers';

interface ParentTopbarProps {
  locale: string;
  userName?: string;
  userRole?: string;
  hasMultipleRoles?: boolean;
  isPreview?: boolean;
}

export function ParentTopbar({
  locale,
  userName = 'Phụ huynh',
  userRole = 'Phụ huynh',
  hasMultipleRoles = false,
  isPreview = false,
}: ParentTopbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false);
  const isEn = locale === 'en';
  const initials = getStudentInitials(userName);

  const toggleLanguage = () => {
    const nextLocale = locale === 'vi' ? 'en' : 'vi';
    const segments = pathname.split('/');
    segments[1] = nextLocale;
    router.push(segments.join('/'));
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-[#1E293B] bg-[#0B131E]/95 px-6 backdrop-blur-xl">
      {/* Left: Quick Search Bar with Ctrl+K badge */}
      <div className="flex items-center gap-4 flex-1 max-w-md">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder={isEn ? 'Search child learning info, lessons... (Ctrl K)' : 'Tìm kiếm lớp học, môn học, bài giảng của con...'}
            className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] pl-9 pr-14 text-xs text-white placeholder:text-slate-400 outline-none transition-all focus:border-[#0EA5E9] focus:ring-1 focus:ring-[#0EA5E9]"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded bg-[#1E293B] px-1.5 py-0.5 text-[10px] font-mono text-slate-400 border border-[#334155]">
            ctrl k
          </kbd>
        </div>
      </div>

      {/* Right Action Icons & User Controls */}
      <div className="flex items-center gap-3">
        {/* Child Portal Badge */}
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
          <Heart className="h-3.5 w-3.5 text-sky-400" />
          <span>{isEn ? 'Parent Portal' : 'Cổng Phụ Huynh'}</span>
        </span>

        {/* Language Switcher Button */}
        <button
          type="button"
          onClick={toggleLanguage}
          aria-label={isEn ? 'Switch to Vietnamese' : 'Chuyển sang tiếng Anh'}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-2.5 text-xs font-medium text-slate-300 hover:text-white hover:border-[#334155] transition-all"
        >
          <Globe className="h-4 w-4 text-slate-400" />
          <span className="uppercase">{locale}</span>
        </button>

        {/* Notifications Icon Link */}
        <Link
          href={isPreview || pathname?.includes('/preview/') ? `/${locale}/preview/parent#notifications` : `/${locale}/parent/notifications`}
          aria-label={isEn ? 'Notifications' : 'Thông báo'}
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-300 hover:text-white hover:border-[#334155] transition-colors"
        >
          <Bell className="h-4 w-4 text-slate-400" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
        </Link>

        {/* Profile Avatar / User Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileMenuOpen(!profileMenuOpen)}
            className="flex items-center gap-2.5 rounded-xl border border-[#1E293B] bg-[#131E2B] p-1.5 pr-2.5 hover:border-[#334155] transition-colors"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-[#0EA5E9] to-[#38BDF8] text-xs font-bold text-white shadow-sm">
              {initials}
            </div>
            <div className="hidden text-left md:block">
              <p className="text-xs font-bold leading-none text-white truncate max-w-[120px]">{userName}</p>
              <p className="text-[10px] text-slate-400 leading-none mt-1">{userRole}</p>
            </div>
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>

          {/* User Dropdown Menu */}
          {profileMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-2 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2 border-b border-[#1E293B] mb-1">
                <p className="text-xs font-bold text-white truncate">{userName}</p>
                <p className="text-[10px] text-slate-400 truncate mt-0.5">{userRole}</p>
              </div>

              {hasMultipleRoles && !isPreview && (
                <Link
                  href={`/${locale}/workspace`}
                  onClick={() => setProfileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-[#1E293B] hover:text-white transition-colors"
                >
                  <SwitchCamera className="h-3.5 w-3.5 text-slate-400" />
                  <span>{isEn ? 'Switch workspace' : 'Chuyển không gian'}</span>
                </Link>
              )}

              {!isPreview && (
                <Link
                  href={`/${locale}/account-security`}
                  onClick={() => setProfileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-[#1E293B] hover:text-white transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  <span>{isEn ? 'Account security' : 'Bảo mật tài khoản'}</span>
                </Link>
              )}

              {!isPreview ? (
                <form action={logoutAction} className="mt-1 border-t border-[#1E293B] pt-1">
                  <input type="hidden" name="locale" value={locale} />
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Sign out' : 'Đăng xuất'}</span>
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => alert(isEn ? 'Preview mode: Sign out disabled' : 'Chế độ xem thử: Không cần đăng xuất')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-400 hover:bg-[#1E293B] transition-colors mt-1 border-t border-[#1E293B] pt-1"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Sign out' : 'Đăng xuất'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
