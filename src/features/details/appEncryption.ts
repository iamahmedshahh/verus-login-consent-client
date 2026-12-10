import {
  AppEncryptionRequestDetails,
  AppEncryptionRequestOrdinalVDXFObject,
  DataDescriptor,
  DataResponseDetails,
  DataResponseOrdinalVDXFObject,
  GenericRequest,
  OrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {executeAppEncryptionRequest} from '#/rpc/calls/executeAppEncryptionRequest';
import {Identity} from '#/types/identity';

export async function prepareAppEncryptionDetail(ordinal: OrdinalVDXFObject): Promise<void> {
  if (!(ordinal instanceof AppEncryptionRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not an AppEncryptionRequestOrdinalVDXFObject.');
  }

  const detail: AppEncryptionRequestDetails = ordinal.data;

  if (!detail.isValid()) {
    throw new Error('Invalid app encryption request detail.');
  }
}

export async function generateAppEncryptionResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
): Promise<DataResponseOrdinalVDXFObject> {
  const ordinalWrapper = request.details[detailIndex];

  if (!(ordinalWrapper instanceof AppEncryptionRequestOrdinalVDXFObject)) {
    throw new Error('Detail is not an AppEncryptionRequestOrdinalVDXFObject.');
  }

  const requestDetail: AppEncryptionRequestDetails = ordinalWrapper.data;

  // checkGenericRequest refuses these already. Like Verus Mobile, the keys are never sent unencrypted.
  if (!requestDetail.hasEncryptResponseToAddress()) {
    throw new Error('App encryption requests must specify encryptResponseToAddress.');
  }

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
