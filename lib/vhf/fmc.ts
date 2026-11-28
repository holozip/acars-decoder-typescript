import type { DecodeResult, RawFields } from '../DecoderPluginInterface';
import type { PayloadDetails, PayloadField } from './types';
import { ALTITUDE_FORMAT, coordinate, flightLevel, utcTime } from './fields';

const FMC_TYPES: [RegExp, string, string][] = [
  [/^POS[NS]\d{5}[EW]\d{6},/, 'fmc-position', 'Position report'],
  [/^PRG(?:\/|$)/, 'fmc-progress', 'FMC progress report'],
  [/^REQPWI(?:\/|$)/, 'fmc-wind-request', 'Predicted wind request'],
  [/^RESPWI\/AK(?:,|$)/, 'fmc-wind-receipt', 'Wind upload acknowledged by FMC'],
  [/^RESPWI\/AC(?:,|$)/, 'fmc-wind-acceptance', 'Wind upload accepted by crew'],
  [/^REJPWI(?:,|\/|$)/, 'fmc-wind-rejection', 'Wind data rejected'],
];

function apparentTrailer(body: string) {
  // These layouts delimit a trailer independently of the checksum algorithm.
  // Other endings can be ordinary data or an omitted trailer.
  if (!/[A-F0-9]{4}$/.test(body)) return false;
  const payload = body.slice(0, -4);
  if (/^POS[^/]*$/.test(body)) {
    const data = body.split(',');
    return (
      data.length === 10 &&
      !/^\d{1,5}$/.test(data[9]) &&
      /^\d{1,5}$/.test(data[9].slice(0, -4))
    );
  }
  return (
    /(?:\/DQ\d{3}|\/A[KC],\d{2,3}|\/DT[A-Z]{4},\d{0,2}[LCR]?,\d{1,5},\d{6},)$/.test(
      payload,
    ) ||
    /\/PR[^/]*,[MP]\d{2}$/.test(payload) ||
    /^REJPWI,.*\bWD\d{3},[A-Z]{3,5}$/.test(payload)
  );
}

function elementsOf(body: string, complete: boolean) {
  const [identifier, ...segments] = body.split('/');
  const elements = new Map<string, { data: string; settled: boolean }>();
  for (const [index, segment] of segments.entries()) {
    const code = segment.slice(0, 2);
    if (!elements.has(code)) {
      elements.set(code, {
        data: segment.slice(2),
        settled: complete || index < segments.length - 1,
      });
    }
  }
  return { identifier, elements };
}

function pounds(value: number | undefined) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    `${ALTITUDE_FORMAT.format(value)} lb (ARINC 702 scale)`
  );
}

function levelFromFeet(value: number | undefined) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value / 100) &&
    flightLevel(String(value / 100).padStart(3, '0'))
  );
}

function destinationFields(
  data: string | undefined,
  parsed: RawFields | null,
  routeDestination?: string,
): PayloadField[] {
  if (!data) return [];
  const [airport, runway, , clock] = data.split(',');
  if (!/^[A-Z]{4}$/.test(airport)) return [];
  let eta = utcTime(clock);
  const hours = Number(clock?.slice(0, 2));
  if (/^\d{6}$/.test(clock) && hours >= 24 && hours < 48) {
    // Some FMCs express next-day destination predictions using hours 24–47.
    const nextDay = utcTime(
      String(hours - 24).padStart(2, '0') + clock.slice(2),
    );
    if (nextDay) eta = `${nextDay} (+1 day)`;
  }
  return [
    [
      routeDestination ? 'Arrival prediction airport' : 'Destination',
      airport !== routeDestination && airport,
    ],
    ['Estimated arrival runway', /^\d{2}[LCR]?$/.test(runway) && runway],
    ['Estimated arrival', eta],
    ['Predicted fuel at arrival', pounds(parsed?.destination_fuel)],
  ];
}

function performanceFields(raw: RawFields): PayloadField[] {
  const {
    gross_weight: weight,
    center_of_gravity: center,
    cruise_altitude: cruise,
    reserve_fuel: reserves,
    cost_index: costIndex,
    transition_altitude: transition,
    assumed_temperature: assumed,
    cruise_temperature: cruiseTemperature,
  } = raw;
  return [
    ['Gross weight', pounds(weight)],
    [
      'Center of gravity',
      Number.isFinite(center) && `${center!.toFixed(1)}% MAC`,
    ],
    ['Planned cruise level', levelFromFeet(cruise)],
    ['Reserve fuel', pounds(reserves)],
    ['Cost index', Number.isFinite(costIndex) && String(costIndex)],
    [
      'Transition altitude',
      Number.isFinite(transition) &&
        `${ALTITUDE_FORMAT.format(transition!)} ft`,
    ],
    ['Assumed temperature', Number.isFinite(assumed) && `${assumed} °C`],
    [
      'Cruise temperature',
      Number.isFinite(cruiseTemperature) &&
        `${String(cruiseTemperature).replace('-', '−')} °C`,
    ],
  ];
}

function waypointList(values: string[]) {
  return values
    .filter((value) => /^[A-Z0-9]+$/.test(value))
    .map((value) => coordinate(value) ?? value)
    .join(' → ');
}

function positionReport(
  identifier: string,
  route: string | undefined,
  parsed: RawFields | null,
) {
  const [point, fix, at, level, next, eta, following, temp, wind, fuel] =
    identifier.split(',');
  const [trip, waypoints = ''] = (route ?? '').split(':F:', 2);
  const entries = waypoints.split(/\.+/).map((entry) => entry.split(':'));
  const annotations = entries
    .map(([, ...annotation]) => annotation.join(':'))
    .filter(Boolean);
  const windDigits = /^(\d{3})(\d{2,3})$/.exec(wind);
  const windDirection =
    parsed?.wind_direction ?? (windDigits ? +windDigits[1] : NaN);
  const windSpeed = parsed?.wind_speed ?? (windDigits ? +windDigits[2] : NaN);
  const temperature =
    parsed?.outside_air_temperature ??
    (/^[MP]\d{2}$/.test(temp)
      ? Number(temp.slice(1)) * (temp[0] === 'M' ? -1 : 1)
      : NaN);
  const origin =
    parsed?.departure_icao ?? /(?:^|:)DA:([A-Z]{4})(?:$|:)/.exec(trip)?.[1];
  const destination = /(?:^|:)AA:([A-Z]{4})(?:$|:)/.exec(trip)?.[1];
  const runway = /(?:^|:)R:(\d{2}[LCR]?)(?:$|:)/.exec(trip)?.[1];
  const altitude = levelFromFeet(parsed?.altitude) || flightLevel(level);
  const levelText =
    altitude &&
    `${altitude} (${ALTITUDE_FORMAT.format(+altitude.slice(2) * 100)} ft at standard pressure)`;
  const time = utcTime(at);
  const fields: PayloadField[] = [
    ['Position', coordinate(point.slice(3))],
    ['Reported fix', fix],
    ['Report time', time],
    ['Flight level', levelText],
    ['Next fix', next],
    ['Estimated crossing', utcTime(eta)],
    ['Following fix', following],
    [
      'Air temperature',
      Number.isFinite(temperature) &&
        `${temperature < 0 || Object.is(temperature, -0) ? '−' : '+'}${String(Math.abs(temperature)).padStart(2, '0')} °C`,
    ],
    [
      'Wind',
      windDirection >= 0 &&
        windDirection <= 360 &&
        Number.isFinite(windSpeed) &&
        `From ${String(windDirection).padStart(3, '0')}° at ${windSpeed} kt`,
    ],
    [
      'Possible fuel field',
      !parsed && /^\d{1,5}$/.test(fuel) && `${fuel} (units unverified)`,
    ],
    ['Departure', origin],
    ['Destination', destination],
    ['Departure runway', runway],
    ['Route', waypointList(entries.map(([name]) => name))],
    ['Route annotations', annotations.join(' · ')],
  ];
  return {
    fields,
    destination,
    positionContext: [time, fix, levelText].filter(Boolean),
  };
}

function windRejection(identifier: string): PayloadField[] {
  const at = /^REJPWI,(\d{6}),/.exec(identifier)?.[1];
  const codes = [...new Set(identifier.match(/\bWD\d{3}\b/g) ?? [])];
  const fixes = [
    ...new Set(
      [...identifier.matchAll(/\bWD\d{3},([A-Z]{3,5})(?=\.|$)/g)].map(
        ([, fix]) => fix,
      ),
    ),
  ];
  return [
    ['Report time', utcTime(at)],
    ['Diagnostic codes', codes.join(', ')],
    ['Affected waypoints', waypointList(fixes)],
  ];
}

// Airframes owns verified standard fields. The remaining text handling keeps
// route annotations, truncated drafts and wind acknowledgments readable.
export function decodeFmc(
  body: string,
  {
    complete,
    knownSource,
    airframes,
  }: {
    complete: boolean;
    knownSource: boolean;
    airframes: DecodeResult | null;
  },
): PayloadDetails | null {
  const text = body.replace(/[\r\n]/g, '');
  const match = FMC_TYPES.find(([pattern]) => pattern.test(text));
  if (!match) return null;
  const parsed =
    airframes?.decoder.name === 'arinc-702' && airframes.raw.checksum_algorithm
      ? airframes.raw
      : null;
  const verified = Boolean(parsed);
  if (!knownSource && !verified) return null;
  const [, type, title] = match;
  const fields: PayloadField[] = [];
  const result: PayloadDetails = {
    type,
    title,
    integrity: verified ? 'verified' : 'unverified',
    fields,
  };
  if (complete && !verified && apparentTrailer(text))
    return { ...result, integrity: 'failed' };

  const { identifier, elements } = elementsOf(
    verified ? text.slice(0, -4) : text,
    complete,
  );
  function settled(code: string) {
    const element = elements.get(code);
    return element?.settled ? element.data : undefined;
  }
  if (type === 'fmc-position' && (complete || elements.size > 0)) {
    const position = positionReport(
      identifier,
      settled('RP')?.replace(/^:/, ''),
      parsed,
    );
    result.positionContext = position.positionContext;
    fields.push(
      ...position.fields,
      ...destinationFields(settled('DT'), parsed, position.destination),
    );
  } else if (type === 'fmc-progress') {
    const at = /^([0-9]{6}),/.exec(elements.get('TS')?.data ?? '')?.[1];
    fields.push(
      ['Report time', utcTime(at)],
      ...destinationFields(settled('DT'), parsed),
    );
  } else if (type === 'fmc-wind-request') {
    const windQuery = /^((?:\d{3}(?:\.\d{3})*)?):(.*)$/.exec(
      elements.get('WQ')?.data ?? '',
    );
    if (windQuery) {
      fields.push(
        [
          'Requested levels',
          (
            parsed?.requested_alts?.map(levelFromFeet) ??
            windQuery[1].split('.').map(flightLevel)
          )
            .filter(Boolean)
            .join(', '),
        ],
        [
          'Waypoints',
          settled('WQ') &&
            waypointList(
              parsed?.route?.waypoints?.map(({ name }) => name) ??
                windQuery[2].split('.'),
            ),
        ],
        ['Desired flight level', levelFromFeet(parsed?.desired_alt)],
      );
    }
  } else if (type === 'fmc-wind-rejection' && complete) {
    fields.push(...windRejection(identifier));
  }

  if (parsed && (type === 'fmc-position' || type === 'fmc-progress')) {
    fields.push(
      ['Fuel remaining', pounds(parsed.fuel_remaining)],
      ...performanceFields(parsed),
    );
  }
  return result;
}
