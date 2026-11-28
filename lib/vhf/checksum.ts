const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

function crc16Ccitt(bytes: number[]) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc;
}

export function hexBytes(hex: string) {
  return Array.from(hex.matchAll(/../g), ([pair]) => Number.parseInt(pair, 16));
}

export function hasArinc622Checksum(text: string, bytes: number[]) {
  return crc16Ccitt([...ascii(text), ...bytes]) === 0x1d0f;
}
