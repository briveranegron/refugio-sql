// Public surface of the execution visualizer.
//
//   <ExecutionVisualizer
//       :setup-sql="dataset.setupSql"
//       :sql="lastRunSql"
//       :steps="level.visualize"
//       :client="sqlClient"
//       @status="(s) => …"   // 'loading' | 'ready' | 'unsupported' | 'unavailable'
//   />

export { default as ExecutionVisualizer } from './ExecutionVisualizer.vue';
export { buildFrames, MAX_VISIBLE_ROWS } from './frames';
export type { Frame, FramePlan, Snapshot } from './frames';
export { parseSelect } from './parseSelect';
export type { SelectQuery, UnsupportedReason } from './parseSelect';
export {
    assembleTrace,
    buildDerivedQueries,
    matchesRealResult,
    traceQuery,
} from './trace';
export type {
    Trace,
    TraceOutcome,
    TraceStep,
    UnavailableReason,
    Verdict,
    VisualizerStatus,
} from './trace';
