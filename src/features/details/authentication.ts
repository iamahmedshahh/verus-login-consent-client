import BN from 'bn.js';
import {
  AppEncryptionRequestOrdinalVDXFObject,
  AuthenticationRequestDetails,
  AuthenticationRequestOrdinalVDXFObject,
  AuthenticationResponseDetails,
  AuthenticationResponseOrdinalVDXFObject,
  GenericRequest,
  OrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {detailAdded, selectDetailById} from '#/redux/reducers/genericRequest/authenticationSlice';
import {AppDispatch, RootState} from '#/redux/store';
import {unixToDate} from '#/utils/math';

import {getConstraintLabel, resolveConstraintFriendlyNames} from './constraintUtils';

function getExpiryLabel(authRequestDetail: AuthenticationRequestDetails): string | null {
  if (!authRequestDetail.hasExpiryTime()) return null;
  return unixToDate(authRequestDetail.expiryTime.toNumber());
}

// Same rule and wording as Verus Mobile (authenticationRequestValidator.js).
export function assertAuthenticationRequestNotExpired(
  authRequestDetail: AuthenticationRequestDetails,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): void {
  if (!authRequestDetail.hasExpiryTime()) return;

  if (authRequestDetail.expiryTime.lte(new BN(nowSeconds))) {
    throw new Error('Authentication request has expired.');
  }
}

export function validateAuthenticationDetail(ordinal: OrdinalVDXFObject): void {
  if (!(ordinal instanceof AuthenticationRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not an AuthenticationRequestOrdinalVDXFObject.');
  }

  if (!ordinal.data.isValid()) {
    throw new Error('AuthenticationRequestDetails is not valid.');
  }

  assertAuthenticationRequestNotExpired(ordinal.data);
}

export async function prepareAuthenticationDetail(
  ordinal: OrdinalVDXFObject,
  detailIndex: number,
  dispatch: AppDispatch,
  getState: () => RootState
): Promise<void> {
  const authDetail = (ordinal as AuthenticationRequestOrdinalVDXFObject).data;

  const state = getState();

  // Prevent re-running if this detail has already been prepped.
  const existingDetail = selectDetailById(state, detailIndex);
  if (existingDetail) {
    return;
  }

  const chainId = state.chainMetadata.chainId;
  const signerIdentity = state.signatureInfo.signedBy;
  const signingRevocationIdentity = state.signatureInfo.signingRevocationIdentity;
  const signingRecoveryIdentity = state.signatureInfo.signingRecoveryIdentity;

  const constraints = authDetail?.recipientConstraints ?? [];
  const expiryLabel = getExpiryLabel(authDetail);

  let constraintsLabels: string[] = [];

  if (constraints.length > 0) {
    const friendlyNames = await resolveConstraintFriendlyNames(
      chainId,
      constraints,
      signerIdentity,
      signingRevocationIdentity,
      signingRecoveryIdentity
    );
    constraintsLabels = constraints.map(constraint =>
      getConstraintLabel(constraint, friendlyNames)
    );
  }

  dispatch(
    detailAdded({
      index: detailIndex,
      constraintsLabels,
      expiryLabel,
    })
  );
}

export async function generateAuthenticationResponse(
  request: GenericRequest,
  detailIndex: number
): Promise<AuthenticationResponseOrdinalVDXFObject | null> {
  const ordinalWrapper = request.details[detailIndex];

  if (!(ordinalWrapper instanceof AuthenticationRequestOrdinalVDXFObject)) {
    throw new Error('Detail is not an AuthenticationRequestOrdinalVDXFObject.');
  }

  const authRequestDetail = ordinalWrapper.data;

  // Checked again here: the user may have left the window open past the expiry.
  assertAuthenticationRequestNotExpired(authRequestDetail);

  if (request.details.some(detail => detail instanceof AppEncryptionRequestOrdinalVDXFObject)) {
    return null;
  }

  const authResponseDetail = new AuthenticationResponseOrdinalVDXFObject({
    data: new AuthenticationResponseDetails({
      requestID: request.requestID ? request.requestID : authRequestDetail.requestID,
    }),
  });

  return authResponseDetail;
}
