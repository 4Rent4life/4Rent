'use client';
import { AuthDialog, CompleteProfileDialog, GateDialog } from './AuthDialogs';
import { GuideDialog } from './GuideDialog';
import { LegalDialog } from './LegalDialog';
import { ShareDialog } from './ShareDialog';
import { PublishDialog } from './PublishDialog';
import { SidePanel } from './SidePanel';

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
      <LegalDialog />{/* last, so it opens on top of the sign-up form */}
    </>
  );
}
