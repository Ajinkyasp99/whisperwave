import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { engine } from '../audio/engine';
import { PROFILES, deriveParams, estimateSeconds } from '../dsp/profiles';
import { useStore } from '../store/useStore';

const RANGE_TEST_SECONDS = 12;

async function play(kind: 'message' | 'range test', start: () => Promise<number>) {
  const { transmitting, setError, startTransmit, endTransmit } = useStore.getState();
  if (transmitting) return;
  setError(null);
  startTransmit(kind);
  try {
    await start();
  } catch (e) {
    endTransmit(false);
    setError(e instanceof Error ? e.message : 'Could not start audio output.');
  }
}

/** A steady test signal, for finding out how far the other device can be. */
export function startRangeTest() {
  const { profileId, volume, drive } = useStore.getState();
  return play('range test', () => engine.rangePing(PROFILES[profileId], { volume, drive }, RANGE_TEST_SECONDS));
}

export function stopTransmit() {
  engine.stopTransmit();
  useStore.getState().endTransmit(false);
}

/** The current draft, measured against the current profile, and how to send it. */
export function useTransmit() {
  const { profileId, draft } = useStore(useShallow((s) => ({ profileId: s.profileId, draft: s.draft })));
  const params = useMemo(() => deriveParams(PROFILES[profileId]), [profileId]);
  const bytes = useMemo(() => new TextEncoder().encode(draft), [draft]);

  const excessBytes = Math.max(0, bytes.length - params.maxPayloadBytes);
  const canSend = draft.trim().length > 0 && excessBytes === 0;
  const seconds = canSend ? estimateSeconds(params, bytes.length) : 0;

  const send = () => {
    if (!canSend) return;
    const { volume, drive } = useStore.getState();
    void play('message', () => engine.transmit(bytes, PROFILES[profileId], { volume, drive }));
  };

  return { canSend, excessBytes, seconds, send };
}
