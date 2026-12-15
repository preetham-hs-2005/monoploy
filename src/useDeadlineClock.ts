import { useEffect, useState } from "react";

export function useDeadlineClock(deadline?: number | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline) return;
    let timer: number;
    const update = () => {
      const now = Date.now();
      setNow(now);
      const remaining = deadline * 1000 - now;
      if (remaining > 0) timer = window.setTimeout(update, (remaining % 1000 || 1000) + 5);
    };
    update();
    return () => clearTimeout(timer);
  }, [deadline]);
  return now;
}
