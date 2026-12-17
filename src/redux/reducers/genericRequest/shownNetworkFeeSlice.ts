import {createSlice, PayloadAction} from '@reduxjs/toolkit';

export interface ShownNetworkFeeState {
  labels: Record<number, string>;
}

const initialState: ShownNetworkFeeState = {
  labels: {},
};

const shownNetworkFeeSlice = createSlice({
  name: 'shownNetworkFee',
  initialState,
  reducers: {
    setShownNetworkFee: (state, action: PayloadAction<{index: number; label: string}>) => {
      state.labels[action.payload.index] = action.payload.label;
    },
  },
});

export const {setShownNetworkFee} = shownNetworkFeeSlice.actions;
export default shownNetworkFeeSlice.reducer;
