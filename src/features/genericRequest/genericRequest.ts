import {GenericRequest} from 'verus-typescript-primitives';

import {validateRequestDetails} from '#/features/details/detailNavigation';
import {RootState} from '#/redux/store';
import {verifyGenericRequest} from '#/rpc/calls/GenericRequest/verifyGenericRequest';

/*
 * Checks the validity of a generic request and throws errors for any issues found.
 */
export async function checkGenericRequest(
  chainId: string,
  request: GenericRequest,
  getState: () => RootState,
  provisioningCapability: string | null = null
) {
  if (request.isSigned()) {
    const verificationResult = await verifyGenericRequest(chainId, request, provisioningCapability);
    if (!verificationResult.verified) {
      throw new Error(verificationResult.message);
    }
  }

  await validateRequestDetails(request, chainId);
}
