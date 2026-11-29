import * as React from 'react';
import { requireWorkspaceAccess } from '@/modules/accounts/server/access';
import { ParentSidebar } from '@/components/parent/parent-sidebar';
import { ParentTopbar } from '@/components/parent/parent-topbar';
import { getStudentDisplayName } from '@/modules/dashboards/lib/student-helpers';

export default async function ParentLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const user = await requireWorkspaceAccess('parent', locale);
  const displayName = getStudentDisplayName(user, locale === 'en' ? 'Parent' : 'Phụ huynh');

  return (
    <div className="flex min-h-screen w-full bg-[#0B131E] text-slate-200 antialiased font-body">
      {/* Persistent Left Sidebar */}
      <ParentSidebar locale={locale} />

      {/* Main Workspace Frame */}
      <div className="flex flex-1 flex-col min-w-0">
        <ParentTopbar
          locale={locale}
          userName={displayName}
          userRole={locale === 'en' ? 'Parent' : 'Phụ huynh'}
          hasMultipleRoles={user.roles.length > 1}
        />
        <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#0B131E]">
          <div className="mx-auto max-w-7xl space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
