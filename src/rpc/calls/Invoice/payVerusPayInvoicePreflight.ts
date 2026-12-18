import {GenericRequest} from 'verus-typescript-primitives';

import {API_PAY_VERUSPAY_INVOICE_PREFLIGHT, NATIVE, POST} from '../../../utils/constants';
import {getApiData} from '../../callCreator';

// A sendcurrency source (R*, *, or a VerusID's i-address) and its balance in the invoice currency.
export interface VerusPayInvoiceSource {
  source: string;
  name: string;
  balance: string;
  nativeBalance: string;
}

// amount, destination, address and source are null until the payer picks them.
export interface VerusPayInvoicePayment {
  currency: string;
  currencyId: string;
  amount: string | null;
  destination: string | null;
  address: string | null;
  tag?: string;
  source: string | null;
  sourceName: string | null;
  networkFee: string | null;
}

export interface VerusPayInvoicePreflight {
  payment: VerusPayInvoicePayment;
  sources: VerusPayInvoiceSource[];
  expiryHeight: number | null;
  blockHeight: number;
}

// amount and destination are only used when the invoice lets the payer choose them.
export const payVerusPayInvoicePreflight = async (
  chainId: string,
  request: GenericRequest,
  detailIndex: number,
  amount?: string,
  destination?: string,
  source?: string
): Promise<VerusPayInvoicePreflight> => {
  try {
    const res = await getApiData(
      NATIVE,
      API_PAY_VERUSPAY_INVOICE_PREFLIGHT,
      {
        chainTicker: chainId,
        request: request.toBuffer().toString('hex'),
        detailIndex,
        amount,
        destination,
        source,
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
