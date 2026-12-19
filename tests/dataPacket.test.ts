import BN from 'bn.js';
import {
  DataDescriptor,
  DataPacketRequestDetails,
  DataPacketRequestOrdinalVDXFObject,
  GenericRequest,
  SignatureData,
  SignatureDataKey,
  SignatureJsonDataInterface,
  VdxfUniValue,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {signDataPacket} from '#/rpc/calls/DataPacket/signDataPacket';

import {generateDataPacketResponse, getSignableObjectBuffer} from '../src/features/DataPacket/dataPacket';

jest.mock('#/rpc/calls/DataPacket/signDataPacket');

const mockedSignDataPacket = jest.mocked(signDataPacket);

const CHAIN_ID = 'VRSCTEST';
const SYSTEM = 'iJhCezBExJHvtyH3fGhNnt2NhU4Ztkf2yq';
const SIGNER = 'i5f5njYtso65186mo5WHMkRme9YG6hrZE2';
const AGREEMENT = 'Rental agreement: Flat 4B, 12 months.';
const STATEMENT = 'I agree to the rental agreement.';

const getState = () =>
  ({
    chainMetadata: {chainId: CHAIN_ID},
    identity: {activeIdentity: {identity: {identityaddress: SIGNER}}},
  }) as unknown as RootState;

const createRequest = (details: {
  signableObjects: Array<DataDescriptor | string>;
  statements?: string[];
}) => {
  const detail = new DataPacketRequestDetails({flags: new BN(0), ...details});
  detail.setFlags();
  detail.flags = detail.flags.or(DataPacketRequestDetails.FLAG_FOR_USERS_SIGNATURE);

  return new GenericRequest({details: [new DataPacketRequestOrdinalVDXFObject({data: detail})]});
};

describe('dataPacket', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Like Desktop's answer: the daemon's signature data for the item at that index.
    mockedSignDataPacket.mockImplementation(
      async (_chainId, _request, _detailIndex, objectIndex) =>
        ({
          version: 1,
          systemid: SYSTEM,
          hashtype: 5,
          signaturehash: String(objectIndex).padEnd(64, '0'),
          identityid: SIGNER,
          signaturetype: 1,
          signature: Buffer.alloc(73, 1).toString('base64'),
        }) as SignatureJsonDataInterface
    );
  });

  describe('getSignableObjectBuffer', () => {
    it('should use the UTF-8 bytes of a text', () => {
      expect(getSignableObjectBuffer('é')).toEqual(Buffer.from([0xc3, 0xa9]));
    });

    it('should use the whole serialized descriptor', () => {
      const descriptor = new DataDescriptor({objectdata: Buffer.from('descriptor')});

      expect(getSignableObjectBuffer(descriptor)).toEqual(descriptor.toBuffer());
    });
  });

  describe('generateDataPacketResponse', () => {
    it('should ask Desktop to sign the item by its place in the request', async () => {
      const request = createRequest({signableObjects: [AGREEMENT]});

      await generateDataPacketResponse(request, 0, getState);

      expect(mockedSignDataPacket).toHaveBeenCalledTimes(1);
      expect(mockedSignDataPacket).toHaveBeenCalledWith(CHAIN_ID, request, 0, 0, SIGNER);
    });

    it('should sign the statements after the signable objects, one signature each', async () => {
      const descriptor = new DataDescriptor({objectdata: Buffer.from('descriptor')});

      const response = await generateDataPacketResponse(
        createRequest({signableObjects: [AGREEMENT, descriptor], statements: [STATEMENT]}),
        0,
        getState
      );

      expect(mockedSignDataPacket.mock.calls.map(([, , , objectIndex]) => objectIndex)).toEqual([
        0, 1, 2,
      ]);

      const signatures = new VdxfUniValue();
      signatures.fromBuffer(response!.data.data.objectdata as Buffer);

      expect(signatures.values).toHaveLength(3);
      for (const value of signatures.values) {
        expect(value[SignatureDataKey.vdxfid]).toBeInstanceOf(SignatureData);
      }
    });
  });
});
