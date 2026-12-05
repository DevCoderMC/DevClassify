export type OperandFormat =
  | "none"
  | "s1"
  | "s2"
  | "u1"
  | "u2"
  | "iinc"
  | "s4"
  | "tableswitch"
  | "lookupswitch"
  | "invokeinterface"
  | "invokedynamic"
  | "wide";

export interface OpcodeInfo {
  name: string;
  format: OperandFormat;
}

const op = (name: string, format: OperandFormat = "none"): OpcodeInfo => ({ name, format });

export const OPCODES: Array<OpcodeInfo | null> = (() => {
  const table: Array<OpcodeInfo | null> = new Array(256).fill(null);
  const add = (code: number, name: string, format: OperandFormat = "none") => {
    table[code] = op(name, format);
  };
  add(0x00, "nop");
  add(0x01, "aconst_null");
  add(0x02, "iconst_m1");
  add(0x03, "iconst_0");
  add(0x04, "iconst_1");
  add(0x05, "iconst_2");
  add(0x06, "iconst_3");
  add(0x07, "iconst_4");
  add(0x08, "iconst_5");
  add(0x09, "lconst_0");
  add(0x0a, "lconst_1");
  add(0x0b, "fconst_0");
  add(0x0c, "fconst_1");
  add(0x0d, "fconst_2");
  add(0x0e, "dconst_0");
  add(0x0f, "dconst_1");
  add(0x10, "bipush", "s1");
  add(0x11, "sipush", "s2");
  add(0x12, "ldc", "u1");
  add(0x13, "ldc_w", "u2");
  add(0x14, "ldc2_w", "u2");
  const loads = ["iload", "lload", "fload", "dload", "aload"];
  loads.forEach((name, i) => add(0x15 + i, name, "u1"));
  for (let i = 0; i < 4; i++) {
    add(0x1a + i, `iload_${i}`);
    add(0x1e + i, `lload_${i}`);
    add(0x22 + i, `fload_${i}`);
    add(0x26 + i, `dload_${i}`);
    add(0x2a + i, `aload_${i}`);
  }
  const arrayLoads = ["iaload", "laload", "faload", "daload", "aaload", "baload", "caload", "saload"];
  arrayLoads.forEach((name, i) => add(0x2e + i, name));
  const stores = ["istore", "lstore", "fstore", "dstore", "astore"];
  stores.forEach((name, i) => add(0x36 + i, name, "u1"));
  for (let i = 0; i < 4; i++) {
    add(0x3b + i, `istore_${i}`);
    add(0x3f + i, `lstore_${i}`);
    add(0x43 + i, `fstore_${i}`);
    add(0x47 + i, `dstore_${i}`);
    add(0x4b + i, `astore_${i}`);
  }
  const arrayStores = ["iastore", "lastore", "fastore", "dastore", "aastore", "bastore", "castore", "sastore"];
  arrayStores.forEach((name, i) => add(0x4f + i, name));
  add(0x57, "pop");
  add(0x58, "pop2");
  add(0x59, "dup");
  add(0x5a, "dup_x1");
  add(0x5b, "dup_x2");
  add(0x5c, "dup2");
  add(0x5d, "dup2_x1");
  add(0x5e, "dup2_x2");
  add(0x5f, "swap");
  const math = ["add", "sub", "mul", "div", "rem"];
  const mathCodes = [0x60, 0x64, 0x68, 0x6c, 0x70];
  mathCodes.forEach((code, i) => {
    add(code, `i${math[i]}`);
    add(code + 1, `l${math[i]}`);
    add(code + 2, `f${math[i]}`);
    add(code + 3, `d${math[i]}`);
  });
  ["ineg", "lneg", "fneg", "dneg"].forEach((name, i) => add(0x74 + i, name));
  ["ishl", "lshl", "ishr", "lshr", "iushr", "lushr", "iand", "land", "ior", "lor", "ixor", "lxor"].forEach(
    (name, i) => add(0x78 + i, name),
  );
  add(0x84, "iinc", "iinc");
  ["i2l", "i2f", "i2d", "l2i", "l2f", "l2d", "f2i", "f2l", "f2d", "d2i", "d2l", "d2f", "i2b", "i2c", "i2s"].forEach(
    (name, i) => add(0x85 + i, name),
  );
  ["lcmp", "fcmpl", "fcmpg", "dcmpl", "dcmpg"].forEach((name, i) => add(0x94 + i, name));
  ["ifeq", "ifne", "iflt", "ifge", "ifgt", "ifle"].forEach((name, i) => add(0x99 + i, name, "s2"));
  ["if_icmpeq", "if_icmpne", "if_icmplt", "if_icmpge", "if_icmpgt", "if_icmple"].forEach((name, i) =>
    add(0x9f + i, name, "s2"),
  );
  add(0xa5, "if_acmpeq", "s2");
  add(0xa6, "if_acmpne", "s2");
  add(0xa7, "goto", "s2");
  add(0xa8, "jsr", "s2");
  add(0xa9, "ret", "u1");
  add(0xaa, "tableswitch", "tableswitch");
  add(0xab, "lookupswitch", "lookupswitch");
  ["ireturn", "lreturn", "freturn", "dreturn", "areturn", "return"].forEach((name, i) => add(0xac + i, name));
  add(0xb2, "getstatic", "u2");
  add(0xb3, "putstatic", "u2");
  add(0xb4, "getfield", "u2");
  add(0xb5, "putfield", "u2");
  add(0xb6, "invokevirtual", "u2");
  add(0xb7, "invokespecial", "u2");
  add(0xb8, "invokestatic", "u2");
  add(0xb9, "invokeinterface", "invokeinterface");
  add(0xba, "invokedynamic", "invokedynamic");
  add(0xbb, "new", "u2");
  add(0xbc, "newarray", "u1");
  add(0xbd, "anewarray", "u2");
  add(0xbe, "arraylength");
  add(0xbf, "athrow");
  add(0xc0, "checkcast", "u2");
  add(0xc1, "instanceof", "u2");
  add(0xc2, "monitorenter");
  add(0xc3, "monitorexit");
  add(0xc4, "wide", "wide");
  add(0xc5, "multianewarray", "u2");
  add(0xc6, "ifnull", "s2");
  add(0xc7, "ifnonnull", "s2");
  add(0xc8, "goto_w", "s4");
  add(0xc9, "jsr_w", "s4");
  add(0xca, "breakpoint");
  add(0xfe, "impdep1");
  add(0xff, "impdep2");
  return table;
})();

export interface Instruction {
  pc: number;
  opcode: number;
  mnemonic: string;
  size: number;
  /** Immediate operand, branch offset, or constant-pool index. */
  operand?: number;
  localIndex?: number;
  increment?: number;
  target?: number;
  targets?: number[];
  defaultTarget?: number;
  low?: number;
  keys?: number[];
  dimensions?: number;
}

function checkBounds(bytes: Uint8Array, offset: number, count: number, pc: number): void {
  if (offset + count > bytes.length) {
    throw new Error(`Truncated bytecode at pc ${pc}: needed ${count} byte(s)`);
  }
}

export function decodeBytecode(bytes: Uint8Array): Instruction[] {
  const instructions: Instruction[] = [];
  let pc = 0;
  while (pc < bytes.length) {
    const opcode = bytes[pc];
    const info = OPCODES[opcode];
    if (!info) throw new Error(`Unknown opcode 0x${opcode.toString(16)} at pc ${pc}`);
    const instruction: Instruction = { pc, opcode, mnemonic: info.name, size: 1 };
    switch (info.format) {
      case "none":
        break;
      case "s1": {
        checkBounds(bytes, pc + 1, 1, pc);
        const raw = bytes[pc + 1];
        instruction.operand = raw > 0x7f ? raw - 0x100 : raw;
        instruction.size = 2;
        break;
      }
      case "u1": {
        checkBounds(bytes, pc + 1, 1, pc);
        instruction.operand = bytes[pc + 1];
        instruction.localIndex = bytes[pc + 1];
        instruction.size = 2;
        break;
      }
      case "s2": {
        checkBounds(bytes, pc + 1, 2, pc);
        const raw = (bytes[pc + 1] << 8) | bytes[pc + 2];
        instruction.operand = raw > 0x7fff ? raw - 0x10000 : raw;
        instruction.size = 3;
        if (
          info.name.startsWith("if") ||
          info.name === "goto" ||
          info.name === "jsr"
        ) {
          instruction.target = pc + (instruction.operand ?? 0);
        }
        break;
      }
      case "u2": {
        checkBounds(bytes, pc + 1, 2, pc);
        instruction.operand = (bytes[pc + 1] << 8) | bytes[pc + 2];
        instruction.size = 3;
        if (opcode === 0xc5) {
          checkBounds(bytes, pc + 3, 1, pc);
          instruction.dimensions = bytes[pc + 3];
          instruction.size = 4;
        }
        break;
      }
      case "iinc": {
        checkBounds(bytes, pc + 1, 3, pc);
        instruction.localIndex = bytes[pc + 1];
        const raw = bytes[pc + 2];
        instruction.increment = raw > 0x7f ? raw - 0x100 : raw;
        instruction.size = 3;
        break;
      }
      case "s4": {
        checkBounds(bytes, pc + 1, 4, pc);
        const raw =
          ((bytes[pc + 1] << 24) | (bytes[pc + 2] << 16) | (bytes[pc + 3] << 8) | bytes[pc + 4]) | 0;
        instruction.operand = raw;
        instruction.size = 5;
        if (info.name.startsWith("goto") || info.name.startsWith("jsr")) {
          instruction.target = pc + raw;
        }
        break;
      }
      case "invokeinterface": {
        checkBounds(bytes, pc + 1, 4, pc);
        instruction.operand = (bytes[pc + 1] << 8) | bytes[pc + 2];
        instruction.size = 5;
        break;
      }
      case "invokedynamic": {
        checkBounds(bytes, pc + 1, 4, pc);
        instruction.operand = (bytes[pc + 1] << 8) | bytes[pc + 2];
        instruction.size = 5;
        break;
      }
      case "tableswitch": {
        const base = pc + 1;
        const aligned = (base + 3) & ~3;
        checkBounds(bytes, aligned, 12, pc);
        const readS4 = (at: number) =>
          ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) | 0;
        const defaultOffset = readS4(aligned);
        const low = readS4(aligned + 4);
        const high = readS4(aligned + 8);
        const count = high - low + 1;
        if (count < 0 || count > 65536) throw new Error(`Invalid tableswitch at pc ${pc}`);
        checkBounds(bytes, aligned + 12, count * 4, pc);
        const targets: number[] = [];
        for (let i = 0; i < count; i++) targets.push(pc + readS4(aligned + 12 + i * 4));
        instruction.defaultTarget = pc + defaultOffset;
        instruction.targets = targets;
        instruction.low = low;
        instruction.size = aligned + 12 + count * 4 - pc;
        break;
      }
      case "lookupswitch": {
        const base = pc + 1;
        const aligned = (base + 3) & ~3;
        checkBounds(bytes, aligned, 8, pc);
        const readS4 = (at: number) =>
          ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) | 0;
        const defaultOffset = readS4(aligned);
        const count = readS4(aligned + 4);
        if (count < 0 || count > 65536) throw new Error(`Invalid lookupswitch at pc ${pc}`);
        checkBounds(bytes, aligned + 8, count * 8, pc);
        const targets: number[] = [];
        const keys: number[] = [];
        for (let i = 0; i < count; i++) {
          keys.push(readS4(aligned + 8 + i * 8));
          targets.push(pc + readS4(aligned + 8 + i * 8 + 4));
        }
        instruction.defaultTarget = pc + defaultOffset;
        instruction.targets = targets;
        instruction.keys = keys;
        instruction.size = aligned + 8 + count * 8 - pc;
        break;
      }
      case "wide": {
        checkBounds(bytes, pc + 1, 3, pc);
        const nested = bytes[pc + 1];
        const nestedInfo = OPCODES[nested];
        if (!nestedInfo) throw new Error(`Invalid wide opcode 0x${nested.toString(16)} at pc ${pc}`);
        instruction.opcode = nested;
        instruction.mnemonic = nestedInfo.name;
        instruction.localIndex = (bytes[pc + 2] << 8) | bytes[pc + 3];
        instruction.operand = instruction.localIndex;
        if (nested === 0x84) {
          checkBounds(bytes, pc + 4, 2, pc);
          const raw = (bytes[pc + 4] << 8) | bytes[pc + 5];
          instruction.increment = raw > 0x7fff ? raw - 0x10000 : raw;
          instruction.size = 6;
        } else {
          instruction.size = 4;
        }
        break;
      }
    }
    if (instruction.size <= 0) throw new Error(`Invalid instruction size at pc ${pc}`);
    instructions.push(instruction);
    pc += instruction.size;
  }
  return instructions;
}

export function instructionAt(instructions: Instruction[], pc: number): Instruction | undefined {
  let low = 0;
  let high = instructions.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const instr = instructions[mid];
    if (instr.pc === pc) return instr;
    if (instr.pc < pc) low = mid + 1;
    else high = mid - 1;
  }
  return undefined;
}

export function isConditionalBranch(opcode: number): boolean {
  return (opcode >= 0x99 && opcode <= 0xa6) || opcode === 0xc6 || opcode === 0xc7;
}

export function isGoto(opcode: number): boolean {
  return opcode === 0xa7 || opcode === 0xc8;
}

export function isReturn(opcode: number): boolean {
  return opcode >= 0xac && opcode <= 0xb1;
}

export function isInvoke(opcode: number): boolean {
  return opcode >= 0xb6 && opcode <= 0xba;
}

export function isLoad(opcode: number): boolean {
  return (opcode >= 0x15 && opcode <= 0x19) || (opcode >= 0x1a && opcode <= 0x2d);
}

export function isStore(opcode: number): boolean {
  return (opcode >= 0x36 && opcode <= 0x3a) || (opcode >= 0x3b && opcode <= 0x4e);
}
