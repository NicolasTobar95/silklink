import { useEffect, useState } from "react";

/** La hora actual, al minuto: para textos relativos ("hace 5 min") y planes que pasan a "¿Se hizo?" */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
