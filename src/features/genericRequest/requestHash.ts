import {GenericRequest} from 'verus-typescript-primitives';
import {hasAppAuthorizationRequest} from 'verusid-ts-client';

export const requestHashOf = (request: GenericRequest): Buffer =>
  request.getRawDataSha256(hasAppAuthorizationRequest(request));
