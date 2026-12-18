import {createSlice, PayloadAction} from '@reduxjs/toolkit';

import {Identity} from '#/types/identity';

export interface AppAnswerersState {
  identities: string[] | null;
}

const initialState: AppAnswerersState = {
  identities: null,
};

const appAnswerersSlice = createSlice({
  name: 'appAnswerers',
  initialState,
  reducers: {
    setAppAnswerers: (state, action: PayloadAction<string[] | null>) => {
      state.identities = action.payload;
    },
  },
});

export const answerableIdentities = (
  identities: Identity[],
  answerers: string[] | null
): Identity[] =>
  answerers == null
    ? identities
    : identities.filter(id => answerers.includes(id.identity.identityaddress));

export const {setAppAnswerers} = appAnswerersSlice.actions;
export default appAnswerersSlice.reducer;
