import BN from 'bn.js';
import {
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  DEST_PKH,
  fromBase58Check,
  GenericRequest,
  TransferDestination,
  VerusPayInvoiceDetails,
  VerusPayInvoiceDetailsOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {payVerusPayInvoicePreflight} from '#/rpc/calls/Invoice/payVerusPayInvoicePreflight';

import {validateRequestDetails} from '../src/features/details/detailNavigation';
import {validateVerusPayInvoiceDetail} from '../src/features/Invoice/verusPayInvoice';

jest.mock('#/rpc/calls/Invoice/payVerusPayInvoicePreflight');

const mockedPreflight = jest.mocked(payVerusPayInvoicePreflight);

const invoice = () =>
  new VerusPayInvoiceDetailsOrdinalVDXFObject({
    data: new VerusPayInvoiceDetails({
      requestedcurrencyid: 'iJhCezBExJHvtyH3fGhNnt2NhU4Ztkf2yq',
      amount: new BN(1000000),
      destination: new TransferDestination({
        type: DEST_PKH,
        destinationBytes: fromBase58Check('RBKBg2ceBN1JS9srLgWpQXEE9ojNBt7dBF').hash,
      }),
    }),
  });

const signIn = () =>
  new AuthenticationRequestOrdinalVDXFObject({data: new AuthenticationRequestDetails({})});

describe('validateVerusPayInvoiceDetail', () => {
  beforeEach(() => {
    mockedPreflight.mockReset();
  });

  it('has Desktop check the invoice at its place in the request', async () => {
    const detail = invoice();
    const request = new GenericRequest({details: [signIn(), detail]});

    await validateVerusPayInvoiceDetail(detail, request, 'VRSCTEST');

    expect(mockedPreflight).toHaveBeenCalledTimes(1);
    expect(mockedPreflight).toHaveBeenCalledWith('VRSCTEST', request, 1);
  });

  it('passes on the reason Desktop refuses an invoice', async () => {
    const detail = invoice();
    const request = new GenericRequest({details: [detail]});
    mockedPreflight.mockRejectedValue(new Error('This invoice has expired.'));

    await expect(validateVerusPayInvoiceDetail(detail, request, 'VRSCTEST')).rejects.toThrow(
      'This invoice has expired.'
    );
  });

  it('refuses a detail that is not an invoice without asking Desktop', async () => {
    const detail = signIn();
    const request = new GenericRequest({details: [detail]});

    await expect(validateVerusPayInvoiceDetail(detail, request, 'VRSCTEST')).rejects.toThrow(
      'The request detail has an unexpected type.'
    );
    expect(mockedPreflight).not.toHaveBeenCalled();
  });

  it('is run for an invoice when a request opens', async () => {
    const detail = invoice();
    const request = new GenericRequest({details: [detail]});
    mockedPreflight.mockRejectedValue(new Error('This invoice has expired.'));

    await expect(validateRequestDetails(request, 'VRSCTEST')).rejects.toThrow(
      'This invoice has expired.'
    );
    expect(mockedPreflight).toHaveBeenCalledWith('VRSCTEST', request, 0);
  });
});
