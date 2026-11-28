'use client';
import { AccountDialog, AuthDialog, GateDialog } from './AuthDialogs';
import { GuideDialog } from './GuideDialog';
import { ItemDialog } from './ItemDialog';
import { LegalDialog } from './LegalDialog';
import { PublishDialog } from './PublishDialog';
import { SidePanel } from './SidePanel';

export function Dialogs() {
  return (
    <>
      <GuideDialog />
      <ItemDialog />
      <PublishDialog />
      <SidePanel />
      <AccountDialog />
      <AuthDialog />
      <GateDialog />
      <LegalDialog />{/* last, so it opens on top of the sign-up form */}
    </>
  );
}
