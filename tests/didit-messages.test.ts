// Reading the identity check's frame messages (lib/didit-messages.ts).
import { describe, expect, it } from 'vitest';
import { completedStatus, DIDIT_ORIGIN, embeddedUrl, readDiditMessage } from '@/lib/didit-messages';

describe('readDiditMessage', () => {
  it('reads the events DiditFrame acts on', () => {
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:ready', data: { sessionId: 'x' } })).toBe('ready');
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:started' })).toBe('ready');
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:completed', data: { sessionId: 'x', status: 'Approved' } })).toBe('completed');
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:cancelled' })).toBe('closed');
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:close_request' })).toBe('closed');
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:error', data: { error: 'camera_access_denied' } })).toBe('camera');
  });
  it('ignores other errors, other events and other origins', () => {
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:error', data: { error: 'network_error' } })).toBeNull();
    expect(readDiditMessage(DIDIT_ORIGIN, { type: 'didit:step_completed', data: { step: 'id' } })).toBeNull();
    expect(readDiditMessage('https://evil.example', { type: 'didit:completed' })).toBeNull();
    expect(readDiditMessage(DIDIT_ORIGIN, 'didit:completed')).toBeNull();
    expect(readDiditMessage(DIDIT_ORIGIN, null)).toBeNull();
  });
});

describe('embeddedUrl', () => {
  it('asks for the embedded layout and keeps the rest of the link', () => {
    expect(embeddedUrl('https://verify.didit.me/session/AbC123')).toBe('https://verify.didit.me/session/AbC123?sdk_presentation=embedded');
    expect(embeddedUrl('https://verify.didit.me/session/AbC123?lang=he')).toBe('https://verify.didit.me/session/AbC123?lang=he&sdk_presentation=embedded');
  });
  it('leaves a link it cannot read as it is', () => {
    expect(embeddedUrl('not a link')).toBe('not a link');
  });
});

describe('completedStatus', () => {
  it('reads the status Didit sends with completed', () => {
    expect(completedStatus(DIDIT_ORIGIN, { type: 'didit:completed', data: { sessionId: 'x', status: 'Approved' } })).toBe('Approved');
  });
  it('ignores other events and other origins', () => {
    expect(completedStatus(DIDIT_ORIGIN, { type: 'didit:ready', data: { status: 'Approved' } })).toBeNull();
    expect(completedStatus('https://evil.example', { type: 'didit:completed', data: { status: 'Approved' } })).toBeNull();
  });
});
