import {
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  CompactIAddressObject,
  GenericRequest,
  RecipientConstraint,
} from 'verus-typescript-primitives';

import {Identity} from '#/types/identity';

import {extractLoginDataV2} from '../src/features/login/loginDataExtractors';

const SYSTEM = 'iJhCezBExJHvtyH3fGhNnt2NhU4Ztkf2yq';
const PARENT = 'iNtjYwzzo1NLjdjtn1KrnXnKJoK9cbhYPd';
const OTHER_PARENT = 'i5w5MuNik5NtLcYmNzcvaoixooEebB6MGV';

const createIdentity = (identityaddress: string, parent: string) =>
  ({
    fullyqualifiedname: `${identityaddress}@`,
    identity: {identityaddress, parent, systemid: SYSTEM},
  }) as unknown as Identity;

const createConstraint = (type: number, address: string) =>
  new RecipientConstraint({
    type,
    identity: new CompactIAddressObject({type: CompactIAddressObject.TYPE_I_ADDRESS, address}),
  });

const createRequest = (recipientConstraints: RecipientConstraint[]) =>
  new GenericRequest({
    details: [
      new AuthenticationRequestOrdinalVDXFObject({
        data: new AuthenticationRequestDetails({recipientConstraints}),
      }),
    ],
  });

describe('loginDataExtractors', () => {
  describe('extractLoginDataV2', () => {
    const underParent = createIdentity('i5f5njYtso65186mo5WHMkRme9YG6hrZE2', PARENT);
    const underOtherParent = createIdentity('i3bCS2hfQXktHXHmXEAxKPeby5cb6Px6Le', OTHER_PARENT);
    const identities = [underParent, underOtherParent];

    it('should keep every identity when there are no constraints', () => {
      const {filterIdentities} = extractLoginDataV2(createRequest([]), 0);

      expect(filterIdentities(identities)).toEqual(identities);
    });

    it('should only keep identities directly under a required parent', () => {
      const {filterIdentities} = extractLoginDataV2(
        createRequest([createConstraint(RecipientConstraint.REQUIRED_PARENT, PARENT)]),
        0
      );

      expect(filterIdentities(identities)).toEqual([underParent]);
    });

    it('should accept any one of several required parents', () => {
      const {filterIdentities} = extractLoginDataV2(
        createRequest([
          createConstraint(RecipientConstraint.REQUIRED_PARENT, PARENT),
          createConstraint(RecipientConstraint.REQUIRED_PARENT, OTHER_PARENT),
        ]),
        0
      );

      expect(filterIdentities(identities)).toEqual(identities);
    });

    it('should require the parent and the ID when both are given', () => {
      const {filterIdentities} = extractLoginDataV2(
        createRequest([
          createConstraint(RecipientConstraint.REQUIRED_PARENT, PARENT),
          createConstraint(
            RecipientConstraint.REQUIRED_ID,
            underOtherParent.identity.identityaddress
          ),
        ]),
        0
      );

      expect(filterIdentities(identities)).toEqual([]);
    });
  });
});
