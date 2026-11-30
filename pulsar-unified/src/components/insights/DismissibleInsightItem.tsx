import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

const EXIT_DURATION_MS = 250;

/** Retains an already visible card briefly after confirmed dismissal. */
export function DismissibleInsightItem({ identity, dismissed, children }: { identity: string; dismissed: boolean; children: ReactNode }) {
  const [exit, setExit] = useState({ identity, finished: dismissed });
  const finished = exit.identity === identity ? exit.finished : dismissed;
  const itemRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (exit.identity !== identity || !dismissed) {
      setExit(previous => previous.identity === identity && !previous.finished && !dismissed
        ? previous
        : { identity, finished: dismissed });
      return;
    }
    if (finished) return;
    if (itemRef.current?.contains(document.activeElement)) {
      document.getElementById('insights-heading')?.focus();
    }
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setExit({ identity, finished: true }), reducedMotion ? 0 : EXIT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [identity, dismissed, finished, exit.identity]);

  if (dismissed && finished) return null;
  return (
    <li ref={itemRef} className={dismissed ? 'insight-exit' : undefined} aria-hidden={dismissed || undefined} inert={dismissed || undefined}>
      <div className="insight-exit-content">{children}</div>
    </li>
  );
}
