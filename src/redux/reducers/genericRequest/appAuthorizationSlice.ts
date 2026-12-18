import {createSlice, PayloadAction} from '@reduxjs/toolkit';

export interface AppAuthorizationState {
  confirmed: Record<number, boolean>;
}

const initialState: AppAuthorizationState = {
  confirmed: {},
};

const appAuthorizationSlice = createSlice({
  name: 'appAuthorization',
  initialState,
  reducers: {
    setAppAuthorizationConfirmed: (state, action: PayloadAction<number>) => {
      state.confirmed[action.payload] = true;
    },
  },
});

export const {setAppAuthorizationConfirmed} = appAuthorizationSlice.actions;
export default appAuthorizationSlice.reducer;
