export const ALTITUDE_FORMAT = new Intl.NumberFormat('en-GB');
export const NEARBY_REPORT_MS = 2 * 60 * 1000;
const COORDINATE = /^([NS])(\d{2})(\d{2})(\d)([EW])(\d{3})(\d{2})(\d)$/;

export function utcTime(value: string | undefined, includeSeconds = true) {
  const time = includeSeconds ? value : `${value}00`;
  const match = /^([01]\d|2[0-3])([0-5]\d)([0-5]\d)$/.exec(time ?? '');
  return (
    match &&
    `${match[1]}:${match[2]}${includeSeconds ? ':' + match[3] : ''} UTC`
  );
}

export function flightLevel(value: string | undefined) {
  return /^\d{3}$/.test(value ?? '') ? `FL${value}` : null;
}

export function coordinate(value: string | undefined) {
  const match = COORDINATE.exec(value ?? '');
  if (!match) return null;
  const [, ns, lat, latMin, latTenth, ew, lon, lonMin, lonTenth] = match;
  if (+lat > 90 || +lon > 180 || +latMin >= 60 || +lonMin >= 60) return null;
  if (
    (+lat === 90 && (+latMin || +latTenth)) ||
    (+lon === 180 && (+lonMin || +lonTenth))
  )
    return null;
  return `${+lat}°${latMin}.${latTenth}′ ${ns}, ${+lon}°${lonMin}.${lonTenth}′ ${ew}`;
}

export function bitReader(bytes: number[]) {
  const bits = bytes.map((byte) => byte.toString(2).padStart(8, '0')).join('');
  let offset = 0;
  return {
    read(width: number, signed = false) {
      if (offset + width > bits.length) return null;
      const value = Number.parseInt(bits.slice(offset, offset + width), 2);
      offset += width;
      return signed && value >= 2 ** (width - 1) ? value - 2 ** width : value;
    },
    paddingOnly() {
      return /^0{0,7}$/.test(bits.slice(offset));
    },
  };
}
