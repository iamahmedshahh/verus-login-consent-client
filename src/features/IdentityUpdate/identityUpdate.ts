import {
  GenericRequest,
  getDataKey,
  IDENTITY_CREDENTIAL,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  IdentityUpdateResponseDetails,
  IdentityUpdateResponseOrdinalVDXFObject,
  NULL_I_ADDR,
} from 'verus-typescript-primitives';

import {
  DefinedDataKey,
  setDefinedDataKeys,
} from '#/redux/reducers/genericRequest/definedDataKeysSlice';
import {setActiveVerusId} from '#/redux/reducers/identity/identity.actions';
import {AppDispatch, RootState} from '#/redux/store';
import {executeIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/executeIdentityUpdateRequest';
import {previewIdentityUpdateRequest} from '#/rpc/calls/IdentityUpdate/previewIdentityUpdateRequest';
import {Identity} from '#/types/identity';
import {assertHasPrivateAddress, findIdentityToUpdate} from '#/utils/identity';
import {capitalizeString} from '#/utils/stringUtils';
import {getKnownVDXFKeyName} from '#/utils/vdxfTypeLabels';

import {detailOfType} from '../details/detailOfType';
import {DetailValidator} from '../details/types';

const namedKey = (uri: string): {id: string; info: DefinedDataKey} => {
  const separator = uri.indexOf(':');

  if (separator <= 0 || !uri.startsWith('::', separator) || separator + 2 === uri.length) {
    throw new Error('Invalid fully qualified VDXF key.');
  }

  const {id, namespace} = getDataKey(uri);
  if (id === NULL_I_ADDR) throw new Error('Invalid VDXF key name.');

  return {
    id,
    info: {
      vdxfuri: uri,
      nsid: namespace,
      label: capitalizeString(
        uri
          .slice(separator + 2)
          .split('.')
          .join(' ')
      ),
    },
  };
};

const namedKeyLabels = (detail: IdentityUpdateRequestDetails): Record<string, DefinedDataKey> => {
  const keys: Record<string, DefinedDataKey> = {};

  for (const key of Array.from(new Set(detail.getContentMultiMapKeys()))) {
    if (!key.includes('::')) continue;

    try {
      const {id, info} = namedKey(key);
      if (getKnownVDXFKeyName(id) == null) keys[id] = info;
    } catch {
      continue;
    }
  }

  return keys;
};

export const validateIdentityUpdateDetail: DetailValidator = async (ordinal, _request, chainId) => {
  await previewIdentityUpdateRequest(
    chainId,
    detailOfType(ordinal, IdentityUpdateRequestOrdinalVDXFObject).data
  );
};

export async function prepareIdentityUpdateDetail(
  ordinal: IdentityUpdateRequestOrdinalVDXFObject,
  _detailIndex: number,
  dispatch: AppDispatch,
  getState: () => RootState
): Promise<void> {
  const detail = ordinal.data;

  const state = getState();
  const request = state.deeplink.data as GenericRequest;
  const identities = state.identity.identities as Identity[];

  const matchingIdentity = findIdentityToUpdate(request, detail, identities);

  if (!matchingIdentity) {
    throw new Error(`No identity found for "${detail.identity.name}" in the available identities.`);
  }

  validateAndAddCmmKeys(detail, dispatch, getState);

  if (detail.identity.contentMultiMap?.kvContent.hasAddress(IDENTITY_CREDENTIAL.vdxfid)) {
    assertHasPrivateAddress(
      matchingIdentity,
      'Identity must have a z-address (private address) to store encrypted credentials.'
    );
  }

  // We need an active identity to sign the response with.
  // If there is no authentication detail to set the active identity, then use the
  // identity being updated.
  const activeIdentity = state.identity.activeIdentity as Identity | null;

  if (!activeIdentity) {
    dispatch(setActiveVerusId(matchingIdentity));
  } else if (
    activeIdentity.identity.identityaddress !== matchingIdentity.identity.identityaddress
  ) {
    // Like Verus Mobile, one identity answers the whole request, so an update for another
    // identity is never reported under this one's signature.
    throw new Error(
      `This response is already locked to ${activeIdentity.identity.identityaddress}. ` +
        'All details in one response must use the same identity.'
    );
  }
}

function validateAndAddCmmKeys(
  detail: IdentityUpdateRequestDetails,
  dispatch: AppDispatch,
  getState: () => RootState
) {
  const state = getState();
  const keys = namedKeyLabels(detail);

  if (Object.keys(keys).length > 0) {
    dispatch(setDefinedDataKeys({...(state.genericRequest.definedDataKeys.keys ?? {}), ...keys}));
  }
}

export async function generateIdentityUpdateResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
) {
  const state = getState();
  const chainId = state.chainMetadata.chainId;
  const detail = detailOfType(
    request.details[detailIndex],
    IdentityUpdateRequestOrdinalVDXFObject
  ).data;

  const label = state.genericRequest.shownNetworkFee.labels[detailIndex];
  if (label == null) throw new Error('Review the network fee before updating the identity.');
  const txid = await executeIdentityUpdateRequest(chainId, detail, label);

  const responseDetail = new IdentityUpdateResponseDetails({
    txid: Buffer.from(txid, 'hex').reverse(),
    requestID: detail.requestID,
  });

  const responseOrdinal = new IdentityUpdateResponseOrdinalVDXFObject({
    data: responseDetail,
  });

  return responseOrdinal;
}
