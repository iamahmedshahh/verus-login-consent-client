import {
  AppEncryptionRequestDetails,
  AppEncryptionRequestOrdinalVDXFObject,
  DataDescriptor,
  DataResponseDetails,
  DataResponseOrdinalVDXFObject,
  GenericRequest,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {executeAppEncryptionRequest} from '#/rpc/calls/executeAppEncryptionRequest';
import {Identity} from '#/types/identity';
import {assertHasPrivateAddress} from '#/utils/identity';

import {DetailPrepFunction, DetailValidator} from './types';

const MAX_ENCRYPTION_INDEX = 2147483647;

const assertEncryptionIndex = (
  value: AppEncryptionRequestDetails['derivationNumber'],
  name: string
): void => {
  if (value == null || value.isNeg() || value.bitLength() > 31) {
    throw new Error(`Invalid ${name}: expected a number from 0 to ${MAX_ENCRYPTION_INDEX}.`);
  }
};

export const validateAppEncryptionDetail: DetailValidator = ordinal => {
  if (!(ordinal instanceof AppEncryptionRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not an AppEncryptionRequestOrdinalVDXFObject.');
  }

  const detail: AppEncryptionRequestDetails = ordinal.data;

  if (!detail.isValid()) {
    throw new Error('Invalid app encryption request detail.');
  }

  assertEncryptionIndex(detail.derivationNumber, 'derivation number');

  if (detail.hasSecondaryDerivationID()) {
    assertEncryptionIndex(detail.secondaryDerivationNumber, 'secondary derivation number');
  }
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
