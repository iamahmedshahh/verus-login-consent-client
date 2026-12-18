import {ProvisionIdentityDetailsOrdinalVDXFObject} from 'verus-typescript-primitives';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

export const validateProvisionIdentityDetail: DetailValidator = ordinal => {
  const detail = detailOfType(ordinal, ProvisionIdentityDetailsOrdinalVDXFObject).data;

  if (!detail.isValid()) {
    throw new Error('ProvisionIdentityDetails is not valid.');
  }
};
