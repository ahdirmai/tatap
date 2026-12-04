import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { DemoAccess } from './components/DemoAccess';
import { FaqSection } from './components/FaqSection';
import { FinalCta } from './components/FinalCta';
import { Footer, type LegalDocType } from './components/Footer';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { LegalModal } from './components/LegalModal';
import { Navbar } from './components/Navbar';
import { NotFound } from './components/NotFound';
import { PillarsSection } from './components/PillarsSection';
import { ProblemSolution } from './components/ProblemSolution';
import { ServiceModes } from './components/ServiceModes';
import { SHOW_DEMO_ACCESS, type ServiceModeId } from './data/content';

const NeedsAdvisor = lazy(() =>
  import('./components/NeedsAdvisor').then((module) => ({ default: module.NeedsAdvisor }))
);

function isHomePath(pathname: string): boolean {
  return pathname === '/' || pathname === '' || pathname === '/index.html';
}

export function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [selectedMode, setSelectedMode] = useState<ServiceModeId | undefined>(undefined);
  const [preselectNonce, setPreselectNonce] = useState<number>(0);
  const [activeLegal, setActiveLegal] = useState<LegalDocType | null>(null);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleGoHome = useCallback(() => {
    window.history.pushState({}, '', '/');
    setPathname('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectMode = useCallback((modeId: ServiceModeId) => {
    setSelectedMode(modeId);
    setPreselectNonce((n) => n + 1);
    const advisorEl = document.getElementById('advisor');
    if (advisorEl) {
      advisorEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  if (!isHomePath(pathname)) {
    return <NotFound onGoHome={handleGoHome} />;
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#0F172A]">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-[#0F172A] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lompat ke konten utama
      </a>

      <Navbar />

      <main id="konten-utama">
        <Hero />
        <ProblemSolution />
        <PillarsSection />
        <ServiceModes selectedMode={selectedMode} onSelectMode={handleSelectMode} />
        <Suspense
          fallback={
            <div id="advisor" className="py-16 md:py-20 px-4 sm:px-6">
              <div className="mx-auto max-w-6xl rounded-3xl bg-white border border-slate-200 p-8 md:p-12 bento-shadow">
                <p className="text-sm font-semibold text-[#52606F]">Memuat asisten kebutuhan…</p>
              </div>
            </div>
          }
        >
          <NeedsAdvisor preselectedMode={selectedMode} preselectNonce={preselectNonce} />
        </Suspense>
        <HowItWorks />
        {SHOW_DEMO_ACCESS && <DemoAccess />}
        <FaqSection />
        <FinalCta />
      </main>

      <Footer onOpenLegal={setActiveLegal} />
      <LegalModal activeDoc={activeLegal} onClose={() => setActiveLegal(null)} />
    </div>
  );
}

export default App;
