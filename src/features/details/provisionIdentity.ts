import {
  OrdinalVDXFObject,
  ProvisionIdentityDetailsOrdinalVDXFObject,
} from 'verus-typescript-primitives';

export function validateProvisionIdentityDetail(ordinal: OrdinalVDXFObject): void {
  if (!(ordinal instanceof ProvisionIdentityDetailsOrdinalVDXFObject)) {
    throw new Error('Ordinal is not an ProvisionIdentityDetailsOrdinalVDXFObject.');
  }

  const detail = ordinal.data;

  if (!detail.isValid()) {
    throw new Error('ProvisionIdentityDetails is not valid.');
  }
}
