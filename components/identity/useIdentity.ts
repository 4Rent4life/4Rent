'use client';
// Reads whether the signed-in user still has to verify their identity, each time `active`
// turns true (a dialog opens) or `again` changes (the database refused for want of a check).
// Until the answer arrives it returns null and nothing is blocked here (the database still checks).
import { useEffect, useState } from 'react';
import { loadIdentity, type Identity } from '@/lib/identity';

export function useIdentity(active: boolean, again = 0): Identity | null {
  const [id, setId] = useState<Identity | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    loadIdentity().then(r => { if (live) setId(r); }).catch(() => { /* the database still checks */ });
    return () => { live = false; };
  }, [active, again]);
  return id;
}
