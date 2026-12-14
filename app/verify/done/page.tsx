// Didit sends the visitor back here after the identity check (see components/identity/VerifyDone).
import { VerifyDone } from '@/components/identity/VerifyDone';

export const metadata = { title: 'אימות זהות | 4Rent', robots: { index: false } };

export default function Page() {
  return <VerifyDone />;
}
