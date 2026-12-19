import {GenericRequest} from 'verus-typescript-primitives';

import {requestHashOf} from '#/features/genericRequest/requestHash';
import {getApiData} from '#/rpc/callCreator';
import {
  API_APPROVE_APP_AUTHORIZATION,
  API_USE_APP_AUTHORIZATION,
  NATIVE,
  POST,
} from '#/utils/constants';

export const approveAppAuthorization = async (
  chainId: string,
  request: GenericRequest,
  identity: string,
  networkFee: string | null,
  alreadyApproved = false
): Promise<{grantID: string; txid: string | null}> => {
  try {
    const requestHash = requestHashOf(request).toString('hex');
    const res = await getApiData(
      NATIVE,
      alreadyApproved ? API_USE_APP_AUTHORIZATION : API_APPROVE_APP_AUTHORIZATION,
      alreadyApproved
        ? {chainTicker: chainId, requestHash, identity}
        : {chainTicker: chainId, requestHash, identity, networkFee},
      POST,
      true
    );
    if (res.msg !== 'success') throw new Error(res.result);
    else return res.result as {grantID: string; txid: string | null};
  } catch (e) {
    console.error(e.message);
    throw new Error(e.message);
  }
};
