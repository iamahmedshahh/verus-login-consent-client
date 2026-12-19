/*
  This reducer contains the deeplink information, including the
  type of deeplink (id) and the data associated with it.
*/
import {createSlice, PayloadAction} from '@reduxjs/toolkit';
import {GenericRequest, LoginConsentRequest, VerusPayInvoice} from 'verus-typescript-primitives';

export type DeeplinkData = LoginConsentRequest | VerusPayInvoice | GenericRequest;

export interface DeeplinkState {
  id: string;
  data: DeeplinkData | null;
  // Verus Desktop's ticket for provisioning an identity from this request, or null.
  provisioningCapability: string | null;
  provisioningError: string | null;
  requestSystemId: string | null;
}

const initialState: DeeplinkState = {
  id: '',
  data: null,
  provisioningCapability: null,
  provisioningError: null,
  requestSystemId: null,
};

const deeplinkSlice = createSlice({
  name: 'deeplink',
  initialState,
  reducers: {
    setDeeplinkData: (
      state,
      action: PayloadAction<{
        id: string;
        data: DeeplinkData;
        provisioningCapability?: string | null;
        provisioningError?: string | null;
        requestSystemId?: string | null;
      }>
    ) => {
      state.id = action.payload.id;
      state.data = action.payload.data;
      state.provisioningCapability = action.payload.provisioningCapability ?? null;
      state.provisioningError = action.payload.provisioningError ?? null;
      state.requestSystemId = action.payload.requestSystemId ?? null;
    },
  },
});

export const {setDeeplinkData} = deeplinkSlice.actions;
export const deeplink = deeplinkSlice.reducer;
