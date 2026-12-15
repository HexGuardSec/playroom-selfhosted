// Systems a Steam game runs on natively (Proton does not count)
const NAMES = { windows: 'Windows', mac: 'macOS', linux: 'Linux' };
export const osLabels = (g) => (g.os || []).map((k) => NAMES[k]).filter(Boolean);
export const runsOnLinux = (g) => Boolean(g.os?.includes('linux'));
