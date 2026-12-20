import React from 'react';
import { Notice } from '../../components/common/sections';

/**
 * Honest auth labelling, shown on every auth screen.
 * The VeriCheck backend has no authentication yet, so this is a local
 * profile only — nothing here creates or checks a server account.
 */
export const LOCAL_PROFILE_MESSAGE =
  'Local profile mode: your account is stored on this device only — the backend has no auth yet. ' +
  'No email is sent and your password is never sent to the verification server.';

export default function LocalProfileNotice() {
  return <Notice tone="warning" message={LOCAL_PROFILE_MESSAGE} />;
}
