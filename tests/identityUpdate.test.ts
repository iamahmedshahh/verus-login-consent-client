import {
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  CompactIAddressObject,
  DATA_TYPE_STRING,
  GenericRequest,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  IdentityUpdateResponseOrdinalVDXFObject,
  toIAddress,
  VerifiableSignatureData,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {executeIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest';
import {previewIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/previewIdentityUpdateRequest';

import {generateIdentityUpdateResponse, validateIdentityUpdateDetail} from '../src/features/IdentityUpdate/identityUpdate';

jest.mock('#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest');
jest.mock('#/rpc/calls/IdentityUpdate/previewIdentityUpdateRequest');

const mockedExecute = jest.mocked(executeIdentityUpdateRequest);
const mockedPreview = jest.mocked(previewIdentityUpdateRequest);

const CHAIN_ID = 'VRSCTEST';
const SYSTEM = toIAddress('VRSCTEST');
const SIGNER = toIAddress('lab', 'VRSCTEST');
const SECOND_PRIMARY = 'RMmo5QHeivFRXkXBbphZdRk29hi7pfE3aV';
const TXID = 'ab'.repeat(32);

const note = (key: string) => ({contentmultimap: {[key]: [{[DATA_TYPE_STRING.vdxfid]: 'note'}]}});

const createUpdate = (changes: object = {}) =>
  new IdentityUpdateRequestOrdinalVDXFObject({
    data: IdentityUpdateRequestDetails.fromCLIJson(
      {name: 'sub', parent: SIGNER, ...changes},
      {requestid: CompactIAddressObject.fromAddress(SIGNER).toJson()}
    ),
  });

const createRequest = (update: IdentityUpdateRequestOrdinalVDXFObject) => {
  const request = new GenericRequest({
    details: [update],
    signature: new VerifiableSignatureData({
      version: VerifiableSignatureData.DEFAULT_VERSION,
      systemID: CompactIAddressObject.fromAddress(SYSTEM),
      identityID: CompactIAddressObject.fromAddress(SIGNER),
    }),
  });
  request.setIsTestnet();
  return request;
};

describe('identityUpdate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateIdentityUpdateDetail', () => {
    it("should ask Desktop's preview about the update", async () => {
      const update = createUpdate(note('lab.vrsctest::lab.note'));
      mockedPreview.mockResolvedValue(
        {} as Awaited<ReturnType<typeof previewIdentityUpdateRequest>>
      );

      await expect(
        validateIdentityUpdateDetail(update, createRequest(update), CHAIN_ID)
      ).resolves.toBeUndefined();
      expect(mockedPreview).toHaveBeenCalledWith(CHAIN_ID, update.data);
    });

    it("should pass Desktop's refusal through", async () => {
      const update = createUpdate(note('someone.vrsctest::lab.note'));
      mockedPreview.mockRejectedValue(new Error('Cannot update with key not in signer namespace'));

      await expect(
        validateIdentityUpdateDetail(update, createRequest(update), CHAIN_ID)
      ).rejects.toThrow('Cannot update with key not in signer namespace');
    });

    it('should refuse a detail that is not an identity update', async () => {
      const update = createUpdate();
      const other = new AuthenticationRequestOrdinalVDXFObject({
        data: new AuthenticationRequestDetails({
          requestID: CompactIAddressObject.fromAddress(SIGNER),
        }),
      });

      await expect(
        validateIdentityUpdateDetail(other, createRequest(update), CHAIN_ID)
      ).rejects.toThrow('The request detail has an unexpected type.');
      expect(mockedPreview).not.toHaveBeenCalled();
    });
  });

  describe('generateIdentityUpdateResponse', () => {
    it('should send the network fee Desktop showed for the update', async () => {
      const update = createUpdate({primaryaddresses: [SECOND_PRIMARY]});
      const request = createRequest(update);
      const getState = () =>
        ({
          chainMetadata: {chainId: CHAIN_ID},
          genericRequest: {shownNetworkFee: {labels: {0: '0.0001 VRSCTEST'}}},
        }) as unknown as RootState;

      mockedExecute.mockResolvedValue(TXID);

      const response = await generateIdentityUpdateResponse(request, 0, getState);

      expect(mockedExecute).toHaveBeenCalledWith(CHAIN_ID, update.data, '0.0001 VRSCTEST');
      expect(response).toBeInstanceOf(IdentityUpdateResponseOrdinalVDXFObject);
    });
  });
});
