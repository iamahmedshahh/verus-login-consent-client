import {
  CompactIAddressObject,
  GenericRequest,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  IdentityUpdateResponseOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {executeIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest';

import {generateIdentityUpdateResponse} from '../src/features/IdentityUpdate/identityUpdate';

jest.mock('#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest');

const mockedExecute = jest.mocked(executeIdentityUpdateRequest);

const REQUEST_ID = 'i5f5njYtso65186mo5WHMkRme9YG6hrZE2';
const TXID = 'ab'.repeat(32);

const updateRequest = () => {
  const detail = IdentityUpdateRequestDetails.fromCLIJson(
    {name: 'sub', parent: REQUEST_ID, primaryaddresses: ['RBKBg2ceBN1JS9srLgWpQXEE9ojNBt7dBF']},
    {requestid: CompactIAddressObject.fromAddress(REQUEST_ID).toJson()}
  );

  return {
    detail,
    request: new GenericRequest({
      details: [new IdentityUpdateRequestOrdinalVDXFObject({data: detail})],
    }),
  };
};

const stateWith = (labels: Record<number, string>) => () =>
  ({
    chainMetadata: {chainId: 'VRSCTEST'},
    genericRequest: {shownNetworkFee: {labels}},
  }) as unknown as RootState;

describe('identity update fee', () => {
  beforeEach(() => {
    mockedExecute.mockReset();
  });

  it('sends the fee the screen showed', async () => {
    const {detail, request} = updateRequest();
    mockedExecute.mockResolvedValue(TXID);

    const response = await generateIdentityUpdateResponse(
      request,
      0,
      stateWith({0: '0.0001 VRSCTEST'})
    );

    expect(mockedExecute).toHaveBeenCalledTimes(1);
    expect(mockedExecute).toHaveBeenCalledWith('VRSCTEST', detail, '0.0001 VRSCTEST');
    expect(response).toBeInstanceOf(IdentityUpdateResponseOrdinalVDXFObject);
  });

  it('uses the fee of its own request part', async () => {
    const {detail, request} = updateRequest();
    mockedExecute.mockResolvedValue(TXID);

    await generateIdentityUpdateResponse(
      request,
      0,
      stateWith({0: '0.0002 VRSCTEST', 1: '0.0009 VRSCTEST'})
    );

    expect(mockedExecute).toHaveBeenCalledWith('VRSCTEST', detail, '0.0002 VRSCTEST');
  });

  it('refuses to update before a fee was shown', async () => {
    const {request} = updateRequest();

    await expect(generateIdentityUpdateResponse(request, 0, stateWith({}))).rejects.toThrow(
      'Review the network fee before updating the identity.'
    );
    expect(mockedExecute).not.toHaveBeenCalled();
  });

  it('passes on a changed fee from Desktop', async () => {
    const {request} = updateRequest();
    mockedExecute.mockRejectedValue(new Error('The network fee changed. Review the update again.'));

    await expect(
      generateIdentityUpdateResponse(request, 0, stateWith({0: '0.0001 VRSCTEST'}))
    ).rejects.toThrow('The network fee changed. Review the update again.');
  });
});
