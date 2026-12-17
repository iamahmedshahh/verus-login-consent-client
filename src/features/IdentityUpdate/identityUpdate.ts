import {
  GenericRequest,
  getDataKey,
  IDENTITY_CREDENTIAL,
  IDENTITY_FLAG_ACTIVECURRENCY,
  IDENTITY_FLAG_REVOKED,
  IDENTITY_FLAG_TOKENIZED_CONTROL,
  IdentityUpdateRequestDetails,
  IdentityUpdateRequestOrdinalVDXFObject,
  IdentityUpdateResponseDetails,
  IdentityUpdateResponseOrdinalVDXFObject,
  NULL_I_ADDR,
} from 'verus-typescript-primitives';
import {MIN_IDENTITY_UPDATE_EXPIRY_DELTA} from 'verusid-ts-client';

import {
  DefinedDataKey,
  setDefinedDataKeys,
} from '#/redux/reducers/genericRequest/definedDataKeysSlice';
import {setActiveVerusId} from '#/redux/reducers/identity/identity.actions';
import {AppDispatch, RootState} from '#/redux/store';
import {getChainInfo} from '#/rpc/calls/chainInfo';
import {executeIdentityUpdateRequest} from '#/rpc/calls/executeIdentityUpdateRequest';
import {getIdentity} from '#/rpc/calls/getIdentity';
import {Identity} from '#/types/identity';
import {assertHasPrivateAddress, findIdentityToUpdate} from '#/utils/identity';
import {capitalizeString} from '#/utils/stringUtils';
import {getKnownVDXFKeyName} from '#/utils/vdxfTypeLabels';

import {DetailValidator} from '../details/types';

const MAX_PRIMARY_ADDRESSES = 25;
const MAX_MINIMUM_SIGNATURES = 13;

const assertValidSignatureRule = (identity: {
  primaryaddresses?: unknown;
  minimumsignatures?: unknown;
}): void => {
  const addresses = identity.primaryaddresses;
  const minimum = identity.minimumsignatures;

  if (
    !Array.isArray(addresses) ||
    addresses.length === 0 ||
    addresses.length > MAX_PRIMARY_ADDRESSES
  ) {
    throw new Error('An identity needs between 1 and 25 primary addresses.');
  }
  if (new Set(addresses).size !== addresses.length) {
    throw new Error('This update lists the same primary address more than once.');
  }
  if (
    typeof minimum !== 'number' ||
    !Number.isInteger(minimum) ||
    minimum < 1 ||
    minimum > MAX_MINIMUM_SIGNATURES
  ) {
    throw new Error('Required signatures must be between 1 and 13.');
  }
  if (minimum > addresses.length) {
    throw new Error(
      'This update would need more signatures than the identity has primary addresses.'
    );
  }
};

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

const signerNamespaceKeys = (
  detail: IdentityUpdateRequestDetails,
  request: GenericRequest
): Record<string, DefinedDataKey> => {
  const signer = request.signature.identityID.toAddress();
  const keys: Record<string, DefinedDataKey> = {};

  for (const key of Array.from(new Set(detail.getContentMultiMapKeys()))) {
    if (!key.includes('::')) {
      if (!getKnownVDXFKeyName(key)) throw new Error(`Cannot update with unknown key ${key}`);
      continue;
    }

    const {id, info} = namedKey(key);
    if (getKnownVDXFKeyName(id) != null) continue;

    if (info.nsid !== signer) {
      throw new Error(
        `Cannot update with key not in signer namespace (key namespace is ${key.slice(0, key.indexOf(':'))}@)`
      );
    }

    keys[id] = info;
  }

  return keys;
};

async function assertIdentityUpdateConditions(
  detail: IdentityUpdateRequestDetails,
  request: GenericRequest,
  chainId: string
): Promise<void> {
  const chainInfo = await getChainInfo(chainId);

  if (detail.containsSystem() && detail.systemID.toAddress() !== chainInfo?.chainid) {
    throw new Error('The identity update request is for a different network.');
  }

  if (detail.expires()) {
    const height = chainInfo?.blocks;
    const expiry = detail.expiryHeight.toNumber();

    if (!Number.isSafeInteger(height) || height < 0) {
      throw new Error('Unable to verify the current network height.');
    }
    if (!Number.isSafeInteger(expiry) || expiry < height + MIN_IDENTITY_UPDATE_EXPIRY_DELTA) {
      throw new Error(
        'This identity update request has expired or leaves fewer than four blocks for inclusion. Request a new update.'
      );
    }
  }

  const current = await getIdentity(chainId, detail.getIdentityAddress(request.isTestnet()));

  if (detail.containsTxid() && detail.getTxidString() !== current.txid) {
    throw new Error(
      'The identity changed after this update request was made. Request a new update.'
    );
  }

  const currentFlags = Number(current.identity.flags ?? 0);
  const requestedFlags = detail.identity.containsFlags()
    ? detail.identity.flags.toNumber()
    : currentFlags;
  const currencyOrControlBits =
    IDENTITY_FLAG_ACTIVECURRENCY.toNumber() | IDENTITY_FLAG_TOKENIZED_CONTROL.toNumber();
  const revokedUnderControlToken =
    (currentFlags & IDENTITY_FLAG_REVOKED.toNumber()) !== 0 &&
    (currentFlags & IDENTITY_FLAG_TOKENIZED_CONTROL.toNumber()) !== 0;

  if (revokedUnderControlToken || ((currentFlags ^ requestedFlags) & currencyOrControlBits) !== 0) {
    throw new Error(
      'This identity operation requires currency or control-token authorization that this wallet cannot complete.'
    );
  }

  if (detail.containsSignData() && detail.signDataMap?.hasAddress(IDENTITY_CREDENTIAL.vdxfid)) {
    throw new Error('Encrypted credentials in signDataMap are not supported.');
  }

  signerNamespaceKeys(detail, request);

  if (current.canspendfor !== true) {
    throw new Error(
      'The available wallet keys cannot satisfy this identity’s required signatures. Use a wallet with all required signing keys.'
    );
  }

  const requestedChanges = Object.fromEntries(
    Object.entries(detail.toCLIJson()).filter(([, value]) => value !== undefined)
  );

  assertValidSignatureRule({...current.identity, ...requestedChanges});
}

export const validateIdentityUpdateDetail: DetailValidator = async (ordinal, request, chainId) => {
  if (!(ordinal instanceof IdentityUpdateRequestOrdinalVDXFObject)) {
    throw new Error('Ordinal is not an IdentityUpdateRequestOrdinalVDXFObject.');
  }

  if (!ordinal.data.identity) {
    throw new Error('Invalid identity update detail: missing identity.');
  }

  await assertIdentityUpdateConditions(ordinal.data, request, chainId);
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
  const request = state.deeplink.data;

  if (!(request instanceof GenericRequest)) {
    return;
  }

  const keys = signerNamespaceKeys(detail, request);

  if (Object.keys(keys).length > 0) {
    dispatch(setDefinedDataKeys({...(state.genericRequest.definedDataKeys.keys ?? {}), ...keys}));
  }
}

export async function generateIdentityUpdateResponse(
  request: GenericRequest,
  detailIndex: number,
  getState: () => RootState
) {
  const ordinalWrapper = request.details[detailIndex];
  const state = getState();
  const chainId = state.chainMetadata.chainId;

  if (!(ordinalWrapper instanceof IdentityUpdateRequestOrdinalVDXFObject)) {
    throw new Error('Detail is not an IdentityUpdateRequestOrdinalVDXFObject');
  }

  const detail = ordinalWrapper.data;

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
