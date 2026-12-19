import {createHash} from 'crypto';

import BN from 'bn.js';
import {
  AppEncryptionRequestDetails,
  AppEncryptionRequestOrdinalVDXFObject,
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  CompactIAddressObject,
  Credential,
  DataDescriptor,
  DataPacketRequestDetails,
  DataPacketRequestOrdinalVDXFObject,
  GenericRequest,
  IDENTITY_CREDENTIAL_PLAINLOGIN,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  OrdinalVDXFObject,
  SaplingPaymentAddress,
  SignatureJsonDataInterface,
  UserDataRequestDetails,
  UserDataRequestOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {executeAppEncryptionRequest} from '#/rpc/calls/AppEncryption/executeAppEncryptionRequest';
import {executeIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest';
import {signDataPacket} from '#/rpc/calls/DataPacket/signDataPacket';

import {generateAppEncryptionResponse} from '../src/features/AppEncryption/appEncryption';
import {generateAuthenticationResponse} from '../src/features/Authentication/authentication';
import {generateDataPacketResponse} from '../src/features/DataPacket/dataPacket';
import {generateIdentityUpdateResponse} from '../src/features/IdentityUpdate/identityUpdate';
import {generateUserDataResponse} from '../src/features/UserData/userData';

jest.mock('#/rpc/callCreator', () => ({getApiData: jest.fn()}));
jest.mock('#/rpc/calls/AppEncryption/executeAppEncryptionRequest', () => ({
  executeAppEncryptionRequest: jest.fn(),
}));
jest.mock('#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest', () => ({
  executeIdentityUpdateRequest: jest.fn(),
}));
jest.mock('#/rpc/calls/DataPacket/signDataPacket', () => ({signDataPacket: jest.fn()}));

const CHAIN_ID = 'VRSCTEST';
const SYSTEM = 'iJhCezBExJHvtyH3fGhNnt2NhU4Ztkf2yq';
const USER = 'i5f5njYtso65186mo5WHMkRme9YG6hrZE2';
const REQUEST_ID = 'i5w5MuNik5NtLcYmNzcvaoixooEebB6MGV';
const REPLY_ADDRESS =
  'zs1anxaua04mnl7dz2mjpflhw0mt73uxy9rjac53lgduk02kh3lnf0hxufk9d76j5uep5j55f5h5rk';
const TXID = 'ab'.repeat(32);

const SAME_BYTES_AS_DESKTOP = {
  signIn: '2f6293c47f926b35595f3cd89e9d93ecb2b7cf8d237465d4824b946e9ec8f83f',
  identityUpdate: '8fb6e6872fb6208910c44011eef8d56adcb127deb28ddf88bdd26ac31abda25d',
  dataPacket: '36c08154b81810b5a3e858bbf06c68f7ef4725795db48edfbc7b17bec8e8330f',
  appKeys: '19235aa0d6ee2737975ea209e92e91deac5f6f2dfbe091d45c790160836d3a72',
  savedLogins: '1bcaa9cac9ba28f8cea072e71d4b4a9006572a963c17ca69fcc8e172ae39e2ee',
};

const requestID = () => CompactIAddressObject.fromAddress(REQUEST_ID);

const signature = (index: number) =>
  ({
    version: 1,
    systemid: SYSTEM,
    hashtype: 5,
    signaturehash: String(index).padEnd(64, '0'),
    identityid: USER,
    signaturetype: 1,
    signature: Buffer.alloc(73, 1).toString('base64'),
  }) as SignatureJsonDataInterface;

const sealedKeys = new DataDescriptor({
  flags: DataDescriptor.FLAG_ENCRYPTED_DATA,
  objectdata: Buffer.alloc(48, 3),
  epk: Buffer.alloc(32, 9),
}).toJson();

const login = Credential.fromJson({
  version: 1,
  credentialkey: IDENTITY_CREDENTIAL_PLAINLOGIN.vdxfid,
  credential: ['lab-user', 'secret'],
  scopes: [REQUEST_ID],
}).toJson();

const getState = () =>
  ({
    chainMetadata: {chainId: CHAIN_ID},
    identity: {activeIdentity: {identity: {identityaddress: USER, systemid: SYSTEM}}},
    signatureInfo: {signedBy: {identity: {identityaddress: REQUEST_ID}}},
    genericRequest: {
      userData: {ids: [0], entities: {0: {index: 0, data: [login]}}},
      shownNetworkFee: {labels: {0: 'fee'}},
    },
  }) as unknown as RootState;

const requestOf = (detail: OrdinalVDXFObject) =>
  new GenericRequest({details: [detail], requestID: requestID()});

const sha256 = (detail: OrdinalVDXFObject | null) =>
  createHash('sha256')
    .update((detail as OrdinalVDXFObject).toBuffer())
    .digest('hex');

describe('reply format shared with Desktop', () => {
  beforeEach(() => {
    jest
      .mocked(signDataPacket)
      .mockImplementation(async (_chainId, _request, _index, objectIndex) =>
        signature(objectIndex)
      );
    jest.mocked(executeAppEncryptionRequest).mockResolvedValue(sealedKeys);
    jest.mocked(executeIdentityUpdateRequest).mockResolvedValue(TXID);
  });

  it('should build a sign-in reply with the bytes Desktop expects', async () => {
    const request = requestOf(
      new AuthenticationRequestOrdinalVDXFObject({
        data: new AuthenticationRequestDetails({requestID: requestID()}),
      })
    );

    expect(sha256(await generateAuthenticationResponse(request, 0))).toBe(
      SAME_BYTES_AS_DESKTOP.signIn
    );
  });

  it('should build an identity update reply with the bytes Desktop expects', async () => {
    const request = requestOf(
      new IdentityUpdateRequestOrdinalVDXFObject({
        data: IdentityUpdateRequestDetails.fromCLIJson(
          {name: 'sub', parent: REQUEST_ID},
          {requestid: requestID().toJson()}
        ),
      })
    );

    expect(sha256(await generateIdentityUpdateResponse(request, 0, getState))).toBe(
      SAME_BYTES_AS_DESKTOP.identityUpdate
    );
  });

  it('should build a data packet reply with the bytes Desktop expects', async () => {
    const detail = new DataPacketRequestDetails({
      flags: new BN(0),
      signableObjects: ['I agree'],
      statements: ['Signed by me'],
      requestID: requestID(),
    });
    detail.setFlags();
    detail.flags = detail.flags.or(DataPacketRequestDetails.FLAG_FOR_USERS_SIGNATURE);
    const request = requestOf(new DataPacketRequestOrdinalVDXFObject({data: detail}));

    expect(sha256(await generateDataPacketResponse(request, 0, getState))).toBe(
      SAME_BYTES_AS_DESKTOP.dataPacket
    );
  });

  it('should build an app keys reply with the bytes Desktop expects', async () => {
    const request = requestOf(
      new AppEncryptionRequestOrdinalVDXFObject({
        data: new AppEncryptionRequestDetails({
          flags: new BN(0),
          derivationNumber: new BN(0),
          encryptResponseToAddress: SaplingPaymentAddress.fromAddressString(REPLY_ADDRESS),
          requestID: requestID(),
        }),
      })
    );

    expect(sha256(await generateAppEncryptionResponse(request, 0, getState))).toBe(
      SAME_BYTES_AS_DESKTOP.appKeys
    );
  });

  it('should build a saved logins reply with the bytes Desktop expects', async () => {
    const request = requestOf(
      new UserDataRequestOrdinalVDXFObject({
        data: new UserDataRequestDetails({
          flags: new BN(0),
          searchDataKey: [{[IDENTITY_CREDENTIAL_PLAINLOGIN.vdxfid]: Buffer.alloc(32, 1)}],
          dataType: UserDataRequestDetails.FULL_DATA,
          requestType: UserDataRequestDetails.CREDENTIAL,
          requestID: requestID(),
        }),
      })
    );

    expect(sha256(await generateUserDataResponse(request, 0, getState))).toBe(
      SAME_BYTES_AS_DESKTOP.savedLogins
    );
  });
});
