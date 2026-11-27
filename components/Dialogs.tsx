'use client';
import { AccountDialog, AuthDialog, GateDialog } from './AuthDialogs';
import { GuideDialog } from './GuideDialog';
import { ItemDialog } from './ItemDialog';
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
    </>
  );
}
