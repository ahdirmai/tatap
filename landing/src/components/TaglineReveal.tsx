import { useEffect, useRef, useState } from 'react';
import { TAGLINE_TEXT } from '../data/content';

const WORDS = TAGLINE_TEXT.split(' ');

export function TaglineReveal() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [litCount, setLitCount] = useState<number>(0);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setLitCount(WORDS.length);
      return;
    }

    let isNearViewport = false;
    let rafId: number | null = null;

    const computeLitWords = () => {
      rafId = null;
      const rect = node.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 800;

      // Start illuminating as the section enters the lower 82% of viewport,
      // finish illuminating as its center reaches the upper 28% of viewport.
      const startY = viewportHeight * 0.84;
      const endY = viewportHeight * 0.24;
      const progress = (startY - rect.top) / (startY - endY + rect.height * 0.35);
      const clamped = Math.max(0, Math.min(1, progress));
      const nextCount = Math.round(clamped * WORDS.length);

      setLitCount((prev) => (prev === nextCount ? prev : nextCount));
    };

    const scheduleUpdate = () => {
      if (!isNearViewport || rafId !== null) return;
      rafId = window.requestAnimationFrame(computeLitWords);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isNearViewport = entry.isIntersecting;
          if (entry.isIntersecting) {
            computeLitWords();
          } else {
            const rect = entry.boundingClientRect;
            if (rect.top < 0) {
              setLitCount(WORDS.length);
            }
          }
        }
      },
      { rootMargin: '120px 0px 120px 0px', threshold: 0 }
    );

    observer.observe(node);
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    computeLitWords();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Pernyataan nilai utama TATAP"
      className="py-20 md:py-24 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <div className="rounded-3xl bg-white border border-slate-200 px-6 py-16 sm:px-10 md:px-16 md:py-24 bento-shadow">
          <div className="mx-auto max-w-[680px]">
            <p className="text-xs font-semibold text-[#64748B] mb-6">
              Janji layanan TATAP
            </p>
            <p className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-tight text-[#0F172A]">
              {WORDS.map((word, index) => {
                const isLit = index < litCount;
                return (
                  <span
                    key={`${word}-${index}`}
                    className={`inline-block mr-3 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isLit ? 'opacity-100' : 'opacity-25'
                    }`}
                  >
                    {word}
                  </span>
                );
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
