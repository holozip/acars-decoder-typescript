import { DateTimeUtils } from '../DateTimeUtils';
import { DecoderPlugin } from '../DecoderPlugin';
import { DecodeResult, Message, Options } from '../DecoderPluginInterface';
import { ResultFormatter } from '../utils/result_formatter';
import { RouteUtils } from '../utils/route_utils';

const REPORT_CODE = 'SB016BA';
const PREAMBLE = `${REPORT_CODE}_`;
const SOURCE = '#10B';
const ROW_WIDTHS = [32, 21, 37, 24, 44, 44, 44, 44, 9];
// Phase, HHMMSS, four fixed-width values, altitude, Mach, and two raw fields.
const REPORT_SUMMARY =
  /^(TA|ER|DC)((?:[01]\d|2[0-3])[0-5]\d[0-5]\d)([ .\d-]{15})( *\d{1,5})(\d{3})(\d{3})([A-Z]\d{2})$/;
const SIGNED_VALUE = /^-?\d+$/;
const ENGINE_VALUE = /^ *(\d+)$/;
const GENERATOR_TEMPERATURE_VALUE = /^ *(-?\d+)$/;
const EPR_VALUE = /^ {2}[0)](\d{4})$/;
const ENGINE_SIDES = [
  { key: 'left', code: 'L' },
  { key: 'right', code: 'R' },
] as const;

interface EngineField {
  key: string;
  code: string;
  label: string;
  columns: readonly [number, number];
  decimals: number;
  unit: string;
  pattern?: RegExp;
}

const ENGINE_FIELDS: readonly EngineField[] = [
  {
    key: 'oil_quantity',
    code: 'OILQ',
    label: 'Engine oil quantity',
    columns: [0, 4],
    decimals: 2,
    unit: ' US qt',
  },
  {
    key: 'oil_temperature',
    code: 'OILT',
    label: 'Oil temperature',
    columns: [4, 9],
    decimals: 1,
    unit: ' °C',
  },
  {
    key: 'oil_pressure',
    code: 'OILP',
    label: 'Oil pressure',
    columns: [9, 13],
    decimals: 1,
    unit: ' psi',
  },
  {
    key: 'n1',
    code: 'N1',
    label: 'Fan speed (N1)',
    columns: [13, 17],
    decimals: 1,
    unit: '%',
  },
  {
    key: 'n2',
    code: 'N2',
    label: 'Second shaft speed (N2)',
    columns: [17, 21],
    decimals: 1,
    unit: '%',
  },
  {
    key: 'n3',
    code: 'N3',
    label: 'High-pressure shaft speed (N3)',
    columns: [21, 25],
    decimals: 1,
    unit: '%',
  },
  {
    key: 'fuel_flow',
    code: 'FF',
    label: 'Fuel flow',
    columns: [25, 30],
    decimals: 0,
    unit: ' lb/h',
  },
  {
    key: 'tentative_egt',
    code: 'EGT',
    label: 'Exhaust gas temperature (EGT)',
    columns: [30, 33],
    decimals: 0,
    unit: ' °C',
  },
  {
    key: 'tentative_epr',
    code: 'EPR',
    label: 'Engine pressure ratio (EPR)',
    columns: [33, 40],
    decimals: 3,
    unit: '',
    pattern: EPR_VALUE,
  },
  {
    key: 'engine_row_pressure',
    code: 'PRESS',
    label: 'Engine row pressure',
    columns: [40, 44],
    decimals: 2,
    unit: ' psia',
  },
];

// The generator temperature interpretations fit the captures, but the wire
// layout is unverified.
const AUXILIARY_ENGINE_FIELDS: readonly EngineField[] = [
  {
    key: 'idg_oil_inlet_temperature',
    code: 'IDGTI',
    label: 'IDG oil inlet temperature',
    columns: [0, 4],
    decimals: 0,
    unit: ' °C',
    pattern: GENERATOR_TEMPERATURE_VALUE,
  },
  {
    key: 'idg_oil_outlet_temperature',
    code: 'IDGTO',
    label: 'IDG oil outlet temperature',
    columns: [4, 8],
    decimals: 0,
    unit: ' °C',
    pattern: GENERATOR_TEMPERATURE_VALUE,
  },
  {
    key: 'backup_generator_oil_inlet_temperature',
    code: 'BUGTI',
    label: 'Backup generator oil inlet temperature',
    columns: [12, 17],
    decimals: 1,
    unit: ' °C',
    pattern: GENERATOR_TEMPERATURE_VALUE,
  },
  {
    key: 'backup_generator_oil_outlet_temperature',
    code: 'BUGTO',
    label: 'Backup generator oil outlet temperature',
    columns: [17, 22],
    decimals: 1,
    unit: ' °C',
    pattern: GENERATOR_TEMPERATURE_VALUE,
  },
];

/** H1 engine condition report with nine fixed-width rows after block assembly. */
export class Label_H1_SB016BA extends DecoderPlugin {
  name = 'label-h1-sb016ba';

  qualifiers() {
    return { labels: ['H1'], preambles: [PREAMBLE, SOURCE + PREAMBLE] };
  }

  decode(message: Message, options: Options = {}): DecodeResult {
    const { label, sublabel, text } = message;
    const result = this.initResult(
      message,
      'Aircraft Condition Monitoring Report',
    );
    const hasSource = text.startsWith(SOURCE);
    const body = hasSource ? text.slice(SOURCE.length) : text;
    if (
      label !== 'H1' ||
      (sublabel ?? (hasSource ? '10' : undefined)) !== '10' ||
      !body.startsWith(PREAMBLE)
    ) {
      return this.failUnknown(result, text, options);
    }

    const lines = body.replace(/\r?\n$/, '').split(/\r?\n/);
    const summary = REPORT_SUMMARY.exec(lines[2] ?? '');
    if (
      !summary ||
      lines.length !== ROW_WIDTHS.length ||
      !ROW_WIDTHS.every((width, index) => lines[index].length === width)
    ) {
      return this.failUnknown(result, text, options);
    }

    const [
      ,
      phase,
      time,
      leadingValues,
      altitude,
      mach,
      trailingValue,
      suffix,
    ] = summary;
    const timestamp = DateTimeUtils.convertHHMMSSToTod(time);
    const phaseName =
      phase === 'TA' ? 'Taxi out' : RouteUtils.formatFlightState(phase);
    const altitudeFeet = Number(altitude);
    const machNumber = Number(mach) / 1000;
    ResultFormatter.raw(
      result,
      'report_code',
      'REPORT',
      'Report code',
      REPORT_CODE,
    );
    ResultFormatter.raw(
      result,
      'message_timestamp',
      'TIME',
      'Report time (UTC)',
      DateTimeUtils.timestampToString(timestamp),
      timestamp,
    );
    ResultFormatter.raw(
      result,
      'flight_phase',
      'PHASE',
      'Flight phase',
      `${phaseName} (${phase})`,
      phase,
    );
    // Nearby FMC position reports corroborate the altitude.
    ResultFormatter.raw(
      result,
      'altitude',
      'ALT',
      'Altitude',
      `${altitudeFeet} ft`,
      altitudeFeet,
    );
    ResultFormatter.raw(
      result,
      'mach',
      'MACH',
      'Mach',
      machNumber.toFixed(3),
      machNumber,
    );
    const bank = leadingValues.slice(0, 4);
    const pitch = leadingValues.slice(4, 8);
    const fuelTemperature = leadingValues.slice(8, 11);
    // This summary value agrees with TAT in nearby SB0022BA reports.
    const tat = leadingValues.slice(11, 15);
    let remainingSummary = '';
    for (const [rawReading, key, code, label, decimals, unit] of [
      [bank, 'bank_angle', 'BANK', 'Bank angle', 1, '°'],
      [pitch, 'pitch_angle', 'PITCH', 'Pitch angle', 1, '°'],
      [
        fuelTemperature,
        'fuel_temperature',
        'FUELT',
        'Fuel temperature',
        0,
        ' °C',
      ],
      [
        tat,
        'total_air_temperature',
        'TAT',
        'Total air temperature (TAT)',
        1,
        ' °C',
      ],
    ] as const) {
      const reading = rawReading.trim();
      if (!SIGNED_VALUE.test(reading)) {
        remainingSummary += rawReading;
        continue;
      }
      const value = Number(reading) / 10 ** decimals;
      ResultFormatter.raw(
        result,
        key,
        code,
        label,
        `${value.toFixed(decimals)}${unit}`,
        value,
      );
    }

    const remainingEngineRows = this.addEngineFields(
      result,
      [lines[4], lines[5]],
      ENGINE_FIELDS,
    );
    const remainingAuxiliaryRows = this.addEngineFields(
      result,
      [lines[6], lines[7]],
      AUXILIARY_ENGINE_FIELDS,
    );
    ResultFormatter.unknownArr(
      result,
      [
        lines[0].slice(PREAMBLE.length),
        lines[1],
        remainingSummary + trailingValue + suffix,
        lines[3],
        ...remainingEngineRows,
        ...remainingAuxiliaryRows,
        lines[8],
      ],
      body.includes('\r\n') ? '\r\n' : '\n',
    );
    this.setDecodeLevel(result, true);
    return result;
  }

  private addEngineFields(
    result: DecodeResult,
    rows: [string, string],
    fields: readonly EngineField[],
  ) {
    const remaining = ['', ''];
    let previousEnd = 0;
    for (const field of fields) {
      const [start, end] = field.columns;
      const pattern = field.pattern ?? ENGINE_VALUE;
      const values = rows.map((row, index) => {
        remaining[index] += row.slice(previousEnd, start);
        const rawReading = row.slice(start, end);
        const reading = pattern.exec(rawReading)?.[1];
        // Two-spool captures use dots or a padded 00 in the third-speed slot.
        if (
          reading === undefined ||
          (field.code === 'N3' && reading === '00')
        ) {
          remaining[index] += rawReading;
          return null;
        }
        return Number(reading) / 10 ** field.decimals;
      });
      previousEnd = end;
      if (values.every((value) => value === null)) continue;

      ENGINE_SIDES.forEach((side, index) => {
        const value = values[index];
        ResultFormatter.raw(
          result,
          `${field.key}_${side.key}`,
          `${field.code}_${side.code}`,
          `${field.label} (${side.code})`,
          value === null
            ? '—'
            : `${value.toFixed(field.decimals)}${field.unit}`,
          value,
        );
      });
    }
    return rows.map((row, index) => remaining[index] + row.slice(previousEnd));
  }
}
