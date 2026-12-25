import { useEffect, useState } from 'react';

const RESEND_WAIT_SECONDS = 30;

/** Counts down the seconds until another code may be requested. 0 means it is allowed now. */
export function useResendWait() {
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return { wait, startWait: () => setWait(RESEND_WAIT_SECONDS), clearWait: () => setWait(0) };
}
