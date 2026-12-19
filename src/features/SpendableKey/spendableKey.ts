import {
  SpendableKeyDetails,
  SpendableKeyDetailsOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

export const SPENDABLE_KEY_MAX_KDF_ITERS = 1000000;

export const spendableKeyRequiresPassword = (details: SpendableKeyDetails): boolean =>
  details.isEncrypted() || details.usesSaltedTaggedAes256Gcm();

export const validateSpendableKeyDetail: DetailValidator = ordinal => {
  detailOfType(ordinal, SpendableKeyDetailsOrdinalVDXFObject);
};
