import { Navigation } from 'lucide-react';
import { useDirectionFinder } from '../hooks/useDirectionFinder';
import { Button, Note } from './ui';

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const pointOf = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/**
 * Where the signal comes from, when the microphone can tell.
 *
 * That takes a stereo track (see directionFinder.ts). Most phones and laptops
 * only offer a mono one, and then this says so instead of showing a bearing.
 */
export function DirectionReadout() {
  const { bearing, confidence, compassHeading, compassNeedsPermission, compassActive, available, listening, requestCompassPermission } =
    useDirectionFinder();

  if (!listening) return <Note>Direction of the signal: start listening to find out.</Note>;
  if (!available) return <Note>Direction of the signal: this needs a stereo microphone, and this one is mono.</Note>;

  const locked = confidence > 0.25;
  return (
    <div className="flex items-center gap-4 py-2">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-plum-700">
        <Navigation
          className={`h-6 w-6 transition-transform duration-300 ${locked ? 'text-amber' : 'text-plum-400'}`}
          // The icon itself points to the north-east.
          style={{ transform: `rotate(${bearing - 45}deg)` }}
          aria-hidden
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="num font-semibold text-cream">
          {locked ? `Signal from ${bearing}°${compassActive ? `, ${pointOf(bearing)}` : ''}` : 'No clear direction yet'}
        </p>
        <p className="num text-sm text-lilac">
          Experimental.{compassActive && compassHeading !== null ? ` This device faces ${compassHeading}°.` : ''}
        </p>
      </div>
      {compassNeedsPermission && !compassActive && <Button onClick={() => void requestCompassPermission()}>Use compass</Button>}
    </div>
  );
}
