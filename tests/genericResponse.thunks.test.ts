/** @jest-environment node */
import {
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  AuthenticationResponseDetails,
  AuthenticationResponseOrdinalVDXFObject,
  CompactIAddressObject,
  GenericRequest,
  GenericResponse,
  SaplingPaymentAddress,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {signGenericResponse} from '#/rpc/calls/GenericResponse/signGenericResponse';

import {finalizeGenericRequest} from '../src/redux/reducers/genericResponse/genericResponse.thunks';

// Factories keep the real daemon calls (and the store they load) out of the test.
jest.mock('#/rpc/calls/GenericResponse/signGenericResponse', () => ({signGenericResponse: jest.fn()}));
// Sending the reply closes the window; that part isn't under test.
jest.mock('#/redux/reducers/rpc/rpcSlice', () => ({completeRequest: jest.fn()}));

const mockedSign = jest.mocked(signGenericResponse);

const CHAIN_ID = 'VRSCTEST';
const SYSTEM = 'iJhCezBExJHvtyH3fGhNnt2NhU4Ztkf2yq';
const SIGNER = 'i5f5njYtso65186mo5WHMkRme9YG6hrZE2';
const REQUEST_ID = 'i5w5MuNik5NtLcYmNzcvaoixooEebB6MGV';
const REPLY_ADDRESS =
  'zs1anxaua04mnl7dz2mjpflhw0mt73uxy9rjac53lgduk02kh3lnf0hxufk9d76j5uep5j55f5h5rk';

const createRequest = (withReplyAddress: boolean) => {
  const request = new GenericRequest({
    details: [
      new AuthenticationRequestOrdinalVDXFObject({data: new AuthenticationRequestDetails()}),
    ],
    requestID: CompactIAddressObject.fromAddress(REQUEST_ID),
    encryptResponseToAddress: withReplyAddress
      ? SaplingPaymentAddress.fromAddressString(REPLY_ADDRESS)
      : undefined,
  });
  request.setIsTestnet();
  return request;
};

// The state the details screens leave behind: one answered detail and the chosen identity.
const getState = () => {
  const detail = new AuthenticationResponseOrdinalVDXFObject({
    data: new AuthenticationResponseDetails({
      requestID: CompactIAddressObject.fromAddress(REQUEST_ID),
    }),
  });

  return {
    genericResponse: {
      ids: [0],
      entities: {0: {index: 0, hexBuffer: detail.toBuffer().toString('hex')}},
    },
    identity: {activeIdentity: {identity: {systemid: SYSTEM, identityaddress: SIGNER}}},
  } as unknown as RootState;
};

describe('finalizeGenericRequest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedSign.mockImplementation(async (_chainId, response) => response);
  });

  it('should send Desktop the plain reply even when the request asks for encryption', async () => {
    const request = createRequest(true);

    await finalizeGenericRequest(request, CHAIN_ID)(jest.fn(), getState, undefined);

    const sent = mockedSign.mock.calls[0][1] as GenericResponse;
    expect(sent.detailsAreEncrypted()).toBe(false);
    expect(sent.details).toHaveLength(1);
    expect(sent.isTestnet()).toBe(true);
    expect(sent.requestHash).toEqual(request.getRawDataSha256());
  });

  it('should send a plain reply when the request names no address', async () => {
    await finalizeGenericRequest(createRequest(false), CHAIN_ID)(jest.fn(), getState, undefined);

    expect((mockedSign.mock.calls[0][1] as GenericResponse).detailsAreEncrypted()).toBe(false);
  });
});
