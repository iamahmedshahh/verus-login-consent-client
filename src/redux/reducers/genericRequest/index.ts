import {combineReducers} from '@reduxjs/toolkit';

import appOrDelegatorIdReducer from './appOrDelegatorIdSlice';
import authReducer from './authenticationSlice';
import definedDataKeysReducer from './definedDataKeysSlice';
import shownNetworkFeeReducer from './shownNetworkFeeSlice';
import userDataReducer from './userDataSlice';

const genericRequestReducer = combineReducers({
  authDetails: authReducer,
  userData: userDataReducer,
  appOrDelegatorId: appOrDelegatorIdReducer,
  definedDataKeys: definedDataKeysReducer,
  shownNetworkFee: shownNetworkFeeReducer,
});

export default genericRequestReducer;
