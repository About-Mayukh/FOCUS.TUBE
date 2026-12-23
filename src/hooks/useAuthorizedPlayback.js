import { useCallback, useEffect, useRef, useState } from 'react';

const INITIAL_AD_STATE = {
  isActive: false,
  duration: 0,
  remainingSeconds: 0,
  skippable: false,
  skipEnabled: false,
  lastCompletedReason: null,
};

/**
 * React hook that connects an authorized advertisement provider to the UI.
 * Synchronizes countdown digits and skip button state strictly with provider events.
 */
export function useAuthorizedPlayback() {
  const providerRef = useRef(null);
  const [adState, setAdState] = useState(INITIAL_AD_STATE);

  const cleanupProvider = useCallback(() => {
    if (providerRef.current) {
      providerRef.current.destroy();
      providerRef.current = null;
    }
  }, []);

  useEffect(() => cleanupProvider, [cleanupProvider]);

  const startAuthorizedAd = useCallback(
    (provider) => {
      cleanupProvider();
      providerRef.current = provider;

      provider.subscribe((event) => {
        switch (event.type) {
          case 'adStart':
            setAdState({
              isActive: true,
              duration: event.duration,
              remainingSeconds: event.duration,
              skippable: Boolean(event.skippable),
              skipEnabled: false,
              lastCompletedReason: null,
            });
            break;
          case 'adTimeUpdate':
            setAdState((prev) => ({
              ...prev,
              remainingSeconds: event.remainingSeconds,
              duration: event.duration,
            }));
            break;
          case 'adSkipEnabled':
            setAdState((prev) => ({
              ...prev,
              skipEnabled: true,
            }));
            break;
          case 'adComplete':
            setAdState({
              isActive: false,
              duration: 0,
              remainingSeconds: 0,
              skippable: false,
              skipEnabled: false,
              lastCompletedReason: event.reason,
            });
            break;
          default:
            break;
        }
      });

      provider.start();
    },
    [cleanupProvider]
  );

  const skipAuthorizedAd = useCallback(() => {
    if (!providerRef.current) return false;
    return providerRef.current.skip();
  }, []);

  const cancelAuthorizedAd = useCallback(() => {
    cleanupProvider();
    setAdState(INITIAL_AD_STATE);
  }, [cleanupProvider]);

  return {
    adState,
    startAuthorizedAd,
    skipAuthorizedAd,
    cancelAuthorizedAd,
  };
}
