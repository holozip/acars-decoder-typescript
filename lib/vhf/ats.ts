import type { PayloadDetails, PayloadField } from './types';
import { hasArinc622Checksum, hexBytes } from './checksum';
import { ALTITUDE_FORMAT, bitReader, coordinate, utcTime } from './fields';

const GROUND = '([A-Z0-9]{4}(?:[A-Z0-9]{3})?)';
// The leading dot in the seven-character aircraft address is padding.
const BINARY = new RegExp(
  `^/?${GROUND}\\.(AT1|CC1|DR1|ADS|DIS)([A-Z0-9.-]{7})((?:[A-F0-9]{2}){2,})$`,
);
const AFN = new RegExp(
  `^/?${GROUND}\\.(AFN/FMH([A-Z0-9]{1,7}),([A-Z0-9.-]{7}),([A-F0-9]{6})?,(\\d{6})((?:/[^/]+)*))([A-F0-9]{4})$`,
);
const REPLIES = ['WILCO', 'UNABLE', 'STANDBY', 'ROGER', 'AFFIRM', 'NEGATIVE'];
const ATS_TYPES = new Map([
  ['B0', { type: 'afn', title: 'AFN message', groundField: 'Ground facility' }],
  [
    'BA',
    { type: 'cpdlc', title: 'CPDLC message', groundField: 'Ground address' },
  ],
  [
    'B6',
    { type: 'adsc', title: 'ADS-C message', groundField: 'Ground address' },
  ],
]);
export const ATS_LABELS = new Set(ATS_TYPES.keys());

function downlinkPdu(bytes: number[]) {
  const { read, paddingOnly } = bitReader(bytes);

  // FANS-1/A unaligned PER. Optional fields are announced before the
  // message header and its first downlink element.
  const moreElements = read(1);
  const hasReference = read(1);
  const hasTimestamp = read(1);
  const id = read(6);
  const reference = hasReference ? read(6) : null;
  let time;
  if (hasTimestamp) {
    const hours = read(5);
    const minutes = read(6);
    const seconds = read(6);
    if (
      hours === null ||
      hours >= 24 ||
      minutes === null ||
      minutes >= 60 ||
      seconds === null ||
      seconds >= 60
    )
      return null;
    time = `${[hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':')} UTC`;
  }
  const element = read(8);
  if (
    id === null ||
    (hasReference && reference === null) ||
    element === null ||
    element > 128
  )
    return null;

  const version = element === 73 && !moreElements ? read(4) : null;
  const supportedElement = !moreElements && paddingOnly();
  return {
    id,
    reference,
    time,
    element,
    version: supportedElement ? version : null,
    reply: supportedElement ? REPLIES[element] : undefined,
  };
}

function decodeCpdlc(type: string, bytes: number[], fields: PayloadField[]) {
  let title = 'CPDLC message';
  if (type === 'CC1') title = 'CPDLC connection confirmation';
  if (type === 'DR1') title = 'CPDLC disconnect request';
  if (type === 'DR1' && bytes.length === 0) return { title, fields };

  const pdu = downlinkPdu(bytes);
  if (!pdu) {
    fields.push(['Payload', 'Could not decode']);
    return { title, fields };
  }
  fields.push(
    ['Message ID', String(pdu.id)],
    ['Reference ID', pdu.reference?.toString()],
    ['Message time', pdu.time],
  );
  if (type === 'AT1' && pdu.reply) {
    title = `CPDLC · ${pdu.reply}`;
  } else if (type === 'CC1' && pdu.version !== null) {
    fields.push(['Protocol version', String(pdu.version)]);
  } else {
    fields.push(['First message element', `DM${pdu.element}`]);
  }
  return { title, fields };
}

function decodeAfn(match: RegExpExecArray, fields: PayloadField[]) {
  const [, , , callsign, registration, address, at, data] = match;
  fields.push(
    ['Callsign', callsign],
    ['Registration', registration.replace(/^\.+/, '')],
    ['ICAO aircraft address', address],
    ['Message time', utcTime(at)],
  );
  const response = /^\/FRP(\d)$/.exec(data);
  if (response) {
    fields.push(['Status code', response[1]]);
    return { title: 'AFN forwarding response', fields };
  }
  const completion = /^\/FCP([A-Z0-9]{4}(?:[A-Z0-9]{3})?),(\d)$/.exec(data);
  if (completion) {
    fields.push(
      ['Next ground facility', completion[1]],
      ['Status code', completion[2]],
    );
    return { title: 'AFN forwarding complete', fields };
  }
  const position = /\/FPO([^,]+),/.exec(data)?.[1];
  const applications = [
    ...new Set(
      [...data.matchAll(/\/FCO(ADS|ATC),\d{2}(?=\/|$)/g)].map(([, code]) =>
        code === 'ADS' ? 'ADS-C' : 'CPDLC',
      ),
    ),
  ];
  fields.push(
    ['Position', coordinate(position)],
    ['Advertised applications', applications.join(', ')],
  );
  return {
    title:
      position || applications.length ? 'AFN contact (logon)' : 'AFN message',
    fields,
  };
}

const ADS_REPORTS = new Map([
  [7, 'ADS-C basic report'],
  [9, 'ADS-C emergency report'],
  [10, 'ADS-C lateral deviation report'],
  [18, 'ADS-C vertical rate report'],
  [19, 'ADS-C altitude range report'],
  [20, 'ADS-C waypoint change report'],
]);
const ADS_GROUP_LENGTHS = new Map([
  [14, 5],
  [15, 5],
  [16, 4],
  [17, 3],
]);

function bearing(signed: number, scale: number) {
  return `${((signed * scale + 360) % 360).toFixed(1)}° true`;
}

function decodeAdsc(type: string, bytes: number[], fields: PayloadField[]) {
  if (type === 'DIS') return { title: 'ADS-C disconnect request', fields };
  let title = 'ADS-C message';
  // Decode the basic position and common optional groups described by libacars.
  for (let offset = 0; offset < bytes.length; ) {
    const tag = bytes[offset++];
    const basic = ADS_REPORTS.get(tag);
    const length = basic ? 10 : ADS_GROUP_LENGTHS.get(tag);
    if (!length || offset + length > bytes.length) {
      fields.push([
        'Remaining ADS-C data',
        length ? `Truncated group ${tag}` : `Group ${tag} left in raw text`,
      ]);
      break;
    }
    const group = bytes.slice(offset, offset + length);
    const { read } = bitReader(group);
    offset += length;
    if (basic) {
      if (title !== 'ADS-C message') {
        fields.push([
          'Remaining ADS-C data',
          'Additional position report left in raw text',
        ]);
        break;
      }
      title = basic;
      const lat = read(21, true)! * (180 / 2 ** 20);
      const lon = read(21, true)! * (180 / 2 ** 20);
      const altitude = read(16, true)! * 4;
      const seconds = read(15)! / 8;
      fields.push(
        [
          'Position',
          Math.abs(lat) <= 90 && `${lat.toFixed(5)}°, ${lon.toFixed(5)}°`,
        ],
        ['Pressure altitude', `${ALTITUDE_FORMAT.format(altitude)} ft`],
        ['Report offset', seconds < 3600 && `${seconds} s past the hour`],
      );
    } else if (tag === 14 || tag === 15) {
      const valid = !read(1);
      const heading = read(12, true)!;
      const speed = read(13)!;
      const climbRate = read(12, true)! * 16;
      const earth = tag === 14;
      fields.push(
        [earth ? 'Track' : 'Heading', valid && bearing(heading, 180 / 2048)],
        earth
          ? ['Ground speed', `${speed / 2} kt`]
          : ['Mach', (speed / 2000).toFixed(4)],
        [
          earth
            ? 'Earth-reference vertical rate'
            : 'Air-reference vertical rate',
          `${climbRate} ft/min`,
        ],
      );
    } else if (tag === 16) {
      const speed = read(9)! / 2;
      const valid = !read(1);
      const direction = read(9, true)!;
      fields.push(
        [
          'Wind',
          `${valid ? 'From ' + bearing(direction, 180 / 256) + ' at ' : ''}${speed} kt`,
        ],
        ['Air temperature', `${read(12, true)! / 4} °C`],
      );
    } else if (tag === 17) {
      fields.push([
        'ICAO aircraft address',
        group
          .map((byte) => byte.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase(),
      ]);
    }
  }
  return { title, fields };
}

function readEnvelope(body: string, type: string) {
  if (type === 'afn') {
    const match = AFN.exec(body);
    if (!match) return null;
    const [, ground, protectedText] = match;
    return {
      ground,
      protectedText,
      bytes: hexBytes(match.at(-1)!),
      contact: match,
    };
  }

  const match = BINARY.exec(body);
  if (!match) return null;
  const [, ground, application, registration, hex] = match;
  const adsApplication = application === 'ADS' || application === 'DIS';
  if ((type === 'adsc') !== adsApplication) return null;
  return {
    ground,
    application,
    protectedText: application + registration,
    bytes: hexBytes(hex),
  };
}

export function decodeAts(body: string, label: string): PayloadDetails | null {
  const match = ATS_TYPES.get(label);
  if (!match) return null;
  const { type, title, groundField } = match;
  const envelope = readEnvelope(body, type);
  if (!envelope) return null;
  const { ground, application, protectedText, bytes, contact } = envelope;
  const fields: PayloadField[] = [[groundField, ground]];
  const result = { type, protocol: 'ARINC 622', title, fields };
  if (!hasArinc622Checksum(protectedText, bytes))
    return { ...result, integrity: 'failed' };

  const pdu = bytes.slice(0, -2);
  const decoded = contact
    ? decodeAfn(contact, fields)
    : type === 'adsc'
      ? decodeAdsc(application!, pdu, fields)
      : decodeCpdlc(application!, pdu, fields);
  return { ...result, ...decoded, integrity: 'verified' };
}
