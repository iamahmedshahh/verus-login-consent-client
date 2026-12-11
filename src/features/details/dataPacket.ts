import {
  DataDescriptor,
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

// Desktop's minimum time between two approvals is 750 ms (DEFAULT_MIN_PROMPT_INTERVAL_MS).
const APPROVAL_GAP_MS = 800;

// The bytes Verus Mobile hashes (signDataPacket.js): text as UTF-8, a descriptor as serialized.
export const getSignableObjectBuffer = (signableObject: DataDescriptor | string): Buffer =>
  typeof signableObject === 'string'
    ? Buffer.from(signableObject, 'utf8')
    : signableObject.toBuffer();

export const prepareDataPacketDetail: DetailPrepFunction = async ordinal => {
  if (!(ordinal instanceof DataPacketRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not a DataPacketRequestOrdinalVDXFObject.');
  }

  const dataPacketDetail = ordinal.data;

  if (!dataPacketDetail.isValid()) {
    throw new Error('DataPacketRequestDetails is not valid.');
  }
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
    // Desktop refuses approvals that start less than 750 ms apart, so a quick click on one
    // approval must not make the next one fail.
    if (objectIndex > 0) await new Promise(resolve => setTimeout(resolve, APPROVAL_GAP_MS));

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
