import React from 'react';
import { Notice } from '../../components/common/sections';

/**
 * Honest auth labelling, shown on every auth screen.
 * Accounts are real server accounts on the VeriCheck backend (/auth/*);
 * the session token is kept in this device's secure keychain storage.
 */
export const SERVER_ACCOUNT_MESSAGE =
  'Server account: sign-in is checked by the VeriCheck backend, and your '
  + 'session token is stored in this device\'s secure keychain — never as '
  + 'plain text. The backend must be running to sign in.';

export default function ServerAccountNotice() {
  return <Notice tone="info" message={SERVER_ACCOUNT_MESSAGE} />;
}
