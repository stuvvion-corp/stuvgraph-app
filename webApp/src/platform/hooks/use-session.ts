import { useEffect, useState } from 'react';
import type { SessionSnapshot } from 'sharedLogic';
import { session } from '@/platform/session';

export function useSession() {
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  useEffect(() => {
    const stop = session.observe(setSnapshot);
    return () => stop();
  }, []);
  return snapshot;
}
