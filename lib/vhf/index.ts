import { airframesMessage, decodeAirframes } from './airframes';
import { ATS_LABELS, decodeAts } from './ats';
import { decodeFmc } from './fmc';
import { avionicsFields, decodeDeparture } from './reports';
import type {
  PayloadDetails,
  VhfPayloadInput,
  VhfPayloadResult,
} from './types';

export type { VhfPayloadInput, VhfPayloadResult } from './types';

const FMC_SUBLABELS = new Set(['M1', 'M2', 'MD']);

function decodePayload({
  label,
  header,
  sublabel,
  body,
  receivedAt,
  missingStart = false,
  more = false,
}: VhfPayloadInput): PayloadDetails | null {
  const complete = !missingStart && !more;
  if (label === '_␡') return { type: 'link-ack', title: 'Link acknowledgment' };
  if (label === 'Q0') return { type: 'link-test', title: 'ACARS link test' };
  const wrapper = label === 'H1' && sublabel && /^\/(B0|BA|B6) /.exec(body);
  const applicationLabel = wrapper ? wrapper[1] : label;
  if (complete && header && ATS_LABELS.has(applicationLabel)) {
    const ats = decodeAts(
      wrapper ? body.slice(wrapper[0].length) : body,
      applicationLabel,
    );
    if (ats) return ats;
  }

  const avionics = label === 'H1' && header?.sequence.startsWith('O');
  const airframes =
    complete && !(avionics && sublabel === '10')
      ? decodeAirframes({ label, sublabel, body, envelope: header?.envelope })
      : null;

  // Keep the browser's FMC presentation and partial-message details.
  const knownSource = label === 'H1' && FMC_SUBLABELS.has(sublabel ?? '');
  if (
    !missingStart &&
    (airframes?.decoder.name === 'arinc-702' || (!airframes && knownSource))
  ) {
    const decoded = decodeFmc(body, { complete, knownSource, airframes });
    if (decoded) return { ...decoded, protocol: 'ARINC 702' };
  }
  if (airframes) return airframesMessage(airframes, body);

  if (avionics) {
    return {
      type: 'avionics',
      title: 'Onboard avionics report',
      fields: avionicsFields(sublabel, complete ? body : '', receivedAt),
    };
  }
  if (complete && header && label === '4R') {
    const decoded = decodeDeparture(body, header.flight);
    if (decoded) return decoded;
  }
  if (knownSource)
    return { type: 'fmc', title: 'Flight management computer message' };
  return null;
}

/**
 * Decode a VHF application payload. The caller supplies the original downlink
 * header when available and indicates whether transport reassembly is complete.
 */
export function decodeVhfPayload(input: VhfPayloadInput): VhfPayloadResult {
  const { label, header, sublabel } = input;
  const decoded = decodePayload(input);
  const source =
    label === 'H1' && FMC_SUBLABELS.has(sublabel ?? '')
      ? `${sublabel} · Flight management computer`
      : header?.sequence.startsWith('S')
        ? 'System control'
        : null;

  return {
    type: 'unknown',
    title: 'ACARS message',
    integrity: 'unverified',
    protocol: ATS_LABELS.has(label) ? 'ARINC 622' : null,
    ...decoded,
    source,
    fields: (decoded?.fields ?? []).filter((field): field is [string, string] =>
      Boolean(field[1]),
    ),
  };
}
