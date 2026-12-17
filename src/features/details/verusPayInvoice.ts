import {VerusPayInvoiceDetailsOrdinalVDXFObject} from 'verus-typescript-primitives';

import {payVerusPayInvoicePreflight} from '#/rpc/calls/payVerusPayInvoicePreflight';

import {DetailValidator} from './types';

export const validateVerusPayInvoiceDetail: DetailValidator = async (ordinal, request, chainId) => {
  if (!(ordinal instanceof VerusPayInvoiceDetailsOrdinalVDXFObject)) {
    throw new Error('Unable to handle non-invoice detail.');
  }

  await payVerusPayInvoicePreflight(chainId, request, request.details.indexOf(ordinal));
};
