import React, {useEffect, useState} from 'react';
import {useSelector} from 'react-redux';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import {
  AppAuthorizationRequestOrdinalVDXFObject,
  GenericRequest,
} from 'verus-typescript-primitives';

import {LIST_ITEM_SLOTS} from '#/components/listItemSlots';
import NetworkFeeItem from '#/components/NetworkFeeItem';
import PageLayout from '#/components/PageLayout';
import {isLastDetail} from '#/features/details/detailNavigation';
import {useAppDispatch} from '#/redux/hooks';
import {setError} from '#/redux/reducers/error/error.actions';
import {setAppAuthorizationConfirmed} from '#/redux/reducers/genericRequest/appAuthorizationSlice';
import {
  navigateBackGenericRequest,
  navigateGenericRequest,
} from '#/redux/reducers/navigation/navigationSlice';
import {RootState} from '#/redux/store';
import {approveAppAuthorization} from '#/rpc/calls/AppAuthorization/approveAppAuthorization';
import {getAppAuthorizationStatus} from '#/rpc/calls/AppAuthorization/getAppAuthorizationStatus';
import {
  AppAuthorizationPreview,
  previewAppAuthorization,
} from '#/rpc/calls/AppAuthorization/previewAppAuthorization';
import {Identity} from '#/types/identity';
import {convertFqnToDisplayFormat} from '#/utils/fullyqualifiedname';
import {createIdentityDescriptor} from '#/utils/identity';

const STATUS_POLL_MS = 10000;

const AppAuthorization: React.FC = () => {
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState<boolean>(false);
  const [preview, setPreview] = useState<AppAuthorizationPreview | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(false);

  const deeplinkData = useSelector((state: RootState) => state.deeplink.data);
  const chainId = useSelector((state: RootState) => state.chainMetadata.chainId);
  const currentDetailIndex = useSelector((state: RootState) => state.navigation.currentDetailIndex);
  const activeIdentity = useSelector(
    (state: RootState) => state.identity.activeIdentity
  ) as Identity | null;
  const signedBy = useSelector((state: RootState) => state.signatureInfo.signedBy);
  const appIdentity = useSelector(
    (state: RootState) => state.genericRequest.appOrDelegatorId.identity
  );
  const confirmed = useSelector(
    (state: RootState) =>
      state.genericRequest.appAuthorization.confirmed[currentDetailIndex] === true
  );

  const isValidDeeplink = deeplinkData instanceof GenericRequest;
  const isValidOrdinal =
    isValidDeeplink &&
    deeplinkData.details[currentDetailIndex] instanceof AppAuthorizationRequestOrdinalVDXFObject;
  const identityAddress = activeIdentity?.identity?.identityaddress;

  useEffect(() => {
    if (!isValidDeeplink) {
      dispatch(
        setError(new Error('Unable to handle app authorization outside of generic requests.'))
      );
    } else if (!isValidOrdinal) {
      dispatch(setError(new Error('Unable to handle non-app authorization detail.')));
    }
  }, [isValidDeeplink, isValidOrdinal, dispatch]);

  useEffect(() => {
    if (!isValidOrdinal || identityAddress == null) return;
    let current = true;

    previewAppAuthorization(chainId, deeplinkData as GenericRequest, identityAddress)
      .then(result => {
        if (current) setPreview(result);
      })
      .catch((error: unknown) => {
        if (current) dispatch(setError(error));
      });

    return () => {
      current = false;
    };
  }, [isValidOrdinal, identityAddress]);

  useEffect(() => {
    if (!submitted || confirmed) return;
    let current = true;

    const checkStatus = async (): Promise<void> => {
      try {
        const status = await getAppAuthorizationStatus(chainId, deeplinkData as GenericRequest);
        if (current && status.confirmed) dispatch(setAppAuthorizationConfirmed(currentDetailIndex));
      } catch (error) {
        if (current) dispatch(setError(error));
      }
    };

    checkStatus();
    const timer = setInterval(checkStatus, STATUS_POLL_MS);

    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [submitted, confirmed]);

  if (!isValidDeeplink || !isValidOrdinal || activeIdentity == null) {
    return null;
  }

  const app = appIdentity ?? signedBy;
  const appName = convertFqnToDisplayFormat(app.fullyqualifiedname);
  const isLastDetailInRequest = isLastDetail(deeplinkData, currentDetailIndex);
  const continueButtonText = isLastDetailInRequest ? 'Finish' : 'Continue';
  const continueButtonColor = isLastDetailInRequest ? 'primary' : 'success';
  const waiting = submitted && !confirmed;
  const networkFee = preview == null || preview.approved ? null : (preview.label ?? null);

  const approve = async (): Promise<void> => {
    if (preview == null) return;
    setLoading(true);
    try {
      await approveAppAuthorization(
        chainId,
        deeplinkData,
        activeIdentity.identity.identityaddress,
        networkFee,
        preview.approved
      );
      if (preview.approved) {
        dispatch(setAppAuthorizationConfirmed(currentDetailIndex));
        dispatch(navigateGenericRequest());
      } else {
        setSubmitted(true);
      }
    } catch (error) {
      dispatch(setError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleNext = async (): Promise<void> => {
    setLoading(true);
    try {
      dispatch(navigateGenericRequest());
    } finally {
      setLoading(false);
    }
  };

  const cancel = async (): Promise<void> => {
    setLoading(true);
    try {
      dispatch(navigateBackGenericRequest());
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageLayout
      title={`Approve ${appName}`}
      loading={loading || preview == null}
      contentStyle={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
      }}
      footerContent={
        <div style={{display: 'flex', justifyContent: 'flex-end', width: '100%'}}>
          <Button
            variant="text"
            disabled={loading || submitted}
            color="secondary"
            onClick={() => cancel()}
            style={{
              width: 120,
              marginRight: 32,
              padding: 8,
            }}
          >
            {'Back'}
          </Button>
          {confirmed || preview?.approved === true ? (
            <Button
              variant="contained"
              disabled={loading}
              color={continueButtonColor}
              onClick={() => (confirmed ? handleNext() : approve())}
              style={{
                width: 120,
                padding: 8,
              }}
            >
              {continueButtonText}
            </Button>
          ) : (
            <Button
              variant="contained"
              disabled={loading || preview == null || submitted}
              color="success"
              onClick={() => approve()}
              style={{
                width: 120,
                padding: 8,
              }}
            >
              {'Approve'}
            </Button>
          )}
        </div>
      }
    >
      <Alert severity={waiting ? 'warning' : 'info'} sx={{width: '100%', textAlign: 'left'}}>
        {waiting
          ? 'Waiting for the approval to confirm on chain. The reply is sent after it confirms.'
          : `${appName} asks to send you requests through its delegate. The approval is saved on your identity.`}
      </Alert>

      <Card
        square
        sx={{
          width: '100%',
          maxHeight: '100%',
          minHeight: 0,
          overflowY: 'auto',
          scrollbarGutter: 'stable',
        }}
      >
        <List disablePadding sx={{'& > *:last-child': {borderBottom: 'none'}}}>
          <ListItem divider>
            <ListItemText
              primary="App"
              secondary={createIdentityDescriptor(app)}
              slotProps={LIST_ITEM_SLOTS.standard}
            />
          </ListItem>

          <ListItem divider>
            <ListItemText
              primary="Delegate"
              secondary={createIdentityDescriptor(signedBy)}
              slotProps={LIST_ITEM_SLOTS.standard}
            />
          </ListItem>

          <ListItem divider>
            <ListItemText
              primary="Identity"
              secondary={createIdentityDescriptor(activeIdentity)}
              slotProps={LIST_ITEM_SLOTS.standard}
            />
          </ListItem>

          {networkFee != null && <NetworkFeeItem label={networkFee} />}

          {preview?.approved === true && (
            <ListItem>
              <ListItemText
                primary="Approval"
                secondary="This identity already approved this delegate. Nothing new is saved."
                slotProps={LIST_ITEM_SLOTS.standard}
              />
            </ListItem>
          )}
        </List>
      </Card>
    </PageLayout>
  );
};

export default AppAuthorization;
