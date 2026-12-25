import { isElectron } from './platform';

/**
 * Modular capability descriptor allowing future FOCUS.TUBE updates to introduce
 * optional feature tiers cleanly without paywalls or restrictions in v1.
 */
export function getDesktopCapabilities() {
  const desktop = isElectron();
  return {
    isDesktop: desktop,
    updater: desktop,
    telemetry: desktop,
    gamification: desktop,
    leaderboard: desktop,
    localBag: desktop,
  };
}
