import {GenericRequest} from 'verus-typescript-primitives';

import {NetworkFeeSummary} from '#/types/networkFee';

import {API_PREVIEW_SPENDABLE_KEY_CLAIM, NATIVE, POST} from '../../../utils/constants';
import {getApiData} from '../../callCreator';

import {SpendableKeyCurrency} from './discoverSpendableKeyClaims';

export const previewSpendableKeyClaim = async (
  chainId: string,
  request: GenericRequest,
  detailIndex: number,
  password: string,
  destinationAddress: string,
  expectedCurrencies: SpendableKeyCurrency[],
  expectedIdentities: string[],
  privateAddress?: string | null
): Promise<NetworkFeeSummary> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_PREVIEW_SPENDABLE_KEY_CLAIM,
      {
        chainTicker: chainId,
        request: request.toBuffer().toString('hex'),
        detailIndex,
        password,
        destinationAddress,
        privateAddress,
        expectedCurrencies: expectedCurrencies.map(({currencyId, name, amount}) => ({
          currencyId,
          name,
          amount,
        })),
        expectedIdentities,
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
