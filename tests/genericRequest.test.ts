import BN from 'bn.js';
import {
  GenericRequest,
  SPENDABLE_KEY_DETAILS_VDXF_ORDINAL,
  VERUSPAY_INVOICE_DETAILS_VDXF_ORDINAL,
} from 'verus-typescript-primitives';

import {validateRequestDetails} from '#/features/details/detailNavigation';
import {RootState} from '#/redux/store';
import {verifyGenericRequest} from '#/rpc/calls/GenericRequest/verifyGenericRequest';

import {checkGenericRequest} from '../src/features/genericRequest/genericRequest';

// TODO: Create a better structure for testing and redo these test cases to
// thoroughly test the verifyGenericRequest function.
const UNKNOWN_DETAIL_TYPE = new BN(0);

jest.mock('#/features/details/detailNavigation');
jest.mock('#/rpc/calls/GenericRequest/verifyGenericRequest');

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
          {type: VERUSPAY_INVOICE_DETAILS_VDXF_ORDINAL},
          {type: SPENDABLE_KEY_DETAILS_VDXF_ORDINAL},
        ],
      });

      await expect(
        checkGenericRequest(chainId, mockRequest, createMockGetState())
      ).resolves.not.toThrow();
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
});
