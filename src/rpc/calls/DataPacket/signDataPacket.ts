import {GenericRequest, SignatureJsonDataInterface} from 'verus-typescript-primitives';

import {API_SIGN_DATA_PACKET, NATIVE, POST} from '../../../utils/constants';
import {getApiData} from '../../callCreator';

// Desktop reads the item (signable objects first, then statements) from the request, shows it in
// its own approval and returns its signature.
export const signDataPacket = async (
  chainId: string,
  request: GenericRequest,
  detailIndex: number,
  objectIndex: number,
  address: string
): Promise<SignatureJsonDataInterface> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_SIGN_DATA_PACKET,
      {
        chainTicker: chainId,
        request: request.toBuffer().toString('hex'),
        detailIndex,
        objectIndex,
        address,
      },
      POST,
      true
    );
    if (res.msg !== 'success') throw new Error(res.result);
    else return res.result;
  } catch (e) {
    console.error(e.message);
    throw new Error(e.message);
  }
};
