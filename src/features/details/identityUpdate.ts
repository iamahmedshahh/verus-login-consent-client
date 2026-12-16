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
  toIAddress,
} from 'verus-typescript-primitives';
import {MIN_IDENTITY_UPDATE_EXPIRY_DELTA} from 'verusid-ts-client';

import {setDefinedDataKeys} from '#/redux/reducers/genericRequest/definedDataKeysSlice';
import {setActiveVerusId} from '#/redux/reducers/identity/identity.actions';
import {AppDispatch, RootState} from '#/redux/store';
import {getChainInfo} from '#/rpc/calls/chainInfo';
import {executeIdentityUpdateRequest} from '#/rpc/calls/executeIdentityUpdateRequest';
import {getIdentity} from '#/rpc/calls/getIdentity';
import {Identity} from '#/types/identity';
import {assertHasPrivateAddress, findIdentityToUpdate} from '#/utils/identity';
import {capitalizeString} from '#/utils/stringUtils';
import {getKnownVDXFKeyName} from '#/utils/vdxfTypeLabels';

import {DetailValidator} from './types';

const assertSingleSignatureIdentity = (identity: {
  primaryaddresses?: unknown;
  minimumsignatures?: unknown;
}): void => {
  if (
    !Array.isArray(identity.primaryaddresses) ||
    identity.primaryaddresses.length !== 1 ||
    identity.minimumsignatures !== 1
  ) {
    throw new Error(
      'Verus Desktop can only change identities with one primary address and one required signature. Use the CLI to change this identity.'
    );
  }
};

async function assertIdentityUpdateConditions(
  detail: IdentityUpdateRequestDetails,
  request: GenericRequest,
  chainId: string
): Promise<void> {
  const rootSystem = toIAddress(request.isTestnet() ? 'VRSCTEST' : 'VRSC');

  if (detail.containsSystem() && detail.systemID.toAddress() !== rootSystem) {
    throw new Error('The identity update request is for a different network.');
  }

  if (detail.expires()) {
    const height = (await getChainInfo(chainId))?.blocks;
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

  const requestedChanges = Object.fromEntries(
    Object.entries(detail.toCLIJson()).filter(([, value]) => value !== undefined)
  );

  assertSingleSignatureIdentity(current.identity);
  assertSingleSignatureIdentity({...current.identity, ...requestedChanges});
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

  const cmmKeys = detail.getContentMultiMapKeys();
  // Only signed requests are allowed for ID updates.
  const reqSigner = request.signature.identityID.toAddress();

  const rootSystem = request.isTestnet() ? 'VRSCTEST' : 'VRSC';

  let updated = false;
  const updatedKeys = {...(state.genericRequest.definedDataKeys.keys ?? {})};

  for (const key of cmmKeys) {
    if (key.includes('::')) {
      const fqnSplit = key.split('::');
      const fqnNamespace = toIAddress(fqnSplit[0], rootSystem);
      const dataKey = getDataKey(key, fqnNamespace, toIAddress(rootSystem)).id;
      const knownVDXFKey = getKnownVDXFKeyName(dataKey);

      if (knownVDXFKey != null) {
        continue;
      }

      if (fqnNamespace !== reqSigner) {
        throw new Error(
          `Cannot update with key not in signer namespace (key namespace is ${fqnSplit[0]}@)`
        );
      }

      updatedKeys[dataKey] = {
        vdxfuri: key,
        nsid: fqnNamespace,
        label: capitalizeString(fqnSplit[1].split('.').join(' ')),
      };
      updated = true;
    } else {
      const knownKeyName = getKnownVDXFKeyName(key);

      if (!knownKeyName) {
        throw new Error(`Cannot update with unknown key ${key}`);
      }
    }
  }

  if (updated) {
    dispatch(setDefinedDataKeys(updatedKeys));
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

  // This will throw an error on failure.
  const txid = await executeIdentityUpdateRequest(chainId, detail);

  const responseDetail = new IdentityUpdateResponseDetails({
    txid: Buffer.from(txid, 'hex').reverse(),
    requestID: detail.requestID,
  });

  const responseOrdinal = new IdentityUpdateResponseOrdinalVDXFObject({
    data: responseDetail,
  });

  return responseOrdinal;
}
