import { describe, expect, test } from '@jest/globals';
import { MessageDecoder } from '../MessageDecoder';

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

describe('Label H1 SB016BA report', () => {
  const decoder = new MessageDecoder();

  test.each([
    message,
    { label: 'H1', text: '#10B' + rows.join('\r\n') + '\r\n' },
  ])('partially decodes a complete report', (input) => {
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
      inferred_altitude: 34001,
      inferred_mach: 0.821,
    });
    expect(result.remaining.text).toBe(input.text);
  });

  test.each([
    { ...message, sublabel: undefined },
    { ...message, sublabel: 'M1', text: '#10B' + message.text },
    { ...message, text: message.text.replace('123456', '126056') },
    { ...message, text: rows.slice(0, -1).join('\n') },
  ])('leaves unsupported input undecoded', (input) => {
    expect(decoder.decode(input).decoded).toBe(false);
  });
});
