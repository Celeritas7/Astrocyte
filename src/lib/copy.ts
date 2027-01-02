import { useEffect, useRef, useState } from 'react';

/** Copies a text and remembers for 4 seconds which one it was. `failed` stays until the next try. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async (id: string, text: string) => {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { ok = false; }
    setCopied(ok ? id : null); setFailed(ok ? null : id);
    window.clearTimeout(timer.current);
    if (ok) timer.current = window.setTimeout(() => setCopied(null), 4000);
  };
  return { copied, failed, copy };
}
export const COPY_FAILED = 'Copying did not work here. Press and hold the text to select it.';
