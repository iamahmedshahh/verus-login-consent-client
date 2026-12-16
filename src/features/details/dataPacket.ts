import {
  DataDescriptor,
  DataPacketRequestDetails,
  DataPacketRequestOrdinalVDXFObject,
  DataResponseDetails,
  DataResponseOrdinalVDXFObject,
  GenericRequest,
  SignatureData,
  SignatureDataKey,
  VdxfUniValue,
} from 'verus-typescript-primitives';

import {RootState} from '#/redux/store';
import {signDataPacket} from '#/rpc/calls/signDataPacket';
import {Identity} from '#/types/identity';

import {DetailPrepFunction} from './types';

// The bytes Verus Mobile hashes (signDataPacket.js): text as UTF-8, a descriptor as serialized.
export const getSignableObjectBuffer = (signableObject: DataDescriptor | string): Buffer =>
  typeof signableObject === 'string'
    ? Buffer.from(signableObject, 'utf8')
    : signableObject.toBuffer();

export const assertDataPacketIsForSigning = (details: DataPacketRequestDetails): void => {
  const hasFlag = (flag: typeof details.flags) => details.flags.and(flag).eq(flag);

  if (hasFlag(DataPacketRequestDetails.FLAG_FOR_TRANSMITTAL_TO_USER)) {
    throw new Error('Data packet transmittal to the user is not supported.');
  }
  if (!hasFlag(DataPacketRequestDetails.FLAG_FOR_USERS_SIGNATURE)) {
    throw new Error("Only data packet requests for the user's signature are supported.");
  }
  if (!Array.isArray(details.signableObjects) || details.signableObjects.length === 0) {
    throw new Error('Data packet request must contain at least one signable object.');
  }
};

export const prepareDataPacketDetail: DetailPrepFunction = async ordinal => {
  if (!(ordinal instanceof DataPacketRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not a DataPacketRequestOrdinalVDXFObject.');
  }

  const dataPacketDetail = ordinal.data;

  if (!dataPacketDetail.isValid()) {
    throw new Error('DataPacketRequestDetails is not valid.');
  }

  assertDataPacketIsForSigning(dataPacketDetail);
};

export async function generateDataPacketResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
): Promise<DataResponseOrdinalVDXFObject | null> {
  const ordinalWrapper = request.details[detailIndex];

  if (!(ordinalWrapper instanceof DataPacketRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not a DataPacketRequestOrdinalVDXFObject.');
  }

  const state = getState();
  const chainId = state.chainMetadata.chainId;
  const signingIdentity = state.identity.activeIdentity as Identity;

  const dataPacketDetail = ordinalWrapper.data;

  // Each signable object, then each statement, is signed with its own approval, like Verus Mobile.
  // The signatures are stored together in a single VdxfUniValue.
  const values = [];
  const count =
    dataPacketDetail.signableObjects.length + (dataPacketDetail.statements ?? []).length;

  for (let objectIndex = 0; objectIndex < count; objectIndex++) {
    const signature = await signDataPacket(
      chainId,
      request,
      detailIndex,
      objectIndex,
      signingIdentity.identity.identityaddress
    );
    values.push({[SignatureDataKey.vdxfid]: SignatureData.fromJson(signature)});
  }

  const vdxfUniValue = new VdxfUniValue({
    values,
  });

  const dataDescriptor = new DataDescriptor({
    version: DataDescriptor.DEFAULT_VERSION,
    objectdata: vdxfUniValue.toBuffer(),
  });

  const dataPacketResponse = new DataResponseOrdinalVDXFObject({
    data: new DataResponseDetails({
      requestID: dataPacketDetail.requestID,
      data: dataDescriptor,
    }),
  });

  return dataPacketResponse;
}
