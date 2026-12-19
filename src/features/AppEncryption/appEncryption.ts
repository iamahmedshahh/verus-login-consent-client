import {
  AppEncryptionRequestOrdinalVDXFObject,
  DataDescriptor,
  DataResponseDetails,
  DataResponseOrdinalVDXFObject,
  GenericRequest,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {executeAppEncryptionRequest} from '#/rpc/calls/AppEncryption/executeAppEncryptionRequest';
import {Identity} from '#/types/identity';
import {assertHasPrivateAddress} from '#/utils/identity';

import {detailOfType} from '../details/detailOfType';
import {DetailPrepFunction, DetailValidator} from '../details/types';

export const validateAppEncryptionDetail: DetailValidator = ordinal => {
  detailOfType(ordinal, AppEncryptionRequestOrdinalVDXFObject);
};

export const prepareAppEncryptionDetail: DetailPrepFunction = async (
  _ordinal,
  _detailIndex,
  _dispatch,
  getState
) => {
  const activeIdentity = getState().identity.activeIdentity as Identity | null;

  if (activeIdentity != null) {
    assertHasPrivateAddress(
      activeIdentity,
      `Identity ${activeIdentity.identity.identityaddress} has no private address to derive app keys from.`
    );
  }
};

export async function generateAppEncryptionResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
): Promise<DataResponseOrdinalVDXFObject> {
  const requestDetail = detailOfType(
    request.details[detailIndex],
    AppEncryptionRequestOrdinalVDXFObject
  ).data;

  const state = getState();
  const chainId = state.chainMetadata.chainId;
  const signingIdentity = state.signatureInfo.signedBy;

  const activeIdentity = state.identity.activeIdentity as Identity | null;
  if (!activeIdentity) {
    throw new Error('No active identity available for app encryption.');
  }

  const fromID = activeIdentity.identity.identityaddress;

  let toID: string;

  if (request.appOrDelegatorID) {
    toID = request.appOrDelegatorID.toIAddress();
  } else {
    toID = signingIdentity.identity.identityaddress;
  }

  const encryptedDataDescriptorJson = await executeAppEncryptionRequest(
    chainId,
    requestDetail,
    fromID,
    toID
  );

  const encryptedDataDescriptor = DataDescriptor.fromJson(encryptedDataDescriptorJson);

  const encryptedResponseDetail = new DataResponseDetails({
    requestID: requestDetail.requestID,
    data: encryptedDataDescriptor,
  });

  return new DataResponseOrdinalVDXFObject({
    data: encryptedResponseDetail,
  });
}
