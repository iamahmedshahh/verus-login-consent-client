import shownNetworkFeeReducer, {setShownNetworkFee} from '../src/redux/reducers/genericRequest/shownNetworkFeeSlice';

describe('shownNetworkFeeSlice', () => {
  it('starts with no fee shown', () => {
    expect(shownNetworkFeeReducer(undefined, {type: 'unknown'})).toEqual({labels: {}});
  });

  it('keeps the fee shown for a request part', () => {
    const state = shownNetworkFeeReducer(
      undefined,
      setShownNetworkFee({index: 1, label: '0.0001 VRSCTEST'})
    );

    expect(state.labels).toEqual({1: '0.0001 VRSCTEST'});
  });

  it('keeps one fee per request part', () => {
    let state = shownNetworkFeeReducer(
      undefined,
      setShownNetworkFee({index: 0, label: '0.0001 VRSCTEST'})
    );
    state = shownNetworkFeeReducer(state, setShownNetworkFee({index: 2, label: '0.0003 VRSCTEST'}));

    expect(state.labels).toEqual({0: '0.0001 VRSCTEST', 2: '0.0003 VRSCTEST'});
  });

  it('replaces the fee when the screen shows a new one', () => {
    let state = shownNetworkFeeReducer(
      undefined,
      setShownNetworkFee({index: 0, label: '0.0001 VRSCTEST'})
    );
    state = shownNetworkFeeReducer(state, setShownNetworkFee({index: 0, label: '0.0002 VRSCTEST'}));

    expect(state.labels[0]).toBe('0.0002 VRSCTEST');
  });
});
