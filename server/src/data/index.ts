/**
 * Data layer entry point for RoundOne AI.
 * Picks the store once at startup from RUN_MODE.
 * Routes never check the mode themselves.
 */

import { DataStore, RunMode } from './types.js';
import { localStore } from './localStore.js';
import { bigqueryStore } from './bigqueryStore.js';

export const RUN_MODE: RunMode = (process.env.RUN_MODE === 'cloud') ? 'cloud' : 'local';

export const store: DataStore = RUN_MODE === 'cloud' ? bigqueryStore : localStore;

export type { DataStore, BoxerRow, SaveRoundData, AskResult, RunMode } from './types.js';
