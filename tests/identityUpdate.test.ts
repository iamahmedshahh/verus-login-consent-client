import {
  CompactIAddressObject,
  DATA_TYPE_STRING,
  GenericRequest,
  IDENTITY_CREDENTIAL,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  IdentityUpdateResponseOrdinalVDXFObject,
  toIAddress,
  VerifiableSignatureData,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {getChainInfo} from '#/rpc/calls/chainInfo';
import {executeIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest';
import {getIdentity} from '#/rpc/calls/getIdentity';
import {Identity} from '#/types/identity';

import {generateIdentityUpdateResponse, validateIdentityUpdateDetail} from '../src/features/IdentityUpdate/identityUpdate';

jest.mock('#/rpc/calls/chainInfo');
jest.mock('#/rpc/calls/getIdentity');
jest.mock('#/rpc/calls/executeIdentityUpdateRequest');

const mockedGetChainInfo = jest.mocked(getChainInfo);
const mockedGetIdentity = jest.mocked(getIdentity);
const mockedExecute = jest.mocked(executeIdentityUpdateRequest);

const CHAIN_ID = 'VRSCTEST';
const SYSTEM = toIAddress('VRSCTEST');
const SIGNER = toIAddress('lab', 'VRSCTEST');
const PRIMARY = 'RBKBg2ceBN1JS9srLgWpQXEE9ojNBt7dBF';
const SECOND_PRIMARY = 'RMmo5QHeivFRXkXBbphZdRk29hi7pfE3aV';
const TXID = 'ab'.repeat(32);

const note = (key: string) => ({contentmultimap: {[key]: [{[DATA_TYPE_STRING.vdxfid]: 'note'}]}});

const createUpdate = (changes: object = {}, conditions: object = {}) =>
  new IdentityUpdateRequestOrdinalVDXFObject({
    data: IdentityUpdateRequestDetails.fromCLIJson(
      {name: 'sub', parent: SIGNER, ...changes},
      {requestid: CompactIAddressObject.fromAddress(SIGNER).toJson(), ...conditions}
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

const currentIdentity = (identity: object = {}, canspendfor = true) =>
  ({
    txid: TXID,
    canspendfor,
    identity: {flags: 0, primaryaddresses: [PRIMARY], minimumsignatures: 1, ...identity},
  }) as unknown as Identity;

const validate = (update: IdentityUpdateRequestOrdinalVDXFObject) =>
  validateIdentityUpdateDetail(update, createRequest(update), CHAIN_ID);

describe('identityUpdate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetChainInfo.mockResolvedValue({chainid: SYSTEM, blocks: 1000});
    mockedGetIdentity.mockResolvedValue(currentIdentity());
  });

  describe('validateIdentityUpdateDetail', () => {
    it("should accept a key under the signer's full name", async () => {
      await expect(validate(createUpdate(note('lab.vrsctest::lab.note')))).resolves.toBeUndefined();
    });

    it('should refuse a key under the short name, which is a top-level ID', async () => {
      await expect(validate(createUpdate(note('lab::lab.note')))).rejects.toThrow(
        'Cannot update with key not in signer namespace (key namespace is lab@)'
      );
    });

    it('should refuse a key under another identity', async () => {
      await expect(validate(createUpdate(note('someone.vrsctest::lab.note')))).rejects.toThrow(
        'Cannot update with key not in signer namespace'
      );
    });

    it('should refuse a bare key address it does not know', async () => {
      const unknownKey = toIAddress('unknown.key', 'VRSCTEST');

      await expect(validate(createUpdate(note(unknownKey)))).rejects.toThrow(
        `Cannot update with unknown key ${unknownKey}`
      );
    });

    it('should let known keys through', async () => {
      await expect(
        validate(createUpdate(note(IDENTITY_CREDENTIAL.vdxfid)))
      ).resolves.toBeUndefined();
    });

    it('should refuse an update for another network', async () => {
      await expect(validate(createUpdate({}, {systemid: toIAddress('VRSC')}))).rejects.toThrow(
        'The identity update request is for a different network.'
      );
    });

    it('should accept a multisig update when the wallet can sign for the identity', async () => {
      await expect(
        validate(createUpdate({primaryaddresses: [PRIMARY, SECOND_PRIMARY], minimumsignatures: 2}))
      ).resolves.toBeUndefined();
    });

    it('should refuse an identity the wallet cannot sign for', async () => {
      mockedGetIdentity.mockResolvedValue(currentIdentity({}, false));

      await expect(validate(createUpdate({primaryaddresses: [SECOND_PRIMARY]}))).rejects.toThrow(
        'The available wallet keys cannot satisfy'
      );
    });

    it('should refuse a signature rule the identity could never meet', async () => {
      await expect(
        validate(createUpdate({primaryaddresses: [PRIMARY, PRIMARY], minimumsignatures: 1}))
      ).rejects.toThrow('This update lists the same primary address more than once.');
      await expect(
        validate(createUpdate({primaryaddresses: [PRIMARY], minimumsignatures: 2}))
      ).rejects.toThrow(
        'This update would need more signatures than the identity has primary addresses.'
      );
      await expect(validate(createUpdate({minimumsignatures: 14}))).rejects.toThrow(
        'Required signatures must be between 1 and 13.'
      );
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
