import {ProvisionIdentityDetailsOrdinalVDXFObject} from 'verus-typescript-primitives';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

export const validateProvisionIdentityDetail: DetailValidator = ordinal => {
  detailOfType(ordinal, ProvisionIdentityDetailsOrdinalVDXFObject);
};
