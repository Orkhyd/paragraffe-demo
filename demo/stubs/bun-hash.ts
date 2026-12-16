const SECRET = [
  0xa0761d6478bd642fn,
  0xe7037ed1a0b428dbn,
  0x8ebc6af09c88c6e3n,
  0x589965cc75374cc3n,
] as const;
const MASK = 0xffff_ffff_ffff_ffffn;

function mix(left: bigint, right: bigint): bigint {
  const product = left * right;
  return (product & MASK) ^ (product >> 64n);
}

function finish(left: bigint, right: bigint, state: bigint, length: number): bigint {
  const product = (left ^ SECRET[1]) * (right ^ state);
  return mix((product & MASK) ^ SECRET[0] ^ BigInt(length), (product >> 64n) ^ SECRET[1]);
}

function readShort(bytes: Uint8Array, view: DataView): [bigint, bigint] {
  const { length } = bytes;
  if (length < 4) {
    const [first = 0] = bytes;
    const packed = (first << 16) | ((bytes[length >> 1] ?? 0) << 8) | (bytes[length - 1] ?? 0);
    return [BigInt(packed), 0n];
  }
  const read = (offset: number) => BigInt(view.getUint32(offset, true));
  const quarter = (length >> 3) << 2;
  const end = length - 4;
  return [(read(0) << 32n) | read(quarter), (read(end) << 32n) | read(end - quarter)];
}

export function hash(text: string): bigint {
  const bytes = new TextEncoder().encode(text);
  const { length } = bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, length);
  const seed = mix(SECRET[0], SECRET[1]);
  if (length <= 16) return finish(...readShort(bytes, view), seed, length);

  const read = (offset: number) => view.getBigUint64(offset, true);
  let offset = 0;
  let state = seed;
  if (length >= 48) {
    let second = seed;
    let third = seed;
    for (; offset + 48 < length; offset += 48) {
      state = mix(read(offset) ^ SECRET[1], read(offset + 8) ^ state);
      second = mix(read(offset + 16) ^ SECRET[2], read(offset + 24) ^ second);
      third = mix(read(offset + 32) ^ SECRET[3], read(offset + 40) ^ third);
    }
    state ^= second ^ third;
  }
  for (; offset + 16 < length; offset += 16) {
    state = mix(read(offset) ^ SECRET[1], read(offset + 8) ^ state);
  }
  return finish(read(length - 16), read(length - 8), state, length);
}
