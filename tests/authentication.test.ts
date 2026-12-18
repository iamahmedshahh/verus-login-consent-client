import BN from 'bn.js';
import {
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  GenericRequest,
} from 'verus-typescript-primitives';

import {
  assertAuthenticationRequestNotExpired,
  generateAuthenticationResponse,
} from '../src/features/Authentication/authentication';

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
  describe('assertAuthenticationRequestNotExpired', () => {
    it('should pass when the request has no expiry time', () => {
      expect(() => assertAuthenticationRequestNotExpired(createAuthDetail(), NOW)).not.toThrow();
    });

    it('should pass before the expiry time', () => {
      expect(() =>
        assertAuthenticationRequestNotExpired(createAuthDetail(NOW + 1), NOW)
      ).not.toThrow();
    });

    it('should throw at and after the expiry time', () => {
      for (const expiryTime of [NOW, NOW - 1]) {
        expect(() =>
          assertAuthenticationRequestNotExpired(createAuthDetail(expiryTime), NOW)
        ).toThrow('Authentication request has expired.');
      }
    });
  });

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

    it('should not answer a request that expired while the window was open', async () => {
      jest.useFakeTimers({now: (NOW + 601) * 1000});

      await expect(generateAuthenticationResponse(createRequest(NOW + 600), 0)).rejects.toThrow(
        'Authentication request has expired.'
      );
    });
  });
});
