import { DateTimeUtils } from '../DateTimeUtils';
import { DecoderPlugin } from '../DecoderPlugin';
import { DecodeResult, Message, Options } from '../DecoderPluginInterface';
import { ResultFormatter } from '../utils/result_formatter';

const REPORT_CODE = 'SB016BA';
const PREAMBLE = `${REPORT_CODE}_`;
const SOURCE = '#10B';
const ROW_WIDTHS = [32, 21, 37, 24, 44, 44, 44, 44, 9];
// ER, HHMMSS, 15 unmapped characters, inferred altitude and Mach, then a six-character suffix.
const EN_ROUTE_SUMMARY =
  /^ER((?:[01]\d|2[0-3])[0-5]\d[0-5]\d)[ .\d-]{15}(\d{5})(\d{3})\d{3}[A-Z]\d{2}$/;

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
    const summary = EN_ROUTE_SUMMARY.exec(lines[2] ?? '');
    if (
      !summary ||
      lines.length !== ROW_WIDTHS.length ||
      !ROW_WIDTHS.every((width, index) => lines[index].length === width)
    ) {
      return this.failUnknown(result, text, options);
    }

    const [, time, altitude, mach] = summary;
    const timestamp = DateTimeUtils.convertHHMMSSToTod(time);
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
      'En route (ER)',
      'ER',
    );
    // Nearby FMC position reports corroborate the altitude. The adjacent value is consistent with cruise Mach.
    ResultFormatter.raw(
      result,
      'inferred_altitude',
      'ALT',
      'Altitude (inferred)',
      `${altitudeFeet} ft`,
      altitudeFeet,
    );
    ResultFormatter.raw(
      result,
      'inferred_mach',
      'MACH',
      'Mach (inferred)',
      machNumber.toFixed(3),
      machNumber,
    );
    ResultFormatter.unknown(result, text);
    this.setDecodeLevel(result, true);
    return result;
  }
}
