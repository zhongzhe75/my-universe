/**
 * Compatibility module name retained for integrations that imported the old
 * milestone module. Milestones now record first world-state transitions and do
 * not carry or mutate completion percentages.
 */
export { WORLD_STATE_TRANSITIONS, recordWorldTransition } from './worldStateTransitions'
