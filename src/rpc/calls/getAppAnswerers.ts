import {GenericRequest} from 'verus-typescript-primitives';

import {requestHashOf} from '#/features/genericRequest/requestHash';
import {AppAnswerersState} from '#/redux/reducers/genericRequest/appAnswerersSlice';
import {getApiData} from '#/rpc/callCreator';
import {API_APP_ANSWERERS, NATIVE, POST} from '#/utils/constants';

export const getAppAnswerers = async (
  chainId: string,
  request: GenericRequest,
  identities: string[]
): Promise<AppAnswerersState> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_APP_ANSWERERS,
      {
        chainTicker: chainId,
        requestHash: requestHashOf(request).toString('hex'),
        identities,
      },
      POST,
      true
    );
    if (res.msg !== 'success') throw new Error(res.result);
    else return res.result as AppAnswerersState;
  } catch (e) {
    console.error(e.message);
    throw new Error(e.message);
  }
};
