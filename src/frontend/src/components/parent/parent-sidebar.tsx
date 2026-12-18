'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  ClipboardCheck,
  Award,
  FileSpreadsheet,
  BookOpen,
  MessageSquare,
  Wallet,
  Settings,
  HelpCircle,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeft,
  HeartHandshake,
} from 'lucide-react';

interface MenuItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
}

interface MenuSection {
  title: string | null;
  items: MenuItem[];
}

interface ParentSidebarProps {
  locale: string;
  basePath?: string;
  className?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function ParentSidebar({
  locale,
  basePath: basePathProp,
  className,
  collapsed: controlledCollapsed,
  onToggleCollapse,
}: ParentSidebarProps) {
  const pathname = usePathname();
  const [internalCollapsed, setInternalCollapsed] = React.useState(false);

  const collapsed = controlledCollapsed ?? internalCollapsed;
  const toggleCollapse = onToggleCollapse ?? (() => setInternalCollapsed(!collapsed));

  const isEn = locale === 'en';
  const basePath = basePathProp ?? `/${locale}/parent`;
  const isPreview = basePath.includes('/preview/');

  const menuSections: MenuSection[] = [
    {
      title: null,
      items: [
        {
          label: isEn ? 'Overview' : 'Tổng quan',
          href: basePath,
          icon: LayoutDashboard,
          active: pathname === basePath,
        },
      ],
    },
    {
      title: isEn ? 'CHILDREN' : 'CON EM',
      items: [
        ...(isPreview
          ? [
              {
                label: isEn ? 'Children Profiles' : 'Hồ sơ con',
                href: `${basePath}#parent-child-overview`,
                icon: Users,
                active: false,
              },
            ]
          : []),
        {
          label: isEn ? 'Schedule & Attendance' : 'Lịch học & Điểm danh',
          href: isPreview ? `${basePath}#attendance` : `${basePath}/attendance`,
          icon: CalendarCheck,
          active:
            !isPreview &&
            (pathname === `${basePath}/attendance` ||
              (pathname?.startsWith(`${basePath}/attendance/`) ?? false)),
        },
        {
          label: isEn ? 'Homework & Grades' : 'Bài tập & Điểm số',
          href: isPreview ? `${basePath}#schedule` : `${basePath}/assignments`,
          icon: ClipboardCheck,
          active:
            !isPreview &&
            (pathname === `${basePath}/assignments` ||
              (pathname?.startsWith(`${basePath}/assignments/`) ?? false)),
        },
      ],
    },
    {
      title: isEn ? 'ACADEMICS' : 'HỌC TẬP',
      items: [
        {
          label: isEn ? 'Learning Materials' : 'Tài liệu học tập',
          href: isPreview ? `${basePath}#materials` : `${basePath}/materials`,
          icon: BookOpen,
          active:
            !isPreview &&
            (pathname === `${basePath}/materials` ||
              (pathname?.startsWith(`${basePath}/materials/`) ?? false)),
        },
        {
          label: isEn ? 'Progress & Goals' : 'Tiến độ & Mục tiêu',
          href: isPreview ? `${basePath}#progress` : `${basePath}/progress`,
          icon: Award,
          active:
            !isPreview &&
            (pathname === `${basePath}/progress` ||
              (pathname?.startsWith(`${basePath}/progress/`) ?? false)),
        },
        {
          label: isEn ? 'Periodic Reports' : 'Báo cáo định kỳ',
          href: isPreview ? `${basePath}#feedback` : `${basePath}/reports`,
          icon: FileSpreadsheet,
          active:
            !isPreview &&
            (pathname === `${basePath}/reports` ||
              (pathname?.startsWith(`${basePath}/reports/`) ?? false)),
        },
        {
          label: isEn ? 'Tuition & Receipts' : 'Học phí & Biên lai',
          href: isPreview ? `${basePath}#tuition` : `${basePath}/tuition`,
          icon: Wallet,
          active:
            !isPreview &&
            (pathname === `${basePath}/tuition` ||
              (pathname?.startsWith(`${basePath}/tuition/`) ?? false)),
        },
        {
          label: isEn ? 'Messages' : 'Tin nhắn',
          href: isPreview ? `${basePath}#messages` : `${basePath}/messages`,
          icon: MessageSquare,
          active:
            !isPreview &&
            (pathname === `${basePath}/messages` ||
              (pathname?.startsWith(`${basePath}/messages/`) ?? false)),
        },
      ],
    },
  ];

  const bottomItems = [
    {
      label: isEn ? 'Settings' : 'Cài đặt',
      href: `/${locale}/account-security`,
      icon: Settings,
    },
    {
      label: isEn ? 'Help & Guide' : 'Hướng dẫn',
      href: isPreview ? `${basePath}#help` : `/${locale}/help`,
      icon: HelpCircle,
    },
  ];

  return (
    <aside
      className={cn(
        'relative flex flex-col justify-between border-r border-[#1E293B] bg-[#0B131E] text-slate-300 transition-all duration-300 select-none z-30 shrink-0',
        collapsed ? 'w-20' : 'w-64',
        className
      )}
    >
      {/* Top Header & Workspace Switcher */}
      <div className="flex flex-col">
        {/* Brand Logo */}
        <div className="flex h-16 items-center px-5 border-b border-[#1E293B]">
          <Logo href={`/${locale}`} size="sm" showText={!collapsed} />
        </div>

        {/* Workspace Card Selector */}
        <div className="p-3">
          <Link
            href={`/${locale}/workspace`}
            className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 hover:border-[#334155] transition-colors group"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 font-bold text-xs">
                <HeartHandshake className="h-4 w-4" />
              </div>
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="truncate text-xs font-bold text-white group-hover:text-[#0EA5E9] transition-colors">
                    {isEn ? 'Family Portal' : 'Gia đình'}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] text-slate-400 truncate">
                      {isEn ? 'Parent Portal' : 'Cổng phụ huynh'}
                    </span>
                  </div>
                </div>
              )}
            </div>
            {!collapsed && <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
          </Link>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 px-3 py-2 space-y-5 overflow-y-auto max-h-[calc(100vh-280px)] custom-scrollbar">
          {menuSections.map((section, idx) => (
            <div key={idx} className="space-y-1">
              {section.title && !collapsed && (
                <div className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase font-heading">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'group flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium font-body transition-all duration-150',
                      item.active
                        ? 'bg-gradient-to-r from-[#0EA5E9]/20 to-[#0EA5E9]/5 text-[#38BDF8] border border-[#0EA5E9]/30 shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-[#131E2B]'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        item.active
                          ? 'text-[#38BDF8]'
                          : 'text-slate-400 group-hover:text-slate-200'
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Profile / Quick Settings / Collapse */}
      <div className="border-t border-[#1E293B] p-3 space-y-1">
        {bottomItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-[#131E2B] transition-colors"
            >
              <Icon className="h-4 w-4 shrink-0 text-slate-400" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}

        {/* Sidebar Collapse Toggle Button */}
        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex w-full items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-[#131E2B] transition-colors mt-2"
        >
          {collapsed ? (
            <PanelLeft className="h-4 w-4 shrink-0" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4 shrink-0" />
              <span className="truncate">{isEn ? 'Collapse' : 'Thu gọn'}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
