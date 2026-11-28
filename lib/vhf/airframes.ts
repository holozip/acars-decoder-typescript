import type { DecodeResult } from '../DecoderPluginInterface';
import type { PayloadDetails } from './types';
import { MessageDecoder } from '../MessageDecoder';
import { utcTime } from './fields';

const decoder = new MessageDecoder();

export function decodeAirframes({
  label,
  sublabel,
  body,
  envelope,
}: {
  label: string;
  sublabel?: string;
  body: string;
  envelope?: string;
}) {
  if (!body.trim()) return null;
  let result = decoder.decode({ label, sublabel, text: body });
  // Some operator plugins expect the original downlink header. Reuse its
  // exact spelling and give them the complete payload when that is required.
  if (!result.decoded && envelope)
    result = decoder.decode({ label, sublabel, text: envelope + body });
  if (!result.decoded) return null;
  if (
    result.decoder.name === 'arinc-702' &&
    !/[A-F0-9]{4}$/.test(body.replace(/[\r\n]/g, ''))
  )
    return null;
  // Airframes currently normalizes out-of-range minutes in this format.
  if (result.decoder.name === 'label-16-tod') {
    const [reported, , arrival] = body.split(',');
    if (
      !utcTime(reported) ||
      !/^(?:\d{4}|\d{6})$/.test(arrival) ||
      !utcTime(arrival, arrival.length === 6)
    )
      return null;
  }
  return result;
}

export function airframesMessage(
  result: DecodeResult,
  body: string,
): PayloadDetails {
  const fmc = result.decoder.name === 'arinc-702';
  if (result.decoder.name === 'label-16-tod') {
    const [reported, altitude, arrival] = body.split(',');
    const { position } = result.raw;
    const coordinates =
      position &&
      Math.abs(position.latitude) <= 90 &&
      Math.abs(position.longitude) <= 180 &&
      result.formatted.items.find(({ code }) => code === 'POS')?.value;
    return {
      type: 'position-eta',
      title: 'Position and ETA report',
      fields: [
        ['Report time', utcTime(reported)],
        [
          'Reported altitude',
          /^\d{1,5}$/.test(altitude) && `${altitude} (units unverified)`,
        ],
        ['Estimated arrival', utcTime(arrival, arrival.length === 6)],
        ['Position', coordinates],
      ],
    };
  }
  return {
    type: fmc ? 'fmc' : 'airline',
    title: result.formatted.description || 'ACARS message',
    protocol: fmc ? 'ARINC 702' : null,
    integrity: fmc && result.raw.checksum_algorithm ? 'verified' : 'unverified',
    fields: result.formatted.items.map(({ label, value }) => [label, value]),
  };
}
