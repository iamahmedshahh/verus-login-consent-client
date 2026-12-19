import BN from 'bn.js';
import {
  GenericRequest,
  OrdinalVDXFObject,
  SpendableKeyDetails,
  SpendableKeyDetailsOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {extractSpendableKeyData} from '../src/features/SpendableKey/spendableKeyDataExtractors';

// Built like a Verus Mobile gift card, then read back the way Desktop hands deeplinks to this client.
const giftCardRequest = (details: SpendableKeyDetails): GenericRequest => {
  const uri = new GenericRequest({
    details: [new SpendableKeyDetailsOrdinalVDXFObject({data: details})],
    flags: GenericRequest.FLAG_IS_TESTNET,
  }).toWalletDeeplinkUri();

  const request = new GenericRequest();
  request.fromBuffer(GenericRequest.fromWalletDeeplinkUri(uri).toBuffer());
  return request;
};

describe('extractSpendableKeyData', () => {
  it('does not require a password for a plain gift card', () => {
    const request = giftCardRequest(new SpendableKeyDetails({data: Buffer.alloc(32)}));

    expect(extractSpendableKeyData(request, 0)).toEqual({requiresPassword: false});
  });

  it('requires a password for an encrypted gift card', () => {
    const request = giftCardRequest(
      new SpendableKeyDetails({
        data: Buffer.alloc(76),
        encryptionFormat: SpendableKeyDetails.ENCRYPTION_FORMAT_SALTED_TAGGED_AES_256_GCM,
        KDFIters: new BN(100000),
        encrypted: true,
        containsKDFIters: true,
      })
    );

    expect(extractSpendableKeyData(request, 0)).toEqual({requiresPassword: true});
  });

  it('throws when the detail is not a spendable key', () => {
    const request = {details: [new OrdinalVDXFObject()]} as unknown as GenericRequest;

    expect(() => extractSpendableKeyData(request, 0)).toThrow(
      'Ordinal is not a SpendableKeyDetailsOrdinalVDXFObject.'
    );
  });
});
