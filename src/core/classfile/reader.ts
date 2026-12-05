export class ClassFormatError extends Error {
  constructor(message: string, readonly offset?: number) {
    super(offset === undefined ? message : `${message} (at offset 0x${offset.toString(16)})`);
    this.name = "ClassFormatError";
  }
}

export class ByteReader {
  readonly view: DataView;
  offset = 0;

  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private need(count: number): void {
    if (this.offset + count > this.bytes.length) {
      throw new ClassFormatError(
        `Unexpected end of class file, needed ${count} byte(s)`,
        this.offset,
      );
    }
  }

  u1(): number {
    this.need(1);
    return this.bytes[this.offset++];
  }

  s1(): number {
    const value = this.u1();
    return value > 0x7f ? value - 0x100 : value;
  }

  u2(): number {
    this.need(2);
    const value = this.view.getUint16(this.offset);
    this.offset += 2;
    return value;
  }

  s2(): number {
    this.need(2);
    const value = this.view.getInt16(this.offset);
    this.offset += 2;
    return value;
  }

  u4(): number {
    this.need(4);
    const value = this.view.getUint32(this.offset);
    this.offset += 4;
    return value;
  }

  s4(): number {
    this.need(4);
    const value = this.view.getInt32(this.offset);
    this.offset += 4;
    return value;
  }

  u8(): bigint {
    this.need(8);
    const value = this.view.getBigUint64(this.offset);
    this.offset += 8;
    return value;
  }

  f4(): number {
    this.need(4);
    const value = this.view.getFloat32(this.offset);
    this.offset += 4;
    return value;
  }

  f8(): number {
    this.need(8);
    const value = this.view.getFloat64(this.offset);
    this.offset += 8;
    return value;
  }

  bytesN(count: number): Uint8Array {
    this.need(count);
    const slice = this.bytes.subarray(this.offset, this.offset + count);
    this.offset += count;
    return slice;
  }

  sub(count: number): ByteReader {
    return new ByteReader(this.bytesN(count));
  }

  skip(count: number): void {
    this.need(count);
    this.offset += count;
  }

  remaining(): number {
    return this.bytes.length - this.offset;
  }
}

/** Class files use modified UTF-8, which is not valid UTF-8 for NUL and supplementary chars. */
export function decodeModifiedUtf8(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const first = bytes[i++];
    if (first < 0x80) {
      out += String.fromCharCode(first);
    } else if ((first & 0xe0) === 0xc0 && i < bytes.length) {
      const second = bytes[i++];
      out += String.fromCharCode(((first & 0x1f) << 6) | (second & 0x3f));
    } else if ((first & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const second = bytes[i++];
      const third = bytes[i++];
      out += String.fromCharCode(((first & 0x0f) << 12) | ((second & 0x3f) << 6) | (third & 0x3f));
    } else {
      out += "\uFFFD";
    }
  }
  return out;
}
