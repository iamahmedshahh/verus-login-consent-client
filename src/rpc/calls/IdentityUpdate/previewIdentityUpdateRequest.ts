import {IdentityUpdateRequestDetails} from 'verus-typescript-primitives';

import {getApiData} from '#/rpc/callCreator';
import {NetworkFeeSummary} from '#/types/networkFee';
import {API_PREVIEW_IDENTITY_UPDATE_REQUEST, NATIVE, POST} from '#/utils/constants';

export const previewIdentityUpdateRequest = async (
  chainId: string,
  detail: IdentityUpdateRequestDetails
): Promise<NetworkFeeSummary> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_PREVIEW_IDENTITY_UPDATE_REQUEST,
      {
        chainTicker: chainId,
        detailJSON: detail.toJson(),
      },
      POST,
      true
    );
    if (res.msg !== 'success') throw new Error(res.result);
    else return res.result as NetworkFeeSummary;
  } catch (e) {
    console.error(e.message);
    throw new Error(e.message);
  }
};
