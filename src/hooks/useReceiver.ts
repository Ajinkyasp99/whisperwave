import { useCallback } from 'react';
import { engine } from '../audio/engine';
import { PROFILES } from '../dsp/profiles';
import { useStore } from '../store/useStore';

/** Opens and closes the microphone for decoding. */
export function useReceiver() {
  const listening = useStore((s) => s.listening);

  const toggle = useCallback(async () => {
    const { listening: on, profileId, setListening, setError } = useStore.getState();
    if (on) {
      engine.stopListening();
      setListening(false);
      return;
    }
    try {
      setError(null);
      await engine.startListening(PROFILES[profileId]);
      setListening(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(
        /denied|NotAllowed/i.test(msg)
          ? 'Microphone access was denied. Allow it in your browser settings, then try again.'
          : `Could not start the receiver: ${msg}`,
      );
    }
  }, []);

  return { listening, toggle };
}
