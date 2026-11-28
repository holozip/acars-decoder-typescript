import { describe, expect, test } from '@jest/globals';
import { decodeVhfPayload } from './index';

const receivedAt = '2000-01-01T12:01:05Z';

describe('decodeVhfPayload', () => {
  test('uses the existing Airframes decoder for standard messages', () => {
    const report = decodeVhfPayload({
      label: 'H1',
      body: 'REQPOS037B',
      receivedAt,
    });
    expect(report).toMatchObject({
      protocol: 'ARINC 702',
      integrity: 'verified',
      title: 'Request for Position Report',
    });
  });

  test('decodes a synthetic AFN contact and rejects a changed checksum', () => {
    const header = {
      sequence: 'F01',
      flight: 'ZZ0123',
      envelope: 'F01AZZ0123',
    };
    const body = '/KAAA.AFN/FMHZZZ123,.N000ZZ,AB1234,120102/FCOATC,019AA1';
    const input = { label: 'B0', receivedAt, header, body };
    const report = decodeVhfPayload(input);
    expect(report).toMatchObject({ type: 'afn', integrity: 'verified' });
    expect(report.fields).toContainEqual(['Callsign', 'ZZZ123']);
    expect(report.fields).toContainEqual(['Advertised applications', 'CPDLC']);

    const damaged = decodeVhfPayload({
      ...input,
      body: body.slice(0, -1) + '0',
    });
    expect(damaged.integrity).toBe('failed');
    expect(damaged.fields).toEqual([['Ground facility', 'KAAA']]);
  });

  test('withholds complete-payload decoding for a continuation without its start', () => {
    const report = decodeVhfPayload({
      label: 'H1',
      body: 'REQPOS037B',
      receivedAt,
      missingStart: true,
    });
    expect(report.type).toBe('unknown');
    expect(report.fields).toEqual([]);
  });

  test('keeps the synthetic SB016 air data qualified as likely', () => {
    const report = decodeVhfPayload({
      label: 'H1',
      sublabel: '10',
      header: { sequence: 'O01', flight: 'ZZ0123', envelope: 'O01AZZ0123#10B' },
      body: 'SB016BA_001\nER120102  0  20  0-20030000080000M00',
      receivedAt,
    });
    expect(report.type).toBe('avionics');
    expect(report.integrity).toBe('unverified');
    expect(report.fields).toContainEqual([
      'Likely pressure altitude',
      '30,000 ft',
    ]);
  });
});
