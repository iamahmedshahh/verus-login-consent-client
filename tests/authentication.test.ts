import BN from 'bn.js';
import {
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  GenericRequest,
} from 'verus-typescript-primitives';

import {generateAuthenticationResponse} from '../src/features/Authentication/authentication';

const NOW = 1794500000;

const createAuthDetail = (expiryTime?: number) =>
  new AuthenticationRequestDetails(
    expiryTime == null ? undefined : {expiryTime: new BN(expiryTime)}
  );

const createRequest = (expiryTime?: number) =>
  new GenericRequest({
    details: [new AuthenticationRequestOrdinalVDXFObject({data: createAuthDetail(expiryTime)})],
  });

describe('authentication', () => {
  describe('generateAuthenticationResponse', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it('should answer a request that has not expired', async () => {
      jest.useFakeTimers({now: NOW * 1000});

      await expect(
        generateAuthenticationResponse(createRequest(NOW + 600), 0)
      ).resolves.not.toBeNull();
    });
  });
});
