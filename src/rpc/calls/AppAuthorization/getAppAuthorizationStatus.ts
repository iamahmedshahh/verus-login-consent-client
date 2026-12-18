import {GenericRequest} from 'verus-typescript-primitives';

import {requestHashOf} from '#/features/genericRequest/requestHash';
import {getApiData} from '#/rpc/callCreator';
import {API_APP_AUTHORIZATION_STATUS, NATIVE, POST} from '#/utils/constants';

export const getAppAuthorizationStatus = async (
  chainId: string,
  request: GenericRequest
): Promise<{confirmed: boolean}> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_APP_AUTHORIZATION_STATUS,
      {
        chainTicker: chainId,
        requestHash: requestHashOf(request).toString('hex'),
      },
      POST,
      true
    );
    if (res.msg !== 'success') throw new Error(res.result);
    else return res.result as {confirmed: boolean};
  } catch (e) {
    console.error(e.message);
    throw new Error(e.message);
  }
};
