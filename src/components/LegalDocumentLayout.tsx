import { useEffect, type ReactNode } from 'react';

type LegalDocumentLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
};

const LegalDocumentLayout = ({ title, description, children }: LegalDocumentLayoutProps) => {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} | UNIC`;
    return () => {
      document.title = previousTitle;
    };
  }, [title]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-700">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-5 sm:px-8">
          <a href="/" className="text-xl font-bold tracking-tight text-slate-950" aria-label="UNIC ana sayfa">
            UNIC
          </a>
          <a href="/" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
            Ana sayfaya dön
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-10 border-b border-slate-200 pb-8">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-blue-600">UNIC</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{title}</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600">{description}</p>
          <p className="mt-4 text-sm text-slate-500">Son güncelleme: 7 Aralık 2026</p>
        </div>

        <article className="space-y-8 leading-7 [&_a]:font-medium [&_a]:text-blue-600 [&_a:hover]:text-blue-700 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc [&_p+p]:mt-3">
          {children}
        </article>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-3 px-5 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>© 2026 UNIC. Tüm hakları saklıdır.</span>
          <nav className="flex gap-5" aria-label="Yasal bağlantılar">
            <a href="/privacy-policy" className="hover:text-slate-900">Gizlilik Politikası</a>
            <a href="/terms-of-service" className="hover:text-slate-900">Kullanım Koşulları</a>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default LegalDocumentLayout;
