import { notFound } from 'next/navigation';
import { ParentSidebar } from '@/components/parent/parent-sidebar';
import { ParentTopbar } from '@/components/parent/parent-topbar';

export const metadata = {
  title: 'TyPusEnglish Parent Preview',
  robots: 'noindex, nofollow',
};

export default function ParentPreviewLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  const locale = params.locale === 'en' ? 'en' : 'vi';

  return (
    <div className="flex min-h-screen w-full bg-[#0B131E] font-body text-slate-200 antialiased">
      <ParentSidebar locale={locale} basePath={`/${locale}/preview/parent`} />
      <div className="flex min-w-0 flex-1 flex-col">
        <ParentTopbar
          locale={locale}
          userName={locale === 'en' ? 'Parent (Preview)' : 'Phụ huynh (Xem thử)'}
          userRole={locale === 'en' ? 'Parent Portal (Preview)' : 'Cổng Phụ Huynh (Xem thử)'}
          isPreview
        />
        <main className="flex-1 overflow-y-auto bg-[#0B131E] p-6 md:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
