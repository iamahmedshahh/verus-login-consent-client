import {GenericRequest} from 'verus-typescript-primitives';

import {requestHashOf} from '#/features/genericRequest/requestHash';
import {getApiData} from '#/rpc/callCreator';
import {NetworkFeeSummary} from '#/types/networkFee';
import {API_PREVIEW_APP_AUTHORIZATION, NATIVE, POST} from '#/utils/constants';

export interface AppAuthorizationPreview extends Partial<NetworkFeeSummary> {
  approved: boolean;
}

export const previewAppAuthorization = async (
  chainId: string,
  request: GenericRequest,
  identity: string
): Promise<AppAuthorizationPreview> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_PREVIEW_APP_AUTHORIZATION,
      {
        chainTicker: chainId,
        requestHash: requestHashOf(request).toString('hex'),
        identity,
      },
      POST,
      true
    );
    if (res.msg !== 'success') throw new Error(res.result);
    else return res.result as AppAuthorizationPreview;
  } catch (e) {
    console.error(e.message);
    throw new Error(e.message);
  }
};
