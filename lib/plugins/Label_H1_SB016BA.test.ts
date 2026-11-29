import { beforeEach, describe, expect, test } from '@jest/globals';
import { MessageDecoder } from '../MessageDecoder';
import { Label_H1_SB016BA } from './Label_H1_SB016BA';

const rows = [
  'SB016BA_250011-220  2800   30000',
  '011-220  2700   60000',
  'ER123456 -02  25 11-22034001821000M07',
  ' 800 600 200  20    5 70',
  '2100  700 430 8901000.... 7700600....... 360',
  '2000  710 460 8901000.... 7800600....... 360',
  '  60  70 530  490  560    0    1000000000FA8',
  '  60  70 490  510  600    0    0000000000FA8',
  ' 85100105',
];
const message = { label: 'H1', sublabel: '10', text: rows.join('\n') };

describe('Label H1 SB016BA', () => {
  let decoder: MessageDecoder;
  let plugin: Label_H1_SB016BA;

  beforeEach(() => {
    decoder = new MessageDecoder();
    plugin = new Label_H1_SB016BA(decoder);
  });

  test('matches qualifiers', () => {
    expect(plugin.name).toBe('label-h1-sb016ba');
    expect(plugin.qualifiers()).toEqual({
      labels: ['H1'],
      preambles: ['SB016BA_', '#10BSB016BA_'],
    });
  });

  test.each([
    { variant: 'with a separate sublabel', input: message },
    {
      variant: 'with an inline source prefix',
      input: { label: 'H1', text: '#10B' + rows.join('\r\n') + '\r\n' },
    },
  ])('dispatches a complete report $variant', ({ input }) => {
    const result = decoder.decode(input);
    expect(result.decoded).toBe(true);
    expect(result.decoder).toMatchObject({
      name: 'label-h1-sb016ba',
      decodeLevel: 'partial',
    });
    expect(result.formatted.description).toBe(
      'Aircraft Condition Monitoring Report',
    );
    expect(result.raw).toEqual({
      report_code: 'SB016BA',
      message_timestamp: 45296,
      flight_phase: 'ER',
      altitude: 34001,
      mach: 0.821,
      bank_angle: -0.2,
      pitch_angle: 2.5,
      fuel_temperature: 11,
      total_air_temperature: -22,
      oil_quantity: [21, 20],
      oil_temperature: [70, 71],
      oil_pressure: [43, 46],
      n1: [89, 89],
      n2: [100, 100],
      fuel_flow: [7700, 7800],
      tentative_egt: [600, 600],
      engine_row_pressure: [3.6, 3.6],
    });
    expect(
      result.formatted.items.filter(({ code }) =>
        ['SUMMARY', 'SUFFIX', 'TRAILER'].includes(code),
      ),
    ).toEqual([]);
    const newline = input.text.includes('\r\n') ? '\r\n' : '\n';
    expect(result.remaining.text).toBe(
      [
        '250011-220  2800   30000',
        rows[1],
        '000M07',
        rows[3],
        '...........',
        '...........',
        ...rows.slice(6),
      ].join(newline),
    );
    expect(result.message?.text).toBe(input.text);
  });

  test.each([
    {
      capture: 'G-VIIW at 18:21:09 UTC',
      rows: [
        'SB016BA_275011-227  2825   30000',
        '011-226  2700   60000',
        'ER182109 -02  25 11-22733993823000M07',
        ' 800 600 200  20    5 70',
        '2317  704 432 8961003.... 7706611....... 363',
        '2050  711 460 8971005.... 7830612....... 363',
        '  60  70 533  490  560    0    1000000000FA8',
        '  64  71 493  510  600    0    0000000000FA8',
        ' 86104107',
      ],
      raw: {
        altitude: 33993,
        mach: 0.823,
        bank_angle: -0.2,
        pitch_angle: 2.5,
        fuel_temperature: 11,
        total_air_temperature: -22.7,
        engine_row_pressure: [3.63, 3.63],
        oil_quantity: [23.17, 20.5],
        oil_temperature: [70.4, 71.1],
        oil_pressure: [43.2, 46],
        n1: [89.6, 89.7],
        n2: [100.3, 100.5],
        fuel_flow: [7706, 7830],
        tentative_egt: [611, 612],
      },
      formatted: {
        'Bank angle': '-0.2°',
        'Pitch angle': '2.5°',
        'Fuel temperature': '11 °C',
        'Total air temperature (TAT)': '-22.7 °C',
        'Engine oil quantity':
          'Engine row 1: 23.17 US qt / Engine row 2: 20.50 US qt',
        'Oil temperature': 'Engine row 1: 70.4 °C / Engine row 2: 71.1 °C',
        'Oil pressure': 'Engine row 1: 43.2 psi / Engine row 2: 46.0 psi',
        'Engine row pressure':
          'Engine row 1: 3.63 psia / Engine row 2: 3.63 psia',
        'Fan speed (N1)': 'Engine row 1: 89.6% / Engine row 2: 89.7%',
        'Second shaft speed (N2)':
          'Engine row 1: 100.3% / Engine row 2: 100.5%',
      },
      remainingEngineRows: ['...........', '...........'],
    },
    {
      capture: 'G-YMMI at 20:26:54 UTC',
      rows: [
        'SB016BA_3181A0-232..............',
        '1A0-231..............',
        'ER202654  00  23 12-23134006848000M07',
        ' 800 600 200  20    5 70',
        '1535 11601033 887 906 909 9938621  02028 362',
        '1822 11621072 891 911 90810072621  02047 362',
        '  60  75 413  620  700..................0028',
        '  65  81 613  600  680..................0028',
        ' 98106102',
      ],
      raw: {
        altitude: 34006,
        mach: 0.848,
        bank_angle: 0,
        pitch_angle: 2.3,
        fuel_temperature: 12,
        total_air_temperature: -23.1,
        engine_row_pressure: [3.62, 3.62],
        oil_quantity: [15.35, 18.22],
        oil_temperature: [116, 116.2],
        oil_pressure: [103.3, 107.2],
        n1: [88.7, 89.1],
        n2: [90.6, 91.1],
        n3: [90.9, 90.8],
        fuel_flow: [9938, 10072],
        tentative_egt: [621, 621],
        tentative_epr: [2.028, 2.047],
      },
      formatted: {
        'Bank angle': '0.0°',
        'Pitch angle': '2.3°',
        'Fuel temperature': '12 °C',
        'Total air temperature (TAT)': '-23.1 °C',
        'Engine oil quantity':
          'Engine row 1: 15.35 US qt / Engine row 2: 18.22 US qt',
        'Oil temperature': 'Engine row 1: 116.0 °C / Engine row 2: 116.2 °C',
        'Oil pressure': 'Engine row 1: 103.3 psi / Engine row 2: 107.2 psi',
        'Engine row pressure':
          'Engine row 1: 3.62 psia / Engine row 2: 3.62 psia',
        'Fan speed (N1)': 'Engine row 1: 88.7% / Engine row 2: 89.1%',
        'Second shaft speed (N2)': 'Engine row 1: 90.6% / Engine row 2: 91.1%',
        'High-pressure shaft speed (N3)':
          'Engine row 1: 90.9% / Engine row 2: 90.8%',
      },
      remainingEngineRows: ['', ''],
    },
  ])('decodes the $capture SDR capture', (fixture) => {
    const text = fixture.rows.join('\n');
    const result = plugin.decode({ ...message, text });

    expect(result.decoded).toBe(true);
    expect(result.decoder.decodeLevel).toBe('partial');
    expect(result.raw).toMatchObject(fixture.raw);
    expect(result.raw.n3).toEqual(fixture.raw.n3);
    expect(result.raw.tentative_epr).toEqual(fixture.raw.tentative_epr);
    const formatted = Object.fromEntries(
      result.formatted.items.map(({ label, value }) => [label, value]),
    );
    expect(formatted).toMatchObject(fixture.formatted);
    expect(formatted['High-pressure shaft speed (N3)']).toBe(
      fixture.formatted['High-pressure shaft speed (N3)'],
    );
    expect(result.remaining.text?.split('\n')).toEqual([
      fixture.rows[0].slice('SB016BA_'.length),
      fixture.rows[1],
      '000M07',
      fixture.rows[3],
      ...fixture.remainingEngineRows,
      ...fixture.rows.slice(6),
    ]);
  });

  test('keeps engine positions when an EPR reading is missing', () => {
    const engineRows = [...rows];
    engineRows[4] = '1612 10382401 801 816  00 6194542....... 286';
    engineRows[5] = '1331 11032279 804 815  00 6342541  )1425 291';
    const result = plugin.decode({ ...message, text: engineRows.join('\n') });

    expect(result.raw.n3).toBeUndefined();
    expect(result.raw.tentative_egt).toEqual([542, 541]);
    expect(result.raw.tentative_epr).toEqual([null, 1.425]);
    expect(result.raw.oil_temperature).toEqual([103.8, 110.3]);
    expect(result.raw.oil_pressure).toEqual([240.1, 227.9]);
    expect(result.raw.engine_row_pressure).toEqual([2.86, 2.91]);
    expect(result.remaining.text?.split('\n').slice(4, 6)).toEqual([
      '  00.......',
      '  00',
    ]);
    expect(result.formatted.items).toEqual(
      expect.arrayContaining([
        {
          type: 'tentative_egt',
          code: 'EGT',
          label: 'Exhaust gas temperature (EGT)',
          value: 'Engine row 1: 542 °C / Engine row 2: 541 °C',
        },
        {
          type: 'tentative_epr',
          code: 'EPR',
          label: 'Engine pressure ratio (EPR)',
          value: 'Engine row 1: Unavailable / Engine row 2: 1.425',
        },
      ]),
    );
  });

  test('keeps placeholder angles and the position of missing engine readings', () => {
    const text = message.text
      .replace(' -02  25', '........')
      .replace('2100  700', ' 00).....')
      .replace(' 460', '....')
      .replace(' 360', '....');
    const result = plugin.decode({ ...message, text });

    expect(result.decoder.decodeLevel).toBe('partial');
    expect(result.raw.bank_angle).toBeUndefined();
    expect(result.raw.pitch_angle).toBeUndefined();
    expect(result.remaining.text?.split('\n').slice(2, 6)).toEqual([
      '........000M07',
      rows[3],
      ' 00)....................',
      '...............',
    ]);
    expect(result.raw.oil_quantity).toEqual([null, 20]);
    expect(result.raw.oil_temperature).toEqual([null, 71]);
    expect(result.raw.oil_pressure).toEqual([43, null]);
    expect(result.raw.engine_row_pressure).toEqual([null, 3.6]);
    expect(result.formatted.items).toContainEqual({
      type: 'oil_quantity',
      code: 'OILQ',
      label: 'Engine oil quantity',
      value: 'Engine row 1: Unavailable / Engine row 2: 20.00 US qt',
    });
    expect(result.formatted.items).toContainEqual({
      type: 'engine_row_pressure',
      code: 'PRESS',
      label: 'Engine row pressure',
      value: 'Engine row 1: Unavailable / Engine row 2: 3.60 psia',
    });
  });

  test('matches the descent summary and a space-padded trailer', () => {
    // Complete capture from https://frlradar.nl/acars/.
    const text = [
      'SB016BA_519101-278  2937   30002',
      '101-278  2937   60002',
      'DC185329 -02  26-17-27933999806000M12',
      ' 800 600 200  20    5 70',
      '1850  610 668 828 999.... 8324566....... 363',
      '1665  606 719 828 998.... 7958566....... 363',
      '  46  55 523  440  460    0    0000000000FA8',
      '  44  54 483  380  450    0    1000000000FA8',
      ' 85 98 92',
    ].join('\r\n');
    const result = plugin.decode({ ...message, text });

    expect(result.decoder.decodeLevel).toBe('partial');
    expect(result.formatted.items).toContainEqual({
      type: 'flight_phase',
      code: 'PHASE',
      label: 'Flight phase',
      value: 'Descent (DC)',
    });
    expect(result.formatted.items).toContainEqual({
      type: 'fuel_temperature',
      code: 'FUELT',
      label: 'Fuel temperature',
      value: '-17 °C',
    });
    expect(result.raw).toMatchObject({
      flight_phase: 'DC',
      altitude: 33999,
      mach: 0.806,
      fuel_temperature: -17,
      total_air_temperature: -27.9,
    });
    expect(result.remaining.text?.split('\r\n')[2]).toBe('000M12');
    expect(result.remaining.text?.split('\r\n').at(-1)).toBe(' 85 98 92');
  });

  test('matches a taxi-out report with a space-padded altitude', () => {
    // Blocks O81A and O81B in the 24 July 2021 acarsdec capture.
    // https://github.com/mkhuthir/sdr/blob/b5f81694ba61d28a41b29207e9f574e8b15f7cb6/acars/acarsdec/2021_07_24_10_43_AM.log#L3711-L3749
    const text = [
      '#10BSB016BA_ 69101 427  6325   40002',
      '101 427  6400   20002',
      'TA065515  01 -02 35 424  473000000M03',
      ' 800 600 200  20    5 70',
      '1892  896 645 488 953....11388493.......1445',
      '1940  877 637 495 959.... 9622495.......1445',
      '  91  99 643  790  830    0    0000000000FA8',
      '  90  95 563  790  830    0    0000000000FA8',
      '106 95 97',
    ].join('\r\n');
    const result = plugin.decode({ label: 'H1', text });

    expect(result.decoder.decodeLevel).toBe('partial');
    expect(result.formatted.items).toContainEqual({
      type: 'flight_phase',
      code: 'PHASE',
      label: 'Flight phase',
      value: 'Taxi out (TA)',
    });
    expect(result.raw).toMatchObject({
      flight_phase: 'TA',
      altitude: 473,
      mach: 0,
      bank_angle: 0.1,
      pitch_angle: -0.2,
      fuel_temperature: 35,
      total_air_temperature: 42.4,
      engine_row_pressure: [14.45, 14.45],
    });
    expect(result.remaining.text?.split('\r\n')[2]).toBe('000M03');
    expect(result.remaining.text?.split('\r\n').at(-1)).toBe('106 95 97');
  });

  test.each([
    {
      key: 'fuel_temperature',
      summary: '...-220',
      remaining: '...000M07',
      raw: {
        total_air_temperature: -22,
      },
    },
    {
      key: 'total_air_temperature',
      summary: ' 11....',
      remaining: '....000M07',
      raw: {
        fuel_temperature: 11,
      },
    },
  ])(
    'keeps a placeholder for $key as raw text',
    ({ key, summary, remaining, raw }) => {
      const text = message.text.replace(' 11-220', summary);
      const result = plugin.decode({ ...message, text });

      expect(result.decoder.decodeLevel).toBe('partial');
      expect(result.raw[key]).toBeUndefined();
      expect(result.raw).toMatchObject(raw);
      expect(result.remaining.text?.split('\n')[2]).toBe(remaining);
    },
  );

  test('keeps a different trailer format in the remaining text', () => {
    const text = [...rows.slice(0, -1), '.........'].join('\n');
    const result = plugin.decode({ ...message, text });

    expect(result.decoder.decodeLevel).toBe('partial');
    expect(result.remaining.text?.split('\n').at(-1)).toBe('.........');
  });

  test.each([
    { variant: 'missing sublabel', input: { ...message, sublabel: undefined } },
    {
      variant: 'conflicting sublabel',
      input: { ...message, sublabel: 'M1', text: '#10B' + message.text },
    },
    {
      variant: 'invalid report time',
      input: { ...message, text: message.text.replace('123456', '126056') },
    },
    {
      variant: 'missing trailer',
      input: { ...message, text: rows.slice(0, -1).join('\n') },
    },
  ])('does not decode a report with $variant', ({ input }) => {
    const result = plugin.decode(input);
    expect(result.decoded).toBe(false);
    expect(result.decoder.decodeLevel).toBe('none');
    expect(result.remaining.text).toBe(input.text);
  });
});
