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
  '  60  70 490  510  601    0    0000000000FA8',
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
      oil_quantity_left: 21,
      oil_quantity_right: 20,
      oil_temperature_left: 70,
      oil_temperature_right: 71,
      oil_pressure_left: 43,
      oil_pressure_right: 46,
      n1_left: 89,
      n1_right: 89,
      n2_left: 100,
      n2_right: 100,
      fuel_flow_left: 7700,
      fuel_flow_right: 7800,
      tentative_egt_left: 600,
      tentative_egt_right: 600,
      engine_row_pressure_left: 3.6,
      engine_row_pressure_right: 3.6,
      idg_oil_inlet_temperature_left: 60,
      idg_oil_inlet_temperature_right: 60,
      idg_oil_outlet_temperature_left: 70,
      idg_oil_outlet_temperature_right: 70,
      backup_generator_oil_inlet_temperature_left: 49,
      backup_generator_oil_inlet_temperature_right: 51,
      backup_generator_oil_outlet_temperature_left: 56,
      backup_generator_oil_outlet_temperature_right: 60.1,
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
        ' 530    0    1000000000FA8',
        ' 490    0    0000000000FA8',
        rows[8],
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
        engine_row_pressure_left: 3.63,
        engine_row_pressure_right: 3.63,
        oil_quantity_left: 23.17,
        oil_quantity_right: 20.5,
        oil_temperature_left: 70.4,
        oil_temperature_right: 71.1,
        oil_pressure_left: 43.2,
        oil_pressure_right: 46,
        n1_left: 89.6,
        n1_right: 89.7,
        n2_left: 100.3,
        n2_right: 100.5,
        fuel_flow_left: 7706,
        fuel_flow_right: 7830,
        tentative_egt_left: 611,
        tentative_egt_right: 612,
        idg_oil_inlet_temperature_left: 60,
        idg_oil_inlet_temperature_right: 64,
        idg_oil_outlet_temperature_left: 70,
        idg_oil_outlet_temperature_right: 71,
        backup_generator_oil_inlet_temperature_left: 49,
        backup_generator_oil_inlet_temperature_right: 51,
        backup_generator_oil_outlet_temperature_left: 56,
        backup_generator_oil_outlet_temperature_right: 60,
      },
      formatted: {
        'Bank angle': '-0.2°',
        'Pitch angle': '2.5°',
        'Fuel temperature': '11 °C',
        'Total air temperature (TAT)': '-22.7 °C',
        'Engine oil quantity (L)': '23.17 US qt',
        'Engine oil quantity (R)': '20.50 US qt',
        'Oil temperature (L)': '70.4 °C',
        'Oil temperature (R)': '71.1 °C',
        'IDG oil inlet temperature (L)': '60 °C',
        'IDG oil inlet temperature (R)': '64 °C',
        'IDG oil outlet temperature (L)': '70 °C',
        'IDG oil outlet temperature (R)': '71 °C',
        'Backup generator oil inlet temperature (L)': '49.0 °C',
        'Backup generator oil inlet temperature (R)': '51.0 °C',
        'Backup generator oil outlet temperature (L)': '56.0 °C',
        'Backup generator oil outlet temperature (R)': '60.0 °C',
        'Oil pressure (L)': '43.2 psi',
        'Oil pressure (R)': '46.0 psi',
        'Engine row pressure (L)': '3.63 psia',
        'Engine row pressure (R)': '3.63 psia',
        'Fan speed (N1) (L)': '89.6%',
        'Fan speed (N1) (R)': '89.7%',
        'Second shaft speed (N2) (L)': '100.3%',
        'Second shaft speed (N2) (R)': '100.5%',
      },
      remainingEngineRows: ['...........', '...........'],
      remainingAuxiliaryRows: [
        ' 533    0    1000000000FA8',
        ' 493    0    0000000000FA8',
      ],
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
        engine_row_pressure_left: 3.62,
        engine_row_pressure_right: 3.62,
        oil_quantity_left: 15.35,
        oil_quantity_right: 18.22,
        oil_temperature_left: 116,
        oil_temperature_right: 116.2,
        oil_pressure_left: 103.3,
        oil_pressure_right: 107.2,
        n1_left: 88.7,
        n1_right: 89.1,
        n2_left: 90.6,
        n2_right: 91.1,
        n3_left: 90.9,
        n3_right: 90.8,
        fuel_flow_left: 9938,
        fuel_flow_right: 10072,
        tentative_egt_left: 621,
        tentative_egt_right: 621,
        tentative_epr_left: 2.028,
        tentative_epr_right: 2.047,
        idg_oil_inlet_temperature_left: 60,
        idg_oil_inlet_temperature_right: 65,
        idg_oil_outlet_temperature_left: 75,
        idg_oil_outlet_temperature_right: 81,
        backup_generator_oil_inlet_temperature_left: 62,
        backup_generator_oil_inlet_temperature_right: 60,
        backup_generator_oil_outlet_temperature_left: 70,
        backup_generator_oil_outlet_temperature_right: 68,
      },
      formatted: {
        'Bank angle': '0.0°',
        'Pitch angle': '2.3°',
        'Fuel temperature': '12 °C',
        'Total air temperature (TAT)': '-23.1 °C',
        'Engine oil quantity (L)': '15.35 US qt',
        'Engine oil quantity (R)': '18.22 US qt',
        'Oil temperature (L)': '116.0 °C',
        'Oil temperature (R)': '116.2 °C',
        'IDG oil inlet temperature (L)': '60 °C',
        'IDG oil inlet temperature (R)': '65 °C',
        'IDG oil outlet temperature (L)': '75 °C',
        'IDG oil outlet temperature (R)': '81 °C',
        'Backup generator oil inlet temperature (L)': '62.0 °C',
        'Backup generator oil inlet temperature (R)': '60.0 °C',
        'Backup generator oil outlet temperature (L)': '70.0 °C',
        'Backup generator oil outlet temperature (R)': '68.0 °C',
        'Oil pressure (L)': '103.3 psi',
        'Oil pressure (R)': '107.2 psi',
        'Engine row pressure (L)': '3.62 psia',
        'Engine row pressure (R)': '3.62 psia',
        'Fan speed (N1) (L)': '88.7%',
        'Fan speed (N1) (R)': '89.1%',
        'Second shaft speed (N2) (L)': '90.6%',
        'Second shaft speed (N2) (R)': '91.1%',
        'High-pressure shaft speed (N3) (L)': '90.9%',
        'High-pressure shaft speed (N3) (R)': '90.8%',
      },
      remainingEngineRows: ['', ''],
      remainingAuxiliaryRows: [
        ' 413..................0028',
        ' 613..................0028',
      ],
    },
  ])('decodes the $capture SDR capture', (fixture) => {
    const text = fixture.rows.join('\n');
    const result = plugin.decode({ ...message, text });

    expect(result.decoded).toBe(true);
    expect(result.decoder.decodeLevel).toBe('partial');
    expect(result.raw).toMatchObject(fixture.raw);
    expect(result.raw.n3_left).toEqual(fixture.raw.n3_left);
    expect(result.raw.n3_right).toEqual(fixture.raw.n3_right);
    expect(result.raw.tentative_epr_left).toEqual(
      fixture.raw.tentative_epr_left,
    );
    expect(result.raw.tentative_epr_right).toEqual(
      fixture.raw.tentative_epr_right,
    );
    const formatted = Object.fromEntries(
      result.formatted.items.map(({ label, value }) => [label, value]),
    );
    expect(formatted).toMatchObject(fixture.formatted);
    expect(result.remaining.text?.split('\n')).toEqual([
      fixture.rows[0].slice('SB016BA_'.length),
      fixture.rows[1],
      '000M07',
      fixture.rows[3],
      ...fixture.remainingEngineRows,
      ...fixture.remainingAuxiliaryRows,
      fixture.rows[8],
    ]);
  });

  test('decodes generator oil temperatures in a PW4090 report', () => {
    const text = [
      'SB016BA_ 59034-353..........15DC',
      '034-355..........12DC',
      'ER123616  00  19-14-32538999843000E22',
      ' 800 600 200  20    5 70',
      '1611 10442144 826 831  00 6428557  )1409 280',
      '1436 10102272 825 829  00 6552557  )1408 275',
      '  74  86 383  930 1000..........800082040880',
      '  76  88 383  170  260..........800084040880',
      ' 68103 83',
    ].join('\n');
    const result = decoder.decode({ ...message, text });

    expect(result.raw).toMatchObject({
      idg_oil_inlet_temperature_left: 74,
      idg_oil_outlet_temperature_left: 86,
      idg_oil_inlet_temperature_right: 76,
      idg_oil_outlet_temperature_right: 88,
      backup_generator_oil_inlet_temperature_left: 93,
      backup_generator_oil_outlet_temperature_left: 100,
      backup_generator_oil_inlet_temperature_right: 17,
      backup_generator_oil_outlet_temperature_right: 26,
    });
    expect(result.remaining.text?.split('\n').slice(-3)).toEqual([
      ' 383..........800082040880',
      ' 383..........800084040880',
      ' 68103 83',
    ]);
  });

  test('keeps engine positions when an EPR reading is missing', () => {
    const engineRows = [...rows];
    engineRows[4] = '1612 10382401 801 816  00 6194542....... 286';
    engineRows[5] = '1331 11032279 804 815  00 6342541  )1425 291';
    const result = plugin.decode({ ...message, text: engineRows.join('\n') });

    expect(result.raw.n3_left).toBeUndefined();
    expect(result.raw.n3_right).toBeUndefined();
    expect(result.raw).toMatchObject({
      tentative_egt_left: 542,
      tentative_egt_right: 541,
      tentative_epr_left: null,
      tentative_epr_right: 1.425,
      oil_temperature_left: 103.8,
      oil_temperature_right: 110.3,
      oil_pressure_left: 240.1,
      oil_pressure_right: 227.9,
      engine_row_pressure_left: 2.86,
      engine_row_pressure_right: 2.91,
    });
    expect(result.remaining.text?.split('\n').slice(4, 6)).toEqual([
      '  00.......',
      '  00',
    ]);
    expect(result.formatted.items).toEqual(
      expect.arrayContaining([
        {
          type: 'tentative_egt_left',
          code: 'EGT_L',
          label: 'Exhaust gas temperature (EGT) (L)',
          value: '542 °C',
        },
        {
          type: 'tentative_egt_right',
          code: 'EGT_R',
          label: 'Exhaust gas temperature (EGT) (R)',
          value: '541 °C',
        },
        {
          type: 'tentative_epr_left',
          code: 'EPR_L',
          label: 'Engine pressure ratio (EPR) (L)',
          value: '—',
        },
        {
          type: 'tentative_epr_right',
          code: 'EPR_R',
          label: 'Engine pressure ratio (EPR) (R)',
          value: '1.425',
        },
      ]),
    );
  });

  test('keeps placeholder angles and the position of missing engine readings', () => {
    const text = message.text
      .replace(' -02  25', '........')
      .replace('2100  700', ' 00).....')
      .replace(' 460', '....')
      .replace(' 360', '....')
      .replace('  60  70 530  490', '  -4  0) 530   0)');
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
    expect(result.remaining.text?.split('\n')[6]).toBe(
      '  0) 530   0)    0    1000000000FA8',
    );
    expect(result.raw).toMatchObject({
      oil_quantity_left: null,
      oil_quantity_right: 20,
      oil_temperature_left: null,
      oil_temperature_right: 71,
      oil_pressure_left: 43,
      oil_pressure_right: null,
      engine_row_pressure_left: null,
      engine_row_pressure_right: 3.6,
      idg_oil_inlet_temperature_left: -4,
      idg_oil_outlet_temperature_left: null,
      idg_oil_outlet_temperature_right: 70,
      backup_generator_oil_inlet_temperature_left: null,
      backup_generator_oil_inlet_temperature_right: 51,
      backup_generator_oil_outlet_temperature_left: 56,
      backup_generator_oil_outlet_temperature_right: 60.1,
    });
    expect(result.formatted.items).toContainEqual({
      type: 'oil_quantity_right',
      code: 'OILQ_R',
      label: 'Engine oil quantity (R)',
      value: '20.00 US qt',
    });
    expect(result.formatted.items).toContainEqual({
      type: 'oil_pressure_right',
      code: 'OILP_R',
      label: 'Oil pressure (R)',
      value: '—',
    });
    expect(result.formatted.items).toContainEqual({
      type: 'engine_row_pressure_right',
      code: 'PRESS_R',
      label: 'Engine row pressure (R)',
      value: '3.60 psia',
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
      engine_row_pressure_left: 14.45,
      engine_row_pressure_right: 14.45,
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
