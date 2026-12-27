import { useEffect, useState } from 'react';

const RESEND_WAIT_SECONDS = 30;

/**
 * Counts down the seconds until another code may be requested. 0 means it is allowed now.
 * `justSent` starts it at once, for a screen that opens right after a code was sent.
 */
export function useResendWait(justSent = false) {
  const [wait, setWait] = useState(justSent ? RESEND_WAIT_SECONDS : 0);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return { wait, startWait: (seconds = RESEND_WAIT_SECONDS) => setWait(seconds), clearWait: () => setWait(0) };
}
