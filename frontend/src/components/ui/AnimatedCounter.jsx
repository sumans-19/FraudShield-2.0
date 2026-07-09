import { useEffect, useRef } from 'react';
import { animate } from 'framer-motion';

export default function AnimatedCounter({
  value,
  duration = 1.5,
  prefix = '',
  suffix = '',
  decimals = 0,
}) {
  const ref = useRef(null);
  const prevValue = useRef(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const controls = animate(prevValue.current, value, {
      duration,
      ease: 'easeOut',
      onUpdate(v) {
        if (decimals > 0) {
          node.textContent = `${prefix}${v.toFixed(decimals)}${suffix}`;
        } else {
          node.textContent = `${prefix}${Math.round(v).toLocaleString()}${suffix}`;
        }
      },
    });

    prevValue.current = value;
    return () => controls.stop();
  }, [value, duration, prefix, suffix, decimals]);

  return <span ref={ref}>{prefix}0{suffix}</span>;
}
