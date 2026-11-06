// Converts a saved dagboard to studio's model of it, `DashboardWrapper`, and back. Each part has
// its module beside this one: the panels, the DAG and the default values on the way in, the panels
// and the DAG on the way out, and the settings both ways.

export { fromDashboard as default } from './from-dagboard.ts';
export { toDashboard } from './to-dagboard.ts';
