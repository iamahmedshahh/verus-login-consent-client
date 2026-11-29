import {GenericRequest} from 'verus-typescript-primitives';

import {API_PAY_VERUSPAY_INVOICE, NATIVE, POST} from '../../utils/constants';
import {getApiData} from '../callCreator';

import {VerusPayInvoicePayment} from './payVerusPayInvoicePreflight';

// Desktop shows the payment for approval, checks it still matches the invoice, then sends it.
export const payVerusPayInvoice = async (
  chainId: string,
  request: GenericRequest,
  detailIndex: number,
  payment: VerusPayInvoicePayment
): Promise<{txid: string}> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_PAY_VERUSPAY_INVOICE,
      {
        chainTicker: chainId,
        request: request.toBuffer().toString('hex'),
        detailIndex,
        ...payment,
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
