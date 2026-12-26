import { useEffect, useState } from 'react';

export function AnimatedCounter({
  value,
  duration = 650,
  formatter,
}: {
  value: number;
  duration?: number;
  formatter?: (val: number) => string;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const target = Number.isFinite(value) ? value : 0;
    const from = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (target - from) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  const rounded = Math.round(display);
  return <>{formatter ? formatter(display) : rounded.toLocaleString()}</>;
}
