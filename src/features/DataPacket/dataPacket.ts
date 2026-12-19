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
import {signDataPacket} from '#/rpc/calls/DataPacket/signDataPacket';
import {Identity} from '#/types/identity';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

// The bytes Verus Mobile hashes (signDataPacket.js): text as UTF-8, a descriptor as serialized.
export const getSignableObjectBuffer = (signableObject: DataDescriptor | string): Buffer =>
  typeof signableObject === 'string'
    ? Buffer.from(signableObject, 'utf8')
    : signableObject.toBuffer();

export const validateDataPacketDetail: DetailValidator = ordinal => {
  detailOfType(ordinal, DataPacketRequestOrdinalVDXFObject);
};

export async function generateDataPacketResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
): Promise<DataResponseOrdinalVDXFObject | null> {
  const ordinalWrapper = detailOfType(
    request.details[detailIndex],
    DataPacketRequestOrdinalVDXFObject
  );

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
