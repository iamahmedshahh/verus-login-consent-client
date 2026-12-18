import BN from 'bn.js';
import {
  AppEncryptionRequestDetails,
  AppEncryptionRequestOrdinalVDXFObject,
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  CompactIAddressObject,
  CREATE_WALLET_BACKUP_DETAILS_VDXF_ORDINAL,
  GenericRequest,
  IDENTITY_CREDENTIAL_PLAINLOGIN,
  OrdinalVDXFObject,
  SaplingPaymentAddress,
  SPENDABLE_KEY_DETAILS_VDXF_ORDINAL,
  UserDataRequestDetails,
  UserDataRequestOrdinalVDXFObject,
  VERUSPAY_INVOICE_DETAILS_VDXF_ORDINAL,
} from 'verus-typescript-primitives';

import {validateRequestDetails} from '#/features/details/detailNavigation';
import {RootState} from '#/redux/store';
import {verifyGenericRequest} from '#/rpc/calls/verifyGenericRequest';
import {Identity} from '#/types/identity';

import {assertRequestNamesReplyAddresses, checkGenericRequest} from './genericRequest';

// TODO: Create a better structure for testing and redo these test cases to
// thoroughly test the verifyGenericRequest function.
const UNKNOWN_DETAIL_TYPE = new BN(0);

jest.mock('#/features/details/detailNavigation');
jest.mock('#/rpc/calls/verifyGenericRequest');

const mockedVerifyGenericRequest = jest.mocked(verifyGenericRequest);

type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

interface MockRequestOverrides {
  isValidVersion?: boolean;
  version?: BN;
  details?: Array<{type: BN; eq?: (other: BN) => boolean}>;
  isSigned?: boolean;
  hasMultiDetails?: boolean;
  hasAppOrDelegatorID?: boolean;
  signature?: {
    identityID: {
      toIAddress: () => string;
    };
  };
}

function createMockRequest(overrides: MockRequestOverrides = {}): GenericRequest {
  const details = (overrides.details ?? [{type: UNKNOWN_DETAIL_TYPE}]).map(d => ({
    ...d,
    type: {
      ...d.type,
      eq: d.eq ?? ((other: BN) => d.type.eq(other)),
    },
  }));

  return {
    isValidVersion: jest.fn().mockReturnValue(overrides.isValidVersion ?? true),
    version: overrides.version ?? new BN(1),
    details,
    isSigned: jest.fn().mockReturnValue(overrides.isSigned ?? false),
    hasMultiDetails: jest.fn().mockReturnValue(overrides.hasMultiDetails ?? false),
    hasAppOrDelegatorID: jest.fn().mockReturnValue(overrides.hasAppOrDelegatorID ?? false),
    signature: overrides.signature,
  } as unknown as GenericRequest;
}

function createMockGetState(stateOverrides: DeepPartial<RootState> = {}): () => RootState {
  const state: DeepPartial<RootState> = {
    identity: {identities: [], ...stateOverrides.identity},
    ...stateOverrides,
  };
  return jest.fn().mockReturnValue(state);
}

describe('genericRequest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('checkGenericRequest', () => {
    const chainId = 'VRSCTEST';

    it('should throw error for invalid version', async () => {
      const mockRequest = createMockRequest({
        isValidVersion: false,
        version: new BN(999),
      });

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'The request version 999 is unsupported.'
      );
    });

    it('should throw error for request with no details', async () => {
      const mockRequest = createMockRequest({details: []});

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'The request contains no details.'
      );
    });

    it('should throw error for unsigned multi-detail request with a detail that needs a signature', async () => {
      const mockRequest = createMockRequest({
        isSigned: false,
        hasMultiDetails: true,
        details: [{type: SPENDABLE_KEY_DETAILS_VDXF_ORDINAL}, {type: UNKNOWN_DETAIL_TYPE}],
      });

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'The request is not signed.'
      );
    });

    it('should throw error for unsigned request that is not a VerusPay invoice', async () => {
      const mockRequest = createMockRequest({
        isSigned: false,
        hasMultiDetails: false,
        details: [{type: UNKNOWN_DETAIL_TYPE}],
      });

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'The request is not signed.'
      );
    });

    it('should allow unsigned VerusPay invoice', async () => {
      const mockRequest = createMockRequest({
        isSigned: false,
        hasMultiDetails: false,
        details: [{type: VERUSPAY_INVOICE_DETAILS_VDXF_ORDINAL}],
      });

      await expect(
        checkGenericRequest(chainId, mockRequest, createMockGetState())
      ).resolves.not.toThrow();
    });

    it('should allow unsigned spendable key', async () => {
      const mockRequest = createMockRequest({
        isSigned: false,
        details: [{type: SPENDABLE_KEY_DETAILS_VDXF_ORDINAL}],
      });

      await expect(
        checkGenericRequest(chainId, mockRequest, createMockGetState())
      ).resolves.not.toThrow();
    });

    it('should allow unsigned request when every detail can be unsigned', async () => {
      const mockRequest = createMockRequest({
        isSigned: false,
        hasMultiDetails: true,
        details: [
          {type: CREATE_WALLET_BACKUP_DETAILS_VDXF_ORDINAL},
          {type: SPENDABLE_KEY_DETAILS_VDXF_ORDINAL},
        ],
      });

      await expect(
        checkGenericRequest(chainId, mockRequest, createMockGetState())
      ).resolves.not.toThrow();
    });

    it('should throw error for unsigned spendable key with app or delegated ID', async () => {
      const mockRequest = createMockRequest({
        isSigned: false,
        hasAppOrDelegatorID: true,
        details: [{type: SPENDABLE_KEY_DETAILS_VDXF_ORDINAL}],
      });

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'The request has an app or delegated ID and must be signed.'
      );
    });

    it('should verify signature for signed request', async () => {
      const mockRequest = createMockRequest({isSigned: true});
      mockedVerifyGenericRequest.mockResolvedValue({
        verified: true,
        message: 'Signature is valid',
      });

      await checkGenericRequest(chainId, mockRequest, createMockGetState());

      expect(mockedVerifyGenericRequest).toHaveBeenCalledWith(chainId, mockRequest, null);
    });

    it("should verify with Desktop's provisioning capability when it has one", async () => {
      const mockRequest = createMockRequest({isSigned: true});
      const capability = 'ab'.repeat(32);
      mockedVerifyGenericRequest.mockResolvedValue({verified: true});

      await checkGenericRequest(chainId, mockRequest, createMockGetState(), capability);

      expect(mockedVerifyGenericRequest).toHaveBeenCalledWith(chainId, mockRequest, capability);
    });

    it('should throw error if signature verification fails', async () => {
      const mockRequest = createMockRequest({isSigned: true});
      mockedVerifyGenericRequest.mockResolvedValue({
        verified: false,
        message: 'Invalid signature',
      });

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'Invalid signature'
      );
    });

    it('should verify signing identity exists for request with appOrDelegatorID', async () => {
      const signingIdentityAddress = 'iTestIdentity123@';
      const toIAddress = jest.fn().mockReturnValue(signingIdentityAddress);

      const mockRequest = createMockRequest({
        isSigned: true,
        hasAppOrDelegatorID: true,
        signature: {identityID: {toIAddress}},
      });

      mockedVerifyGenericRequest.mockResolvedValue({verified: true});

      const mockIdentity: Partial<Identity> = {
        identity: {identityaddress: signingIdentityAddress} as Identity['identity'],
      };

      const mockGetState = createMockGetState({
        identity: {identities: [mockIdentity as Identity]},
      });

      await checkGenericRequest(chainId, mockRequest, mockGetState);

      expect(mockGetState).toHaveBeenCalled();
      expect(toIAddress).toHaveBeenCalled();
    });

    it('should throw error if signing identity not in wallet for appOrDelegatorID', async () => {
      const signingIdentityAddress = 'iTestIdentity123@';
      const differentIdentityAddress = 'iDifferentIdentity456@';

      const mockRequest = createMockRequest({
        isSigned: true,
        hasAppOrDelegatorID: true,
        signature: {
          identityID: {toIAddress: jest.fn().mockReturnValue(signingIdentityAddress)},
        },
      });

      mockedVerifyGenericRequest.mockResolvedValue({verified: true});

      const mockIdentity: Partial<Identity> = {
        identity: {identityaddress: differentIdentityAddress} as Identity['identity'],
      };

      const mockGetState = createMockGetState({
        identity: {identities: [mockIdentity as Identity]},
      });

      await expect(checkGenericRequest(chainId, mockRequest, mockGetState)).rejects.toThrow(
        'The signing identity is not in the wallet, so having an app or delegated ID is not allowed.'
      );
    });

    it('should pass for signed request without appOrDelegatorID', async () => {
      const mockRequest = createMockRequest({
        isSigned: true,
        hasAppOrDelegatorID: false,
      });

      mockedVerifyGenericRequest.mockResolvedValue({verified: true});

      const mockGetState = createMockGetState();

      await checkGenericRequest(chainId, mockRequest, mockGetState);

      expect(mockedVerifyGenericRequest).toHaveBeenCalledWith(chainId, mockRequest, null);
      expect(mockGetState).not.toHaveBeenCalled();
    });

    it('should validate every detail when the request opens', async () => {
      const mockRequest = createMockRequest({isSigned: true, hasAppOrDelegatorID: false});

      mockedVerifyGenericRequest.mockResolvedValue({verified: true});

      await checkGenericRequest(chainId, mockRequest, createMockGetState());

      expect(validateRequestDetails).toHaveBeenCalledWith(mockRequest, chainId);
    });

    it('should refuse the request when a detail is invalid', async () => {
      const mockRequest = createMockRequest({isSigned: true, hasAppOrDelegatorID: false});

      mockedVerifyGenericRequest.mockResolvedValue({verified: true});
      jest.mocked(validateRequestDetails).mockRejectedValueOnce(new Error('Invalid detail.'));

      await expect(checkGenericRequest(chainId, mockRequest, createMockGetState())).rejects.toThrow(
        'Invalid detail.'
      );
    });
  });

  describe('assertRequestNamesReplyAddresses', () => {
    const replyAddress = () =>
      SaplingPaymentAddress.fromAddressString(
        'zs1anxaua04mnl7dz2mjpflhw0mt73uxy9rjac53lgduk02kh3lnf0hxufk9d76j5uep5j55f5h5rk'
      );

    const authentication = () =>
      new AuthenticationRequestOrdinalVDXFObject({data: new AuthenticationRequestDetails()});

    const appEncryption = (details: Partial<AppEncryptionRequestDetails> = {}) =>
      new AppEncryptionRequestOrdinalVDXFObject({
        data: new AppEncryptionRequestDetails({
          flags: new BN(0),
          derivationNumber: new BN(0),
          encryptResponseToAddress: replyAddress(),
          ...details,
        }),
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

    const createRequest = (details: OrdinalVDXFObject[], withReplyAddress: boolean) =>
      new GenericRequest({
        details,
        encryptResponseToAddress: withReplyAddress ? replyAddress() : undefined,
      });

    it('should refuse app encryption without an address to encrypt the keys to', () => {
      const request = createRequest(
        [authentication(), appEncryption({encryptResponseToAddress: undefined})],
        false
      );

      expect(() => assertRequestNamesReplyAddresses(request)).toThrow(
        'App encryption requests must specify encryptResponseToAddress.'
      );
    });

    it('should accept app encryption with a secondaryDerivationID, like Verus Mobile', () => {
      const request = createRequest(
        [
          authentication(),
          appEncryption({
            secondaryDerivationID: CompactIAddressObject.fromAddress(
              'i5w5MuNik5NtLcYmNzcvaoixooEebB6MGV'
            ),
          }),
        ],
        false
      );

      expect(() => assertRequestNamesReplyAddresses(request)).not.toThrow();
    });

    it('should refuse a credential request that does not ask for an encrypted reply', () => {
      const request = createRequest([authentication(), credentials()], false);

      expect(() => assertRequestNamesReplyAddresses(request)).toThrow(
        'Credential user data requests must specify encryptResponseToAddress.'
      );
    });

    it('should accept a login that names both addresses, like VerusSky sends', () => {
      const request = createRequest([authentication(), credentials(), appEncryption()], true);

      expect(() => assertRequestNamesReplyAddresses(request)).not.toThrow();
    });
  });
});
