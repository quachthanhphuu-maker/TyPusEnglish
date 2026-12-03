'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Logo } from '@/components/brand/logo';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  FileQuestion,
  GraduationCap,
  Calendar,
  CalendarCheck,
  FileSpreadsheet,
  Award,
  Users,
  Wallet,
  UserCog,
  Settings,
  CreditCard,
  HelpCircle,
  ChevronDown,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeft,
  Sparkles,
} from 'lucide-react';

interface MenuItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  hasSubmenu?: boolean;
}

interface MenuSection {
  title: string | null;
  items: MenuItem[];
}

interface TutorSidebarProps {
  locale: string;
  basePath?: string;
  isPreview?: boolean;
  className?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function TutorSidebar({
  locale,
  basePath: basePathProp,
  isPreview: isPreviewProp,
  className,
  collapsed = false,
  onToggleCollapse,
}: TutorSidebarProps) {
  const pathname = usePathname() ?? '';
  const t = useTranslations('tutor.nav');

  const basePath = basePathProp ?? `/${locale}/tutor`;
  const isPreview = Boolean(isPreviewProp || basePath.includes('/preview/'));

  const classesHref = isPreview ? `${basePath}#classes` : `/${locale}/tutor/classes`;
  const materialsHref = isPreview ? `${basePath}#materials` : `/${locale}/tutor/materials`;
  const assignmentsHref = isPreview ? `${basePath}#assignments` : `/${locale}/tutor/assignments`;
  const assessmentsHref = isPreview ? `${basePath}#assessments` : `/${locale}/tutor/assessments`;
  const studentsHref = isPreview ? `${basePath}#students` : `/${locale}/tutor/students`;
  const settingsHref = isPreview ? `${basePath}#settings` : `/${locale}/settings`;

  const isClassesActive =
    !isPreview &&
    (pathname === `/${locale}/tutor/classes` ||
      pathname.startsWith(`/${locale}/tutor/classes/`));
  const isMaterialsActive =
    !isPreview &&
    (pathname === `/${locale}/tutor/materials` ||
      pathname.startsWith(`/${locale}/tutor/materials/`));
  const isAssignmentsActive =
    !isPreview &&
    (pathname === `/${locale}/tutor/assignments` ||
      pathname.startsWith(`/${locale}/tutor/assignments/`));
  const isAssessmentsActive =
    !isPreview &&
    (pathname === `/${locale}/tutor/assessments` ||
      pathname.startsWith(`/${locale}/tutor/assessments/`));
  const isStudentsActive =
    !isPreview &&
    (pathname === `/${locale}/tutor/students` ||
      pathname.startsWith(`/${locale}/tutor/students/`));
  const isSettingsActive =
    !isPreview &&
    (pathname === `/${locale}/settings` || pathname.startsWith(`/${locale}/settings/`));

  const menuSections: MenuSection[] = [
    {
      title: null,
      items: [
        {
          label: t('overview'),
          href: basePath,
          icon: LayoutDashboard,
          active: pathname === basePath,
        },
      ],
    },
    {
      title: t('academicSection'),
      items: [
        {
          label: t('materials'),
          href: materialsHref,
          icon: BookOpen,
          active: isMaterialsActive,
        },
        {
          label: t('classes'),
          href: classesHref,
          icon: GraduationCap,
          active: isClassesActive,
        },
        {
          label: t('assignments'),
          href: assignmentsHref,
          icon: ClipboardList,
          active: isAssignmentsActive,
        },
        {
          label: t('assessments'),
          href: assessmentsHref,
          icon: FileQuestion,
          active: isAssessmentsActive,
        },
        {
          label: t('timetable'),
          href: `${basePath}#schedule`,
          icon: Calendar,
          active: false,
        },
        {
          label: t('attendance'),
          href: `${basePath}#attendance`,
          icon: CalendarCheck,
          active: false,
        },
        {
          label: t('notebook'),
          href: `${basePath}#notebook`,
          icon: FileSpreadsheet,
          active: false,
        },
        {
          label: t('scorebook'),
          href: `${basePath}#grades`,
          icon: Award,
          active: false,
        },
      ],
    },
    {
      title: t('studentsSection'),
      items: [
        {
          label: t('studentProfiles'),
          href: studentsHref,
          icon: Users,
          active: isStudentsActive,
        },
      ],
    },
    {
      title: t('financeSection'),
      items: [
        {
          label: t('tuition'),
          href: `${basePath}#tuition`,
          icon: Wallet,
          hasSubmenu: true,
          active: false,
        },
      ],
    },
  ];

  const bottomItems: MenuItem[] = [
    {
      label: t('staff'),
      href: `${basePath}#staff`,
      icon: UserCog,
      active: false,
    },
    {
      label: t('settings'),
      href: settingsHref,
      icon: Settings,
      active: isSettingsActive,
    },
    {
      label: t('billing'),
      href: `${basePath}#billing`,
      icon: CreditCard,
      active: false,
    },
    {
      label: t('help'),
      href: `${basePath}#help`,
      icon: HelpCircle,
      active: false,
    },
  ];

  return (
    <aside
      className={cn(
        'relative flex flex-col justify-between border-r border-[#1E293B] bg-[#0B131E] text-slate-300 transition-all duration-300 select-none z-30 shrink-0',
        collapsed ? 'w-20' : 'w-64',
        className,
      )}
    >
      <div className="flex flex-col">
        <div className="flex h-16 items-center px-5 border-b border-[#1E293B]">
          <Logo href={`/${locale}`} size="sm" showText={!collapsed} dark />
        </div>

        <div className="p-3">
          <div className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 hover:border-[#334155] transition-colors cursor-pointer group">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0EA5E9]/15 text-[#0EA5E9] font-bold text-xs">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </div>
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="truncate text-xs font-bold text-white group-hover:text-[#0EA5E9] transition-colors">
                    TyPusEnglish
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-400">
                      <Sparkles className="h-2 w-2" /> Free
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {t('workspaceOwner')}
                    </span>
                  </div>
                </div>
              )}
            </div>
            {!collapsed && <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5 max-h-[calc(100vh-280px)] scrollbar-thin scrollbar-thumb-slate-700">
          {menuSections.map((section, idx) => (
            <div key={idx} className="space-y-1">
              {section.title && !collapsed && (
                <p className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {section.title}
                </p>
              )}
              {section.items.map((item, itemIdx) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={itemIdx}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-current={item.active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold font-heading transition-all duration-150',
                      item.active
                        ? 'bg-[#0EA5E9]/15 text-[#38BDF8] shadow-sm shadow-[#0EA5E9]/10'
                        : 'text-slate-400 hover:bg-[#131E2B] hover:text-white',
                      collapsed && 'justify-center px-2',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        item.active ? 'text-[#38BDF8]' : 'text-slate-400',
                      )}
                    />
                    {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                    {!collapsed && item.hasSubmenu && (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-[#1E293B] p-3 space-y-1 bg-[#0B131E]">
        {bottomItems.map((item, idx) => {
          const Icon = item.icon;
          return (
            <Link
              key={idx}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                item.active
                  ? 'bg-[#0EA5E9]/15 text-[#38BDF8] font-semibold'
                  : 'text-slate-400 hover:bg-[#131E2B] hover:text-white',
                collapsed && 'justify-center px-2',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  item.active ? 'text-[#38BDF8]' : 'text-slate-400',
                )}
              />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? t('expandSidebar') : t('collapseSidebar')}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 hover:bg-[#131E2B] hover:text-white transition-colors',
              collapsed && 'justify-center px-2',
            )}
          >
            {collapsed ? (
              <PanelLeft className="h-4 w-4 text-slate-400" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 text-slate-400" />
                <span className="truncate">{t('collapse')}</span>
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
