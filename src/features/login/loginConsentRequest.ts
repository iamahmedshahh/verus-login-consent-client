import {LoginConsentRequest} from 'verus-typescript-primitives';

import {verifyLoginRequest} from '#/rpc/calls/verifyRequest';

// Checks a login consent request for validity and throws errors for any issues found
export const checkLoginConsentRequest = async (
  chainId: string,
  request: LoginConsentRequest,
  provisioningCapability: string | null = null
) => {
  const verificationCheck = await verifyLoginRequest(chainId, request, provisioningCapability);
  if (!verificationCheck.verified) {
    throw new Error(verificationCheck.message);
  }
};
