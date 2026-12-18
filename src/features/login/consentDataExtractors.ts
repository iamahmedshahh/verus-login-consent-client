import {
  AppAuthorizationRequestOrdinalVDXFObject,
  AppEncryptionRequestOrdinalVDXFObject,
  AuthenticationRequestOrdinalVDXFObject,
  DataPacketRequestOrdinalVDXFObject,
  GenericRequest,
  IdentityUpdateRequestOrdinalVDXFObject,
  LoginConsentRequest,
  OrdinalVDXFObject,
  ProvisionIdentityDetailsOrdinalVDXFObject,
  RedirectUri,
  ResponseURI,
  SpendableKeyDetailsOrdinalVDXFObject,
  UserDataRequestOrdinalVDXFObject,
  VerusPayInvoiceDetailsOrdinalVDXFObject,
} from 'verus-typescript-primitives';

import {Identity} from '#/types/identity';
import {SCOPES, SUPPORTED_CREDENTIALS} from '#/utils/constants';
import {convertFqnToDisplayFormat} from '#/utils/fullyqualifiedname';
import {findIdentityToUpdate} from '#/utils/identity';
import {getVDXFKeyLabel} from '#/utils/vdxfTypeLabels';

export interface ConsentData {
  title: string;
  signerFqn: string;
  permissionsLabels: string[];
  systemId: string;
  expiryLabel?: string;
  constraintsLabels?: string[];
  responseURIsLabels?: string[];
  encryptedReplyTo?: string;
}

export interface PreppedAuthDetail {
  constraintsLabels: string[];
  expiryLabel: string | null;
}

/*
 * extractConsentDataV1 extracts display data from a LoginConsentRequest for the consent screen.
 */
export const extractConsentDataV1 = (
  request: LoginConsentRequest,
  signedBy: Identity
): ConsentData => {
  const signerFqn = convertFqnToDisplayFormat(signedBy.fullyqualifiedname);
  const systemId = request.system_id;

  const requestedPermissions = request.challenge.requested_access;
  const permissionsDescriptions: string[] = [];

  if (requestedPermissions != null) {
    for (const permission of requestedPermissions) {
      if (SCOPES[permission.vdxfkey]) {
        permissionsDescriptions.push(SCOPES[permission.vdxfkey].description);
      } else if (SUPPORTED_CREDENTIALS.includes(permission.vdxfkey)) {
        permissionsDescriptions.push('Get ' + getVDXFKeyLabel(permission.vdxfkey) + ' credential');
      }
    }
  }

  const responseURIsLabels = request.challenge.redirect_uris.map((uri: RedirectUri) => uri.uri);

  return {
    title: `${signerFqn} is requesting login with VerusID`,
    signerFqn,
    permissionsLabels: permissionsDescriptions,
    systemId,
    responseURIsLabels,
  };
};

const describeRequestPart = (
  request: GenericRequest,
  detail: OrdinalVDXFObject,
  identities: Identity[]
): string => {
  if (detail instanceof AuthenticationRequestOrdinalVDXFObject) return 'Sign-in with VerusID';
  if (detail instanceof AppAuthorizationRequestOrdinalVDXFObject) {
    return "Approval for this app's delegate to send you requests";
  }
  if (detail instanceof AppEncryptionRequestOrdinalVDXFObject) {
    return 'A private encryption address from your identity';
  }
  if (detail instanceof DataPacketRequestOrdinalVDXFObject) return 'Signatures over data';
  if (detail instanceof UserDataRequestOrdinalVDXFObject) {
    return 'Credential data from your identity';
  }
  if (detail instanceof VerusPayInvoiceDetailsOrdinalVDXFObject) {
    return 'Payment of a VerusPay invoice';
  }
  if (detail instanceof SpendableKeyDetailsOrdinalVDXFObject) return 'Claiming a gift card';
  if (detail instanceof ProvisionIdentityDetailsOrdinalVDXFObject) {
    return 'Provisioning a new VerusID';
  }
  if (detail instanceof IdentityUpdateRequestOrdinalVDXFObject) {
    const identityToUpdate = findIdentityToUpdate(request, detail.data, identities);
    const identityName = identityToUpdate
      ? convertFqnToDisplayFormat(identityToUpdate.fullyqualifiedname)
      : detail.data.getIdentityAddress(request.isTestnet());

    return `An update to ${identityName}`;
  }
  return 'An unsupported request part';
};

export const extractConsentDataV2 = (
  request: GenericRequest,
  signedBy: Identity,
  currentDetailIndex: number,
  appOrDelegatorId?: Identity | null,
  preppedAuthDetail?: PreppedAuthDetail | null,
  identities: Identity[] = []
): ConsentData => {
  const signerFqn = convertFqnToDisplayFormat(signedBy.fullyqualifiedname);
  const systemId = request.signature?.systemID.toIAddress() || '';
  const permissionsLabels = request.details.map(detail =>
    describeRequestPart(request, detail, identities)
  );
  const ordinalWrapper = request.details[currentDetailIndex];

  let expiryLabel: string;
  let constraintsLabels: string[] = [];

  if (ordinalWrapper instanceof AuthenticationRequestOrdinalVDXFObject && preppedAuthDetail) {
    constraintsLabels = preppedAuthDetail.constraintsLabels;
    expiryLabel = preppedAuthDetail.expiryLabel;
  }

  let title = `Request from ${signerFqn}`;

  if (request.hasAppOrDelegatorID() && appOrDelegatorId) {
    title += ` on behalf of ${convertFqnToDisplayFormat(appOrDelegatorId.fullyqualifiedname)}`;
  }

  const responseURIs = request.responseURIs ?? [];
  const responseURIsLabels = responseURIs.map((uri: ResponseURI) => uri.getUriString());
  const encryptedReplyTo = request.hasEncryptResponseToAddress()
    ? request.encryptResponseToAddress.toAddressString()
    : undefined;

  return {
    title,
    signerFqn,
    permissionsLabels,
    systemId,
    expiryLabel,
    constraintsLabels,
    responseURIsLabels,
    encryptedReplyTo,
  };
};
