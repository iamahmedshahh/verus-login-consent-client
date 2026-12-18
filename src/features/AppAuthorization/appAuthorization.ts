import {
  AppAuthorizationOutcome,
  AppAuthorizationRequestOrdinalVDXFObject,
  AppAuthorizationResponseDetails,
  AppAuthorizationResponseOrdinalVDXFObject,
  GenericRequest,
} from 'verus-typescript-primitives';
import {validateAppAuthorizationRequest} from 'verusid-ts-client';

import {RootState} from '#/redux/store';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

export const validateAppAuthorizationDetail: DetailValidator = (ordinal, request) => {
  detailOfType(ordinal, AppAuthorizationRequestOrdinalVDXFObject);

  validateAppAuthorizationRequest(request);
};

export async function generateAppAuthorizationResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
): Promise<AppAuthorizationResponseOrdinalVDXFObject> {
  detailOfType(request.details[detailIndex], AppAuthorizationRequestOrdinalVDXFObject);

  if (getState().genericRequest.appAuthorization.confirmed[detailIndex] !== true) {
    throw new Error('The approval is not confirmed yet.');
  }

  return new AppAuthorizationResponseOrdinalVDXFObject({
    data: new AppAuthorizationResponseDetails({outcome: AppAuthorizationOutcome.SUCCESS}),
  });
}
