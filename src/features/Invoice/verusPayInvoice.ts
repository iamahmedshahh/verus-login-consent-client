import {VerusPayInvoiceDetailsOrdinalVDXFObject} from 'verus-typescript-primitives';

import {payVerusPayInvoicePreflight} from '#/rpc/calls/Invoice/payVerusPayInvoicePreflight';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

export const validateVerusPayInvoiceDetail: DetailValidator = async (ordinal, request, chainId) => {
  detailOfType(ordinal, VerusPayInvoiceDetailsOrdinalVDXFObject);

  await payVerusPayInvoicePreflight(chainId, request, request.details.indexOf(ordinal));
};
