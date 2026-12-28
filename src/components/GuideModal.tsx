import { PROFILES, PROFILE_ORDER, deriveParams } from '../dsp/profiles';
import { audibilityOf, rangeOf } from './ProfilePicker';
import { Modal, Section } from './ui';

export function GuideModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="How it works">
      <div className="text-base leading-relaxed text-lilac [&_strong]:font-semibold [&_strong]:text-cream">
        <p>
          WhisperWave sends text from one device to another as sound: one plays it through a speaker, the other hears it
          through a microphone. There is no Wi-Fi, Bluetooth or pairing.
        </p>

        <Section title="Send a message">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>On the other device, open WhisperWave and choose Start listening.</li>
            <li>Choose the same range on both devices.</li>
            <li>Turn the sending device up to 80–100% and point its speaker at the other one.</li>
            <li>Write your message and choose Send.</li>
          </ol>
        </Section>

        <Section title="Choose a range">
          <dl className="space-y-3">
            {PROFILE_ORDER.map((id) => {
              const p = PROFILES[id];
              const band = deriveParams(p);
              return (
                <div key={id} className="sm:flex sm:gap-5">
                  <dt className="shrink-0 font-semibold text-cream sm:w-28">{p.name}</dt>
                  <dd className="num">
                    {rangeOf(p.rangeLabel)}, {(band.bandLow / 1000).toFixed(1)}–{(band.bandHigh / 1000).toFixed(1)} kHz.{' '}
                    {audibilityOf(p.audibility)}.
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>

        <Section title="Read the terrain">
          <p>
            Low pitch is on the left and high pitch on the right. Height is loudness, and time runs away from you: the
            newest sound is in front. The amber strip is the pitch your chosen range uses, so a message shows up as a
            ridge along it. Drag to turn the view.
          </p>
        </Section>

        <Section title="Scan and translate">
          <p>
            <strong>Scan</strong> names the lasting sounds around you, and can start receiving by itself when another
            device sends, even if you don&apos;t know which range it chose.
          </p>
          <p className="mt-3">
            <strong>Translate</strong> shows messages in your language. Where the browser can, it translates on this
            device, and nothing is sent anywhere. Translating speech in the room is different: most browsers recognise
            speech on their maker&apos;s servers, so you are asked first.
          </p>
        </Section>

        <Section title="Can noise look like a message?">
          <p>
            It is very unlikely. Damaged parts are repaired, and a message is shown only if its checksum then matches.
          </p>
        </Section>

        <Section title="Trying it between two phones">
          <p>
            Phones only allow the microphone on secure pages. If you run the app yourself, start it with{' '}
            <code className="text-cream">pnpm dev:https</code> and open the address it shows on both phones.
          </p>
        </Section>
      </div>
    </Modal>
  );
}
