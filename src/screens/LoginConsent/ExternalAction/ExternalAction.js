import React from 'react';
import {connect} from 'react-redux';
import PropTypes from 'prop-types';

import {setError} from '../../../redux/reducers/error/error.actions';
import {checkAndUpdateChainInfo} from '../../../redux/reducers/identity/identity.actions';
import {setNavigationPath} from '../../../redux/reducers/navigation/navigationSlice';
import store from '../../../redux/store';
import {focusVerusDesktop} from '../../../rpc/calls/focus';
import {API_GET_CHAIN_INFO, EXTERNAL_ACTION, EXTERNAL_CHAIN_START} from '../../../utils/constants';

import {ExternalActionRender} from './ExternalAction.render';

const SYNC_POLL_MS = 10000;

class ExternalAction extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      loading: false,
    };

    this.tryContinue = this.tryContinue.bind(this);
    this.openVerusDesktop = this.openVerusDesktop.bind(this);
    this.pollSync = this.pollSync.bind(this);
    this.syncTimer = null;
    this.syncPollInFlight = false;

    
    this.actionTypes = {
      [EXTERNAL_CHAIN_START]: () => ({
        desc: this.isSyncing()
          ? `${this.props.chainId} is still syncing: block ${this.props.chainInfo.blocks} of ${this.props.chainInfo.longestchain} (${this.syncPercent()}%). This request continues by itself once it is fully synced.`
          : `Launch ${this.props.chainId} in native mode, and ensure that you have at least one VerusID. Then press 'continue'.`,
        check: async () => {
          await this.props.handleRequest();

          return store.getState().identity.identities.length > 0 ? null : EXTERNAL_ACTION;
        },
      }),
    };
  }

  componentDidMount() {
    this.updateSyncTimer();
  }

  componentDidUpdate(){
    this.updateSyncTimer();
  }

  componentWillUnmount() {
    clearInterval(this.syncTimer);
  }

  updateSyncTimer() {
    const shouldPoll = this.props.externalAction === EXTERNAL_CHAIN_START && this.isSyncing();
    if (shouldPoll && this.syncTimer == null) {
      this.syncTimer = setInterval(this.pollSync, SYNC_POLL_MS);
    } else if (!shouldPoll && this.syncTimer != null) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }
  // The daemon answers and reports a tip it hasn't reached yet.
  isSyncing() {
    const {chainInfo, apiErrors} = this.props;
    return (
      apiErrors[API_GET_CHAIN_INFO] === null &&
      chainInfo != null &&
      chainInfo.longestchain > 0 &&
      chainInfo.blocks < chainInfo.longestchain
    );
  }

  syncPercent() {
    const {blocks, longestchain} = this.props.chainInfo;
    return Math.floor((blocks / longestchain) * 10000) / 100;
  }

  // Refreshes the progress while syncing and continues the request once it has caught up.
  // One get_info call at a time: a slow daemon can't stack calls up.
  async pollSync() {
    if (this.syncPollInFlight || this.state.loading) return;
    if (this.props.externalAction !== EXTERNAL_CHAIN_START || !this.isSyncing()) return;

    this.syncPollInFlight = true;
    try {
      const actions = await checkAndUpdateChainInfo(this.props.chainId);
      actions.map(action => this.props.dispatch(action));

      // Read the fresh info from the action, since props may not have updated yet. Same test
      // as LoginConsent's canProcessRequest, so a continue here always gets through it.
      const info = actions[0] && actions[0].payload && actions[0].payload.info;
      if (info != null && info.longestchain !== 0 && info.blocks === info.longestchain) {
        this.tryContinue();
      }
    } finally {
      this.syncPollInFlight = false;
    }
  }

  openVerusDesktop() {
    this.setState({loading: true}, async () => {
      try {
        await focusVerusDesktop();
      } catch {
        // Ignore focus errors
      }

      this.setState({loading: false});
    });
  }

  // Loading stays on until the check finishes, so the poll and the button can't overlap.
  tryContinue() {
    this.setState({loading: true}, async () => {
      try {
        const action = this.actionTypes[this.props.externalAction];
        const path = action ? await action().check() : null;
        if (path != null) this.props.dispatch(setNavigationPath(path));
      } catch (e) {
        // A failed request check shows its error instead of leaving the button stuck.
        this.props.dispatch(setError(e));
      } finally {
        this.setState({loading: false});
      }
    });
  }

  cancel() {
    this.setState({loading: true}, async () => {
      await this.props.completeLoginConsent();
    });
  }

  render() {
    return ExternalActionRender.call(this);
  }
}

ExternalAction.propTypes = {
  path: PropTypes.string,
  externalAction: PropTypes.string,
  identities: PropTypes.array.isRequired,
  chainInfo: PropTypes.object,
  apiErrors: PropTypes.object.isRequired,
  chainId: PropTypes.string.isRequired,
  dispatch: PropTypes.func.isRequired,
  handleRequest: PropTypes.func.isRequired,
  completeLoginConsent: PropTypes.func.isRequired,
};

const mapStateToProps = state => {
  return {
    path: state.navigation.path,
    externalAction: state.navigation.externalAction,
    identities: state.identity.identities,
    chainInfo: state.identity.chainInfo,
    apiErrors: state.error.apiErrors,
    chainId: state.chainMetadata.chainId,
  };
};

export default connect(mapStateToProps)(ExternalAction);
