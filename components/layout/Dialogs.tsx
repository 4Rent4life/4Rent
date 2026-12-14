'use client';
// Mounts every site-wide dialog once (sign-in, finish sign-up, "יש להתחבר קודם", guide, legal,
// share, publish, side panel, identity check needed / done). Which one is open lives in the store: useStore().dialogs.
import { AuthDialog } from '@/components/auth/AuthDialogs';
import { CompleteProfileDialog } from '@/components/auth/CompleteProfileDialog';
import { GateDialog } from '@/components/auth/GateDialog';
import { GuideDialog } from '@/components/info/GuideDialog';
import { LegalDialog } from '@/components/info/LegalDialog';
import { ShareDialog } from '@/components/item/ShareDialog';
import { PublishDialog } from '@/components/publish/PublishDialog';
import { SidePanel } from '@/components/account/SidePanel';
import { IdentityDialog } from '@/components/identity/IdentityDialog';
import { VerifiedDialog } from '@/components/identity/VerifiedDialog';

export function Dialogs() {
  return (
    <>
      <GuideDialog />
      <PublishDialog />
      <SidePanel />
      <AuthDialog />
      <GateDialog />
      <CompleteProfileDialog />
      <ShareDialog />
      <IdentityDialog />
      <VerifiedDialog />
      <LegalDialog />{/* last, so it opens on top of the sign-up form */}
    </>
  );
}
