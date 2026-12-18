import React, {useEffect, useState} from 'react';
import {useSelector} from 'react-redux';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {GenericRequest, VerusPayInvoiceDetailsOrdinalVDXFObject} from 'verus-typescript-primitives';

import {LIST_ITEM_SLOTS} from '#/components/listItemSlots';
import NetworkFeeItem from '#/components/NetworkFeeItem';
import PageLayout from '#/components/PageLayout';
import {useAppDispatch} from '#/redux/hooks';
import {setError} from '#/redux/reducers/error/error.actions';
import {navigateGenericRequest} from '#/redux/reducers/navigation/navigationSlice';
import {RootState} from '#/redux/store';
import {payVerusPayInvoice} from '#/rpc/calls/Invoice/payVerusPayInvoice';
import {
  payVerusPayInvoicePreflight,
  VerusPayInvoicePayment,
  VerusPayInvoicePreflight,
} from '#/rpc/calls/Invoice/payVerusPayInvoicePreflight';
import {convertFqnToDisplayFormat} from '#/utils/fullyqualifiedname';

interface VerusPayInvoiceProps {
  completeLoginConsent: () => Promise<void>;
}

interface PaidVerusPayInvoice {
  payment: VerusPayInvoicePayment;
  opid: string | null;
  txid: string | null;
}

// VerusIDs show their name and address, R-addresses only the address.
const getDestinationLabel = ({destination, address}: VerusPayInvoicePayment): string =>
  destination === address ? address : `${convertFqnToDisplayFormat(destination)} (${address})`;

const VerusPayInvoice: React.FC<VerusPayInvoiceProps> = props => {
  const {completeLoginConsent} = props;
  const dispatch = useAppDispatch();
  const deeplinkData = useSelector((state: RootState) => state.deeplink.data);
  const currentDetailIndex = useSelector((state: RootState) => state.navigation.currentDetailIndex);
  const chainId = useSelector((state: RootState) => state.chainMetadata.chainId);
  const activeIdentity = useSelector((state: RootState) => state.identity.activeIdentity);

  const [loading, setLoading] = useState(true);
  const [preflight, setPreflight] = useState<VerusPayInvoicePreflight | null>(null);
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState('');
  const [source, setSource] = useState('');
  const [networkFee, setNetworkFee] = useState<string | null>(null);
  const [payError, setPayError] = useState('');
  const [paidPayment, setPaidPayment] = useState<PaidVerusPayInvoice | null>(null);

  const isValidDeeplink = deeplinkData instanceof GenericRequest;
  const ordinal = isValidDeeplink ? deeplinkData.details[currentDetailIndex] : null;
  const isValidOrdinal = ordinal instanceof VerusPayInvoiceDetailsOrdinalVDXFObject;

  useEffect(() => {
    if (!isValidDeeplink) {
      dispatch(setError(new Error('Unable to handle invoices outside of generic requests.')));
    } else if (!isValidOrdinal) {
      dispatch(setError(new Error('Unable to handle non-invoice detail.')));
    } else {
      // Desktop runs Verus Mobile's invoice checks before anything is shown.
      payVerusPayInvoicePreflight(chainId, deeplinkData, currentDetailIndex)
        .then(result => {
          setPreflight(result);
          setSource(result.sources[0]?.source ?? '');
        })
        .catch(e => dispatch(setError(e)))
        .finally(() => setLoading(false));
    }
  }, [isValidDeeplink, isValidOrdinal, dispatch]);

  useEffect(() => {
    setNetworkFee(null);
    const pending = preflight?.payment;
    if (pending == null || paidPayment != null || source === '') return;
    if (pending.amount == null && amount.trim() === '') return;
    if (pending.address == null && destination.trim() === '') return;

    let current = true;
    const timer = setTimeout(() => {
      payVerusPayInvoicePreflight(
        chainId,
        deeplinkData as GenericRequest,
        currentDetailIndex,
        amount.trim(),
        destination.trim(),
        source
      )
        .then(result => {
          if (!current) return;
          setPayError('');
          setNetworkFee(result.payment.networkFee);
        })
        .catch((e: unknown) => {
          if (current) setPayError(e instanceof Error ? e.message : String(e));
        });
    }, 400);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [preflight, amount, destination, source, paidPayment]);

  if (!isValidDeeplink || !isValidOrdinal) {
    return null;
  }

  const paid = paidPayment != null;
  const outcomeUnknown = paid && paidPayment.txid == null;
  const payment = paidPayment?.payment ?? preflight?.payment;
  const amountOpen = payment != null && payment.amount == null;
  const destinationOpen = payment != null && payment.address == null;
  const noSources = preflight != null && preflight.sources.length === 0;
  const choicesMissing =
    (amountOpen && amount.trim() === '') ||
    (destinationOpen && destination.trim() === '') ||
    (!paid && source === '');
  const blocksUntilExpiry =
    preflight?.expiryHeight == null ? null : preflight.expiryHeight - preflight.blockHeight;
  const shownNetworkFee = paid ? paidPayment.payment.networkFee : networkFee;

  const pay = async (): Promise<void> => {
    setLoading(true);
    setPayError('');

    try {
      // What the payer picked is resolved by Desktop first, so its prompt shows what is sent.
      const {payment: paymentToSend} = await payVerusPayInvoicePreflight(
        chainId,
        deeplinkData,
        currentDetailIndex,
        amount.trim(),
        destination.trim(),
        source
      );

      const {opid, txid} = await payVerusPayInvoice(
        chainId,
        deeplinkData,
        currentDetailIndex,
        {...paymentToSend, networkFee},
        deeplinkData.hasAppOrDelegatorID() ? activeIdentity?.identity?.identityaddress : undefined
      );

      setPaidPayment({payment: paymentToSend, opid, txid});
    } catch (e: unknown) {
      setPayError(e instanceof Error ? e.message : String(e));
    }

    setLoading(false);
  };

  const close = async (): Promise<void> => {
    setLoading(true);
    await completeLoginConsent();
  };

  const handleNext = async (): Promise<void> => {
    setLoading(true);
    try {
      dispatch(navigateGenericRequest());
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageLayout
      title="VerusPay invoice"
      loading={loading}
      contentStyle={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
      }}
      footerContent={
        <div style={{display: 'flex', justifyContent: 'flex-end', width: '100%'}}>
          {!paid && (
            <Button
              variant="text"
              disabled={loading}
              color="secondary"
              onClick={() => close()}
              style={{
                width: 120,
                marginRight: 32,
                padding: 8,
              }}
            >
              {'Cancel'}
            </Button>
          )}
          <Button
            variant="contained"
            disabled={loading || payment == null || choicesMissing || (!paid && networkFee == null)}
            color="primary"
            onClick={() => (outcomeUnknown ? close() : paid ? handleNext() : pay())}
            style={{
              width: 120,
              padding: 8,
            }}
          >
            {outcomeUnknown ? 'Close' : paid ? 'Done' : 'Pay'}
          </Button>
        </div>
      }
    >
      {!deeplinkData.isSigned() && (
        <Alert severity="warning" sx={{width: '100%', textAlign: 'left'}}>
          <AlertTitle>Unsigned invoice</AlertTitle>
          This invoice does not include a signer identity.
        </Alert>
      )}

      {paid && paidPayment.txid != null && (
        <Typography color="text.secondary">The payment was submitted.</Typography>
      )}

      {outcomeUnknown && (
        <Alert severity="warning" sx={{width: '100%', textAlign: 'left'}}>
          <AlertTitle>Payment not confirmed</AlertTitle>
          {paidPayment.opid != null
            ? 'The payment was handed to the wallet but is not confirmed as sent. Check its operation in Verus Desktop before paying this invoice again.'
            : 'Verus Desktop lost contact with the wallet while sending. Check your transactions in Verus Desktop before paying this invoice again.'}{' '}
          The rest of this request was not answered.
        </Alert>
      )}

      {!paid && noSources && (
        <Alert severity="error" sx={{width: '100%', textAlign: 'left'}}>
          No valid sources to pay from in your wallet with enough balance.
        </Alert>
      )}

      {payError !== '' && (
        <Typography color="error" variant="body2" sx={{width: '100%', textAlign: 'left'}}>
          {payError}
        </Typography>
      )}

      {payment != null && (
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
          {!paid && !noSources && (
            <Box sx={{p: 2, pb: 0, display: 'flex', flexDirection: 'column', gap: 2}}>
              <FormControl fullWidth size="small">
                <InputLabel id="invoice-source-label">Pay from</InputLabel>
                <Select
                  labelId="invoice-source-label"
                  label="Pay from"
                  value={source}
                  disabled={loading}
                  sx={{textAlign: 'start'}}
                  onChange={e => setSource(e.target.value)}
                >
                  {preflight.sources.map(option => (
                    <MenuItem key={option.source} value={option.source}>
                      {`${convertFqnToDisplayFormat(option.name)} (${option.balance} ${payment.currency})`}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {amountOpen && (
                <TextField
                  fullWidth
                  size="small"
                  label={`Amount (${payment.currency})`}
                  value={amount}
                  disabled={loading}
                  onChange={e => setAmount(e.target.value)}
                />
              )}
              {destinationOpen && (
                <TextField
                  fullWidth
                  size="small"
                  label="Destination (VerusID or R-address)"
                  value={destination}
                  disabled={loading}
                  onChange={e => setDestination(e.target.value)}
                />
              )}
            </Box>
          )}

          <List disablePadding sx={{'& > *:last-child': {borderBottom: 'none'}}}>
            {!amountOpen && (
              <ListItem divider>
                <ListItemText
                  primary="Amount"
                  secondary={`${payment.amount} ${payment.currency}`}
                  slotProps={LIST_ITEM_SLOTS.standard}
                />
              </ListItem>
            )}

            {!destinationOpen && (
              <ListItem divider>
                <ListItemText
                  primary="Destination"
                  secondary={getDestinationLabel(payment)}
                  slotProps={LIST_ITEM_SLOTS.standard}
                />
              </ListItem>
            )}

            {payment.tag && (
              <ListItem divider>
                <ListItemText
                  primary="Transaction tag"
                  secondary={payment.tag}
                  slotProps={LIST_ITEM_SLOTS.standard}
                />
              </ListItem>
            )}

            {blocksUntilExpiry != null && (
              <ListItem divider>
                <ListItemText
                  primary="Expires at block"
                  secondary={`${preflight.expiryHeight} (in about ${blocksUntilExpiry} blocks)`}
                  slotProps={LIST_ITEM_SLOTS.standard}
                />
              </ListItem>
            )}

            {shownNetworkFee != null && <NetworkFeeItem label={shownNetworkFee} divider />}

            {paid && (
              <ListItem divider>
                <ListItemText
                  primary="Paid from"
                  secondary={convertFqnToDisplayFormat(payment.sourceName)}
                  slotProps={LIST_ITEM_SLOTS.standard}
                />
              </ListItem>
            )}

            {paid && (paidPayment.txid ?? paidPayment.opid) != null && (
              <ListItem divider>
                <ListItemText
                  primary={paidPayment.txid != null ? 'Transaction ID' : 'Operation ID'}
                  secondary={
                    <span style={{wordBreak: 'break-all'}}>
                      {paidPayment.txid ?? paidPayment.opid}
                    </span>
                  }
                  slotProps={LIST_ITEM_SLOTS.standard}
                />
              </ListItem>
            )}
          </List>
        </Card>
      )}
    </PageLayout>
  );
};

export default VerusPayInvoice;
