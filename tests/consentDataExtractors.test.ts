import BN from 'bn.js';
import {
  AppEncryptionRequestDetails,
  AppEncryptionRequestOrdinalVDXFObject,
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  CompactIAddressObject,
  DataPacketRequestDetails,
  DataPacketRequestOrdinalVDXFObject,
  GenericRequest,
  IDENTITY_CREDENTIAL_PLAINLOGIN,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  LoginConsentRequest,
  OrdinalVDXFObject,
  ProvisionIdentityDetails,
  ProvisionIdentityDetailsOrdinalVDXFObject,
  SaplingPaymentAddress,
  SpendableKeyDetails,
  SpendableKeyDetailsOrdinalVDXFObject,
  UserDataRequestDetails,
  UserDataRequestOrdinalVDXFObject,
  VerifiableSignatureData,
  VerusPayInvoiceDetails,
  VerusPayInvoiceDetailsOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {Identity} from '#/types/identity';

import {extractConsentDataV1, extractConsentDataV2} from '../src/features/login/consentDataExtractors';

const SYSTEM = 'iJhCezBExJHvtyH3fGhNnt2NhU4Ztkf2yq';
const SIGNER = 'i5f5njYtso65186mo5WHMkRme9YG6hrZE2';
const APP = 'i5w5MuNik5NtLcYmNzcvaoixooEebB6MGV';
const REPLY_ADDRESS =
  'zs1anxaua04mnl7dz2mjpflhw0mt73uxy9rjac53lgduk02kh3lnf0hxufk9d76j5uep5j55f5h5rk';

const signedBy = {fullyqualifiedname: 'lab.VRSCTEST@'} as unknown as Identity;

const authentication = () =>
  new AuthenticationRequestOrdinalVDXFObject({data: new AuthenticationRequestDetails()});

const appEncryption = () =>
  new AppEncryptionRequestOrdinalVDXFObject({
    data: new AppEncryptionRequestDetails({
      flags: new BN(0),
      derivationNumber: new BN(0),
      encryptResponseToAddress: SaplingPaymentAddress.fromAddressString(REPLY_ADDRESS),
    }),
  });

const dataPacket = () =>
  new DataPacketRequestOrdinalVDXFObject({
    data: new DataPacketRequestDetails({flags: new BN(0), signableObjects: ['I agree']}),
  });

const credentials = () =>
  new UserDataRequestOrdinalVDXFObject({
    data: new UserDataRequestDetails({
      flags: new BN(0),
      searchDataKey: [{[IDENTITY_CREDENTIAL_PLAINLOGIN.vdxfid]: Buffer.alloc(32, 1)}],
      dataType: UserDataRequestDetails.FULL_DATA,
      requestType: UserDataRequestDetails.CREDENTIAL,
    }),
  });

const invoice = () =>
  new VerusPayInvoiceDetailsOrdinalVDXFObject({data: new VerusPayInvoiceDetails()});

const giftCard = () =>
  new SpendableKeyDetailsOrdinalVDXFObject({
    data: new SpendableKeyDetails({data: Buffer.alloc(32)}),
  });

const provisioning = () =>
  new ProvisionIdentityDetailsOrdinalVDXFObject({data: new ProvisionIdentityDetails()});

const updateDetail = IdentityUpdateRequestDetails.fromCLIJson(
  {name: 'sub', parent: SIGNER},
  {requestid: CompactIAddressObject.fromAddress(SIGNER).toJson()}
);
const SUB_ADDRESS = updateDetail.getIdentityAddress(true);
const identityUpdate = () => new IdentityUpdateRequestOrdinalVDXFObject({data: updateDetail});
const subId = {
  fullyqualifiedname: 'sub.lab.VRSCTEST@',
  identity: {identityaddress: SUB_ADDRESS},
} as unknown as Identity;

const createRequest = (
  details: OrdinalVDXFObject[],
  extra: {appOrDelegatorID?: string; replyAddress?: string} = {}
) => {
  const request = new GenericRequest({
    details,
    signature: new VerifiableSignatureData({
      version: VerifiableSignatureData.DEFAULT_VERSION,
      systemID: CompactIAddressObject.fromAddress(SYSTEM),
      identityID: CompactIAddressObject.fromAddress(SIGNER),
    }),
    appOrDelegatorID: extra.appOrDelegatorID
      ? CompactIAddressObject.fromAddress(extra.appOrDelegatorID)
      : undefined,
    encryptResponseToAddress: extra.replyAddress
      ? SaplingPaymentAddress.fromAddressString(extra.replyAddress)
      : undefined,
  });
  request.setIsTestnet();
  return request;
};

describe('consentDataExtractors', () => {
  describe('extractConsentDataV1', () => {
    it('should extract consent data from LoginConsentRequest', () => {
      const mockRequest = {
        system_id: 'iJhCezBExJHvtyH3fSUwhzybVMVcCL9Gjf',
        challenge: {
          requested_access: [{vdxfkey: 'iCVH2MqhgvFiGu3NqcRK9FgDjfRtpQQkCy'}],
          redirect_uris: [{uri: 'https://example.com/callback'}],
        },
      } as unknown as LoginConsentRequest;

      const mockSignedBy = {
        fullyqualifiedname: 'testuser@',
      } as unknown as Identity;

      const result = extractConsentDataV1(mockRequest, mockSignedBy);

      expect(result).toHaveProperty('signerFqn');
      expect(result).toHaveProperty('permissionsLabels');
      expect(result).toHaveProperty('systemId');
      expect(result).toHaveProperty('responseURIsLabels');
      expect(result.systemId).toBe('iJhCezBExJHvtyH3fSUwhzybVMVcCL9Gjf');
      expect(Array.isArray(result.permissionsLabels)).toBe(true);
      expect(Array.isArray(result.responseURIsLabels)).toBe(true);
      expect(result.responseURIsLabels).toEqual(['https://example.com/callback']);
    });
  });

  describe('extractConsentDataV2', () => {
    it('should name the signer and keep the sign-in constraints', () => {
      const preppedAuthDetail = {
        constraintsLabels: ['Required system: VRSCTEST'],
        expiryLabel: 'Wed, Dec 31, 1969, 16:00:00',
      };

      const result = extractConsentDataV2(
        createRequest([authentication()]),
        signedBy,
        0,
        null,
        preppedAuthDetail
      );

      expect(result.title).toBe('Request from lab.VRSCTEST@');
      expect(result.signerFqn).toBe('lab.VRSCTEST@');
      expect(result.systemId).toBe(SYSTEM);
      expect(result.permissionsLabels).toEqual(['Sign-in with VerusID']);
      expect(result.constraintsLabels).toEqual(['Required system: VRSCTEST']);
      expect(result.expiryLabel).toBe('Wed, Dec 31, 1969, 16:00:00');
      expect(result.responseURIsLabels).toEqual([]);
      expect(result.encryptedReplyTo).toBeUndefined();
    });

    it('should list every part of the request, one line each, in order', () => {
      const request = createRequest([
        authentication(),
        appEncryption(),
        dataPacket(),
        credentials(),
        identityUpdate(),
        invoice(),
        giftCard(),
        provisioning(),
      ]);

      const result = extractConsentDataV2(request, signedBy, 0, null, null, [subId]);

      expect(result.title).toBe('Request from lab.VRSCTEST@');
      expect(result.permissionsLabels).toEqual([
        'Sign-in with VerusID',
        'A private encryption address from your identity',
        'Signatures over data',
        'Credential data from your identity',
        'An update to sub.lab.VRSCTEST@',
        'Payment of a VerusPay invoice',
        'Claiming a gift card',
        'Provisioning a new VerusID',
      ]);
    });

    it('should name an identity the wallet does not hold by its address', () => {
      const result = extractConsentDataV2(createRequest([identityUpdate()]), signedBy, 0);

      expect(result.permissionsLabels).toEqual([`An update to ${SUB_ADDRESS}`]);
    });

    it('should add the app the request is on behalf of', () => {
      const app = {fullyqualifiedname: 'app.VRSCTEST@'} as unknown as Identity;

      const result = extractConsentDataV2(
        createRequest([dataPacket()], {appOrDelegatorID: APP}),
        signedBy,
        0,
        app
      );

      expect(result.title).toBe('Request from lab.VRSCTEST@ on behalf of app.VRSCTEST@');
    });

    it('should show where an encrypted reply goes without changing the title', () => {
      const result = extractConsentDataV2(
        createRequest([authentication(), credentials()], {replyAddress: REPLY_ADDRESS}),
        signedBy,
        0
      );

      expect(result.title).toBe('Request from lab.VRSCTEST@');
      expect(result.encryptedReplyTo).toBe(REPLY_ADDRESS);
    });
  });
});
