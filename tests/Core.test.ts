import {CompactIAddressObject, IdentityUpdateRequestDetails} from 'verus-typescript-primitives';

import {Identity} from '#/types/identity';

import {describeControlAfterUpdate, planPrimaryAddresses, primaryAddressWarnings} from '../src/screens/LoginConsent/IdentityUpdate/Core';

jest.mock('#/rpc/callCreator', () => ({getApiData: jest.fn()}));

const PARENT = 'i5f5njYtso65186mo5WHMkRme9YG6hrZE2';
const ADDRESS_A = 'RMmo5QHeivFRXkXBbphZdRk29hi7pfE3aV';
const ADDRESS_B = 'RJ1DgGC4x8swhro6wG3iCgphM1pw3qyK4V';
const ADDRESS_C = 'RBKBg2ceBN1JS9srLgWpQXEE9ojNBt7dBF';

const current = (primaryaddresses: string[], minimumsignatures = 1) =>
  ({identity: {primaryaddresses, minimumsignatures}}) as unknown as Identity;

const update = (changes: object) =>
  IdentityUpdateRequestDetails.fromCLIJson(
    {name: 'sub', parent: PARENT, ...changes},
    {requestid: CompactIAddressObject.fromAddress(PARENT).toJson()}
  );

describe('identity update primary address warnings', () => {
  it('should not call swapping the only primary address multisig', () => {
    const plan = planPrimaryAddresses(
      update({primaryaddresses: [ADDRESS_B]}),
      current([ADDRESS_A])
    );
    const wallet = [ADDRESS_A, ADDRESS_B];

    expect(primaryAddressWarnings(plan, wallet)).toEqual([
      `Add primary address ${ADDRESS_B}: This address becomes the only primary address of this ID.`,
      `Remove primary address ${ADDRESS_A}: Removing a primary address changes who can control this ID.`,
    ]);
    expect(describeControlAfterUpdate(plan, wallet)?.description).toBe(
      'After this update, all primary addresses will be in your wallet. 1 signature will be required.'
    );
  });

  it('should say a second primary address makes the ID multisig', () => {
    const plan = planPrimaryAddresses(
      update({primaryaddresses: [ADDRESS_A, ADDRESS_B], minimumsignatures: 2}),
      current([ADDRESS_A])
    );

    expect(primaryAddressWarnings(plan, [ADDRESS_A, ADDRESS_B])).toEqual([
      `Add primary address ${ADDRESS_B}: Adding a primary address makes this ID multisig.`,
    ]);
  });

  it('should say an address joins an ID that is already multisig', () => {
    const plan = planPrimaryAddresses(
      update({primaryaddresses: [ADDRESS_A, ADDRESS_B, ADDRESS_C]}),
      current([ADDRESS_A, ADDRESS_B], 2)
    );

    expect(primaryAddressWarnings(plan, [ADDRESS_A, ADDRESS_B, ADDRESS_C])).toEqual([
      `Add primary address ${ADDRESS_C}: This address joins the primary addresses of this multisig ID.`,
    ]);
  });

  it('should warn when a new address is not in the wallet', () => {
    const plan = planPrimaryAddresses(
      update({primaryaddresses: [ADDRESS_B]}),
      current([ADDRESS_A])
    );

    expect(primaryAddressWarnings(plan, [ADDRESS_A])[0]).toBe(
      `Add primary address ${ADDRESS_B}: This address is not in your wallet. Your wallet will not have enough primary addresses to meet the signature requirement on its own.`
    );
  });
});
