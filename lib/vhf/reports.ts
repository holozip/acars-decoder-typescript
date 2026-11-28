import type { PayloadDetails, PayloadField } from './types';
import { ALTITUDE_FORMAT, NEARBY_REPORT_MS, utcTime } from './fields';

const UTC_DAY_MS = 24 * 60 * 60 * 1000;

export function decodeDeparture(
  body: string,
  flight: string,
): PayloadDetails | null {
  const match =
    /^C32[A-Z0-9]{3}\s+1OS[A-Z]FL (AC\d{4})\/\d{2}\/\d{2} ([A-Z]{3}) ([A-Z]{3}) \d+ (\d{4})Z(?= |$)/.exec(
      body,
    );
  if (!match || match[1] !== flight) return null;
  const [, , origin, destination, time] = match;
  const reportedTime = utcTime(time, false);
  if (!reportedTime) return null;
  return {
    type: 'departure',
    title: 'Departure report',
    fields: [
      ['Departure', origin],
      ['Destination', destination],
      ['Reported time', reportedTime],
    ],
  };
}

export function avionicsFields(
  sublabel: string | undefined,
  body: string,
  receivedAt: string,
) {
  const fields: PayloadField[] = [['Sublabel', sublabel]];
  if (sublabel !== '10') return fields;
  // Honeywell US20240243805A1 documents O/H1/10 as an ACMS routing example.
  fields.push([
    'Probable source',
    'Aircraft Condition Monitoring System (ACMS)',
  ]);
  const report = /^(SB\d{3})([A-Z]{2}_\d{3})(?=\d|\s|$)/.exec(body);
  if (!report) return fields;
  fields.push(['Report code', report[1]], ['Header code', report[2]]);

  const erRow = /^ER(\d{6})(?=[ \t]|$)([^\r\n]*)/m.exec(body);
  const clock = erRow?.[1];
  const time = utcTime(clock);
  if (time) {
    const [hours, minutes, seconds] = clock!.match(/../g)!.map(Number);
    const clockMs = ((hours * 60 + minutes) * 60 + seconds) * 1000;
    const receivedMs = Date.parse(receivedAt) % UTC_DAY_MS;
    const gap = Math.abs(receivedMs - clockMs);
    // A matching clock supports the UTC interpretation, including across midnight.
    if (Math.min(gap, UTC_DAY_MS - gap) <= NEARBY_REPORT_MS)
      fields.push(['Likely report time', time]);
  }
  // Two SB016 BA reports support this fixed-width interpretation of the ER row.
  const airData =
    time &&
    report[1] === 'SB016' &&
    report[2].startsWith('BA_') &&
    /^[ \t]+[+-]?\d{1,2}[ \t]+[+-]?\d{1,2}[ \t]+[+-]?\d{1,2}([+-]\d{3})(\d{5})(\d{3})\d{3}M\d{2}[ \t]*$/.exec(
      erRow![2],
    );
  if (airData) {
    const [, temperature, altitude, mach] = airData;
    fields.push(
      [
        'Likely pressure altitude',
        `${ALTITUDE_FORMAT.format(Number(altitude))} ft`,
      ],
      ['Likely Mach', (Number(mach) / 1000).toFixed(3)],
      [
        'Likely total air temperature',
        `${(Number(temperature) / 10).toFixed(1).replace('-', '−')} °C`,
      ],
    );
  }
  fields.push([
    airData ? 'Other telemetry' : 'Telemetry',
    'Field definitions and units unverified',
  ]);
  return fields;
}
