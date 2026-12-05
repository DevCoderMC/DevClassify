import type { ClassFile, CodeAttribute, ExceptionTableEntry, MethodInfo } from "../classfile/classfile";
import { hasFlag, ACC_STATIC } from "../classfile/classfile";
import { parseFieldDescriptor, parseMethodDescriptor, type JavaType } from "../classfile/types";
import { decodeBytecode, isConditionalBranch, isGoto, isReturn, isStore, type Instruction } from "../bytecode/opcodes";
import type { Expr, Stmt, BinaryOp } from "./ast";
import { hasSideEffects, negateExpr } from "./ast";
import { VariableManager, type LocalVar } from "./variables";

export class FlowUnsupported extends Error {
  constructor(
    message: string,
    readonly pc?: number,
  ) {
    super(message);
    this.name = "FlowUnsupported";
  }
}

export type Terminal =
  | { kind: "goto"; target: number }
  | { kind: "branch"; cond: Expr; target: number; fallthrough: number | null }
  | {
      kind: "switch";
      selector: Expr;
      cases: Array<{ keys: number[]; target: number }>;
      defaultTarget: number;
    }
  | { kind: "return"; expr?: Expr }
  | { kind: "throw"; expr: Expr }
  | { kind: "fallthrough"; target: number | null }
  | { kind: "exit" };

export interface BasicBlock {
  startPc: number;
  endPc: number;
  instructions: Instruction[];
  successors: number[];
  predecessors: number[];
  entryStack: Expr[] | null;
  endStack?: Expr[];
  mergeVars: Array<LocalVar | null>;
  statements: Stmt[];
  terminal: Terminal | null;
  isHandler: boolean;
  handlerVar?: LocalVar;
  handlerStoresException: boolean;
  reachable: boolean;
}

export interface MethodFlow {
  blocks: BasicBlock[];
  byStart: Map<number, BasicBlock>;
  entry: BasicBlock;
  exceptionTable: ExceptionTableEntry[];
  handlerVars: Map<number, LocalVar>;
  warnings: string[];
  vars: VariableManager;
  code: CodeAttribute;
  file: ClassFile;
  method: MethodInfo;
}

interface BlockRun {
  endStack: Expr[];
  statements: Stmt[];
  terminal: Terminal;
}

function nameExpr(v: LocalVar): Expr {
  return { k: "name", name: v.name, type: v.type };
}

function sameExpr(a: Expr, b: Expr): boolean {
  if (a === b) return true;
  return exprKey(a) === exprKey(b);
}

function exprKey(expr: Expr, depth = 0): string {
  if (depth > 18) return "…";
  switch (expr.k) {
    case "literal":
      return `lit:${expr.text}`;
    case "name":
      return `name:${expr.name}`;
    case "field":
      return `field:${expr.static ? "s" : "i"}:${expr.owner}.${expr.name}:${expr.target ? exprKey(expr.target, depth + 1) : ""}`;
    case "array":
      return `arr:${exprKey(expr.array, depth + 1)}[${exprKey(expr.index, depth + 1)}]`;
    case "call":
      return `call:${expr.callKind}:${expr.owner}.${expr.name}:${expr.args.map((a) => exprKey(a, depth + 1)).join(",")}`;
    case "new":
      return `new:${expr.internalName}(${expr.args.map((a) => exprKey(a, depth + 1)).join(",")})`;
    case "unary":
      return `un:${expr.op}(${exprKey(expr.expr, depth + 1)})`;
    case "binary":
      return `bin:${expr.op}(${exprKey(expr.left, depth + 1)},${exprKey(expr.right, depth + 1)})`;
    case "cast":
      return `cast:${expr.type.sort}:${exprKey(expr.expr, depth + 1)}`;
    case "instanceof":
      return `inst:${exprKey(expr.expr, depth + 1)}`;
    case "arraylength":
      return `len:${exprKey(expr.expr, depth + 1)}`;
    case "newarray":
      return `newarr:${expr.dims.map((d) => exprKey(d, depth + 1)).join(",")}`;
    case "classliteral":
      return `class:${expr.internalName}`;
    case "lambda":
      return `lambda:${expr.params.length}`;
    case "cmp":
      return `cmp:${expr.mode}(${exprKey(expr.left, depth + 1)},${exprKey(expr.right, depth + 1)})`;
    case "methodref":
      return `mref:${expr.owner}.${expr.name}`;
    case "unknown":
      return `unknown:${expr.note}`;
  }
}

export function escapeJavaString(value: string): string {
  let out = '"';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    switch (ch) {
      case "\\":
        out += "\\\\";
        break;
      case '"':
        out += '\\"';
        break;
      case "\n":
        out += "\\n";
        break;
      case "\r":
        out += "\\r";
        break;
      case "\t":
        out += "\\t";
        break;
      case "\b":
        out += "\\b";
        break;
      case "\f":
        out += "\\f";
        break;
      default:
        out += code < 0x20 || code === 0x7f ? `\\u${code.toString(16).padStart(4, "0")}` : ch;
    }
  }
  return out + '"';
}

export function floatLiteral(value: number, single: boolean): string {
  if (Number.isNaN(value)) return single ? "Float.NaN" : "Double.NaN";
  if (value === Infinity) return single ? "Float.POSITIVE_INFINITY" : "Double.POSITIVE_INFINITY";
  if (value === -Infinity) return single ? "Float.NEGATIVE_INFINITY" : "Double.NEGATIVE_INFINITY";
  let text = Object.is(value, -0) ? "-0.0" : String(value);
  if (!text.includes(".") && !text.includes("e") && !text.includes("E")) text += ".0";
  return single ? `${text}f` : text;
}

export function classRefToType(name: string): JavaType {
  if (name.startsWith("[")) return parseFieldDescriptor(name);
  return { sort: "object", internalName: name };
}

function mergeTypes(a: JavaType, b: JavaType): JavaType {
  if (a.sort === b.sort) {
    if (a.sort === "object" && a.internalName === b.internalName) return a;
    if (a.sort !== "object" && a.sort !== "array") return a;
    if (a.sort === "array" && a.component && b.component) {
      const merged = mergeTypes(a.component, b.component);
      return { sort: "array", component: merged };
    }
  }
  if (
    ["int", "boolean", "byte", "char", "short"].includes(a.sort) &&
    ["int", "boolean", "byte", "char", "short"].includes(b.sort)
  ) {
    return { sort: "int" };
  }
  if ((a.sort === "object" || a.sort === "array") && (b.sort === "object" || b.sort === "array")) {
    return { sort: "object", internalName: "java/lang/Object" };
  }
  throw new FlowUnsupported(`Incompatible stack merge between ${a.sort} and ${b.sort}`);
}

function sizeOf(expr: Expr): number {
  return expr.type.sort === "long" || expr.type.sort === "double" ? 2 : 1;
}

export class MethodSimulator {
  private readonly instructions: Instruction[];
  private readonly byPc = new Map<number, Instruction>();
  private blocks: BasicBlock[] = [];
  private byStart = new Map<number, BasicBlock>();
  private warnings: string[] = [];
  private vars: VariableManager;
  private handlerVars = new Map<number, LocalVar>();
  private handlerVarsCreated = 0;

  constructor(
    private readonly file: ClassFile,
    private readonly method: MethodInfo,
  ) {
    if (!method.code) throw new FlowUnsupported("Method has no bytecode");
    this.instructions = decodeBytecode(method.code.code);
    this.vars = new VariableManager(file, method);
    for (const instr of this.instructions) this.byPc.set(instr.pc, instr);
    this.buildBlocks();
  }

  private buildBlocks(): void {
    const code = this.method.code!;
    const leaders = new Set<number>([0]);
    for (const instr of this.instructions) {
      if (instr.target !== undefined) leaders.add(instr.target);
      if (instr.targets) for (const target of instr.targets) leaders.add(target);
      if (instr.defaultTarget !== undefined) leaders.add(instr.defaultTarget);
      if (isConditionalBranch(instr.opcode) || isGoto(instr.opcode) || isReturn(instr.opcode) || instr.opcode === 0xbf) {
        leaders.add(instr.pc + instr.size);
      }
      if (instr.opcode === 0xaa || instr.opcode === 0xab) leaders.add(instr.pc + instr.size);
    }
    for (const entry of code.exceptionTable) {
      leaders.add(entry.startPc);
      leaders.add(entry.endPc);
      leaders.add(entry.handlerPc);
    }
    const sorted = [...leaders].filter((pc) => pc >= 0 && pc < code.code.length).sort((a, b) => a - b);
    if (sorted.length === 0 || sorted[0] !== 0) throw new FlowUnsupported("Method has no entry block");

    for (let i = 0; i < sorted.length; i++) {
      const startPc = sorted[i];
      const endPc = i + 1 < sorted.length ? sorted[i + 1] : code.code.length;
      if (endPc <= startPc) continue;
      const blockInstructions: Instruction[] = [];
      let pc = startPc;
      while (pc < endPc) {
        const instr = this.byPc.get(pc);
        if (!instr) throw new FlowUnsupported(`No instruction at pc ${pc}`);
        blockInstructions.push(instr);
        pc += instr.size;
      }
      if (pc !== endPc) throw new FlowUnsupported(`Instruction crosses block boundary at pc ${startPc}`);
      const block: BasicBlock = {
        startPc,
        endPc,
        instructions: blockInstructions,
        successors: [],
        predecessors: [],
        entryStack: null,
        mergeVars: [],
        statements: [],
        terminal: null,
        isHandler: false,
        handlerStoresException: false,
        reachable: false,
      };
      this.blocks.push(block);
      this.byStart.set(startPc, block);
    }

    for (const block of this.blocks) {
      const last = block.instructions[block.instructions.length - 1];
      const successors: number[] = [];
      if (isConditionalBranch(last.opcode)) {
        if (last.target !== undefined) successors.push(last.target);
        const next = block.endPc;
        if (next < code.code.length) successors.push(next);
      } else if (isGoto(last.opcode)) {
        if (last.target !== undefined) successors.push(last.target);
      } else if (last.opcode === 0xaa || last.opcode === 0xab) {
        if (last.targets) successors.push(...last.targets);
        if (last.defaultTarget !== undefined) successors.push(last.defaultTarget);
      } else if (!isReturn(last.opcode) && last.opcode !== 0xbf) {
        if (block.endPc < code.code.length) successors.push(block.endPc);
      }
      if (last.opcode === 0xa8 || last.opcode === 0xa9 || last.opcode === 0xc9) {
        throw new FlowUnsupported("Legacy subroutine bytecode (jsr/ret) is not supported");
      }
      if (last.opcode === 0xc2 || last.opcode === 0xc3) {
        throw new FlowUnsupported("Synchronized block bytecode could not be structured");
      }
      const unique = [...new Set(successors)];
      for (const target of unique) {
        if (!this.byStart.has(target)) throw new FlowUnsupported(`Branch to invalid pc ${target}`, last.pc);
        block.successors.push(target);
      }
    }
    for (const block of this.blocks) {
      for (const target of block.successors) {
        const targetBlock = this.byStart.get(target);
        if (targetBlock) targetBlock.predecessors.push(block.startPc);
      }
    }
    for (const entry of code.exceptionTable) {
      const handler = this.byStart.get(entry.handlerPc);
      if (!handler) throw new FlowUnsupported(`Exception handler at invalid pc ${entry.handlerPc}`);
      handler.isHandler = true;
    }
    this.blocks.sort((a, b) => a.startPc - b.startPc);
  }

  private prepareHandlers(): void {
    const table = this.method.code!.exceptionTable;
    for (const entry of table) {
      let variable = this.handlerVars.get(entry.handlerPc);
      if (!variable) {
        const type: JavaType = entry.catchType
          ? { sort: "object", internalName: entry.catchType }
          : { sort: "object", internalName: "java/lang/Throwable" };
        variable = this.vars.createCatchVar(type, this.handlerVarsCreated++);
        this.handlerVars.set(entry.handlerPc, variable);
      }
      const handlerBlock = this.byStart.get(entry.handlerPc);
      if (!handlerBlock) continue;
      handlerBlock.handlerVar = variable;
      const first = handlerBlock.instructions[0];
      if (first && isStore(first.opcode)) {
        handlerBlock.handlerStoresException = true;
        const slot = this.slotOfStore(first);
        this.vars.bindCatchVariable(variable, slot, first.pc + first.size);
        this.vars.bindSlot(slot, variable.type, variable);
      }
    }
  }

  private slotOfLoad(instr: Instruction): number {
    if (instr.localIndex !== undefined) return instr.localIndex;
    if (instr.opcode >= 0x1a && instr.opcode <= 0x2d) return (instr.opcode - 0x1a) % 4;
    throw new FlowUnsupported(`Cannot read local slot from ${instr.mnemonic}`, instr.pc);
  }

  private slotOfStore(instr: Instruction): number {
    if (instr.localIndex !== undefined) return instr.localIndex;
    if (instr.opcode >= 0x3b && instr.opcode <= 0x4e) return (instr.opcode - 0x3b) % 4;
    throw new FlowUnsupported(`Cannot read local slot from ${instr.mnemonic}`, instr.pc);
  }

  private loadTypeForOpcode(instr: Instruction): JavaType {
    const op = instr.opcode;
    if (op >= 0x1a && op <= 0x1d) return { sort: "int" };
    if (op >= 0x1e && op <= 0x21) return { sort: "long" };
    if (op >= 0x22 && op <= 0x25) return { sort: "float" };
    if (op >= 0x26 && op <= 0x29) return { sort: "double" };
    if (op >= 0x2a && op <= 0x2d) return { sort: "object", internalName: "java/lang/Object" };
    switch (op) {
      case 0x15:
      case 0x36:
        return { sort: "int" };
      case 0x16:
      case 0x37:
        return { sort: "long" };
      case 0x17:
      case 0x38:
        return { sort: "float" };
      case 0x18:
      case 0x39:
        return { sort: "double" };
      default:
        return { sort: "object", internalName: "java/lang/Object" };
    }
  }

  private propagate(targetStart: number, endStack: Expr[]): boolean {
    const target = this.byStart.get(targetStart);
    if (!target) throw new FlowUnsupported(`Missing block at pc ${targetStart}`);
    if (target.isHandler) {
      throw new FlowUnsupported("Exception handler block has an unexpected normal control-flow edge", targetStart);
    }
    if (!target.entryStack) {
      target.entryStack = endStack.slice();
      target.mergeVars = new Array(endStack.length).fill(null);
      return true;
    }
    if (target.entryStack.length !== endStack.length) {
      throw new FlowUnsupported(
        `Inconsistent stack depth at pc ${targetStart} (${target.entryStack.length} vs ${endStack.length})`,
        targetStart,
      );
    }
    let changed = false;
    for (let i = 0; i < endStack.length; i++) {
      const existing = target.entryStack[i];
      const value = endStack[i];
      if (sameExpr(existing, value)) continue;
      const mergeVar = target.mergeVars[i];
      if (mergeVar) {
        const expected = nameExpr(mergeVar);
        if (!(existing.k === "name" && existing.name === mergeVar.name)) {
          target.entryStack[i] = expected;
          changed = true;
        }
        continue;
      }
      let mergedType: JavaType;
      try {
        mergedType = mergeTypes(existing.type, value.type);
      } catch (error) {
        throw new FlowUnsupported(
          `Stack merge conflict at pc ${targetStart}: ${(error as Error).message}`,
          targetStart,
        );
      }
      const temp = this.vars.createTemp(mergedType);
      target.mergeVars[i] = temp;
      target.entryStack[i] = nameExpr(temp);
      changed = true;
    }
    if (changed) return true;
    return false;
  }

  run(): MethodFlow {
    if (!this.method.code) throw new FlowUnsupported("Method has no bytecode");
    this.prepareHandlers();
    const entry = this.byStart.get(0);
    if (!entry) throw new FlowUnsupported("Method has no entry block");
    entry.entryStack = [];
    entry.mergeVars = [];
    entry.reachable = true;

    const queue: BasicBlock[] = [entry];
    for (const [pc, variable] of this.handlerVars) {
      const block = this.byStart.get(pc);
      if (!block) continue;
      if (!block.entryStack) {
        block.entryStack = block.handlerStoresException ? [] : [nameExpr(variable)];
        block.mergeVars = new Array(block.entryStack.length).fill(null);
      }
      block.reachable = true;
      queue.push(block);
    }

    let iterations = 0;
    while (queue.length > 0) {
      if (++iterations > 200000) throw new FlowUnsupported("Control-flow dataflow did not converge");
      const block = queue.shift()!;
      if (!block.entryStack) continue;
      const result = this.runBlock(block, block.entryStack, 1);
      block.endStack = result.endStack;
      for (const successor of block.successors) {
        const target = this.byStart.get(successor);
        if (!target) continue;
        target.reachable = true;
        if (this.propagate(successor, result.endStack)) queue.push(target);
      }
    }

    for (const block of this.blocks) {
      if (!block.reachable) continue;
      if (!block.entryStack) throw new FlowUnsupported(`No stack state for reachable block ${block.startPc}`);
      const result = this.runBlock(block, block.entryStack, 2);
      block.statements = result.statements;
      block.terminal = result.terminal;
    }

    return {
      blocks: this.blocks,
      byStart: this.byStart,
      entry,
      exceptionTable: this.method.code.exceptionTable,
      handlerVars: this.handlerVars,
      warnings: this.warnings,
      vars: this.vars,
      code: this.method.code,
      file: this.file,
      method: this.method,
    };
  }

  private warn(message: string): void {
    if (!this.warnings.includes(message)) this.warnings.push(message);
  }

  private runBlock(block: BasicBlock, entryStack: Expr[], pass: 1 | 2): BlockRun {
    const stack = entryStack.slice();
    const statements: Stmt[] = [];
    const emit = (stmt: Stmt): void => {
      if (pass === 2) statements.push(stmt);
    };

    const push = (expr: Expr): void => {
      stack.push(expr);
    };
    const pop = (): Expr => {
      const value = stack.pop();
      if (!value) throw new FlowUnsupported(`Stack underflow in block ${block.startPc}`);
      return value;
    };
    const popN = (count: number): Expr[] => {
      const values: Expr[] = [];
      for (let i = 0; i < count; i++) values.unshift(pop());
      return values;
    };
    const stabilize = (expr: Expr): Expr => {
      // A duplicated `new` is still uninitialized: the constructor runs on one
      // copy only. Materializing it in a temp would turn the invocation into a
      // method call on a plain variable and lose the actual constructor.
      if (expr.k === "new") return expr;
      if (pass === 2 && hasSideEffects(expr)) {
        const temp = this.vars.createTemp(expr.type, "stack");
        emit({ k: "assign", target: nameExpr(temp), value: expr });
        return nameExpr(temp);
      }
      return expr;
    };
    const coerce = (value: Expr, target: JavaType): Expr => {
      if (target.sort === "boolean" && value.type.sort === "int") {
        return { k: "binary", op: "!=", left: value, right: { k: "literal", text: "0", type: { sort: "int" } }, type: target };
      }
      if (
        (target.sort === "byte" || target.sort === "short" || target.sort === "char") &&
        value.type.sort === "int"
      ) {
        return { k: "cast", expr: value, type: target };
      }
      return value;
    };
    const loadLocal = (slot: number, type: JavaType, pc: number): void => {
      const variable = this.vars.forSlot(slot, type, pc);
      this.vars.noteLoad(variable, block.startPc);
      push(nameExpr(variable));
    };
    const storeLocal = (slot: number, value: Expr, nextPc: number): void => {
      const variable = this.vars.forSlot(slot, value.type, nextPc);
      this.vars.noteStore(variable, block.startPc);
      emit({ k: "assign", target: nameExpr(variable), value: coerce(value, variable.type) });
    };

    let terminal: Terminal = { kind: "exit" };
    let explicitTerminal = false;
    const startIndex = block.isHandler && block.handlerStoresException ? 1 : 0;

    for (let index = startIndex; index < block.instructions.length; index++) {
      const instr = block.instructions[index];
      const op = instr.opcode;
      const mnemonic = instr.mnemonic;

      if (op >= 0x02 && op <= 0x08) {
        push({ k: "literal", text: String(op - 3), type: { sort: "int" } });
      } else if (op === 0x09 || op === 0x0a) {
        push({ k: "literal", text: `${op - 0x09}L`, type: { sort: "long" } });
      } else if (op >= 0x0b && op <= 0x0d) {
        push({ k: "literal", text: floatLiteral(op - 0x0b, true), type: { sort: "float" } });
      } else if (op === 0x0e || op === 0x0f) {
        push({ k: "literal", text: floatLiteral(op - 0x0e, false), type: { sort: "double" } });
      } else if (op === 0x10 || op === 0x11) {
        push({ k: "literal", text: String(instr.operand ?? 0), type: { sort: "int" } });
      } else if (op === 0x01) {
        push({ k: "literal", text: "null", type: { sort: "object", internalName: "java/lang/Object" } });
      } else if (op === 0x12 || op === 0x13 || op === 0x14) {
        push(this.readConstant(instr.operand ?? 0));
      } else if (op === 0x15 || op === 0x16 || op === 0x17 || op === 0x18 || op === 0x19) {
        loadLocal(instr.localIndex ?? 0, this.loadTypeForOpcode(instr), instr.pc);
      } else if (op >= 0x1a && op <= 0x2d) {
        loadLocal(this.slotOfLoad(instr), this.loadTypeForOpcode(instr), instr.pc);
      } else if (op >= 0x2e && op <= 0x35) {
        const indexExpr = pop();
        const arrayExpr = pop();
        const type = this.arrayLoadType(op, arrayExpr.type);
        push({ k: "array", array: arrayExpr, index: indexExpr, type });
      } else if (op === 0x36 || op === 0x37 || op === 0x38 || op === 0x39 || op === 0x3a) {
        storeLocal(instr.localIndex ?? 0, pop(), instr.pc + instr.size);
      } else if (op >= 0x3b && op <= 0x4e) {
        storeLocal(this.slotOfStore(instr), pop(), instr.pc + instr.size);
      } else if (op >= 0x4f && op <= 0x56) {
        const value = pop();
        const indexExpr = pop();
        const arrayExpr = pop();
        const component = this.arrayStoreComponent(op, arrayExpr.type);
        emit({ k: "assign", target: { k: "array", array: arrayExpr, index: indexExpr, type: component }, value: coerce(value, component) });
      } else if (op === 0x57) {
        const value = pop();
        if (hasSideEffects(value)) emit({ k: "expr", expr: value });
      } else if (op === 0x58) {
        const first = pop();
        if (sizeOf(first) === 1) {
          const second = pop();
          if (hasSideEffects(second)) emit({ k: "expr", expr: second });
        }
        if (hasSideEffects(first)) emit({ k: "expr", expr: first });
      } else if (op >= 0x59 && op <= 0x5f) {
        this.applyStackOp(op, stack, stabilize);
      } else if (op >= 0x60 && op <= 0x83) {
        this.applyArithmetic(instr, stack, pop);
      } else if (op === 0x84) {
        const slot = instr.localIndex ?? 0;
        const variable = this.vars.forSlot(slot, { sort: "int" }, instr.pc);
        this.vars.noteStore(variable, block.startPc);
        this.vars.noteLoad(variable, block.startPc);
        emit({ k: "increment", target: nameExpr(variable), amount: instr.increment ?? 0 });
      } else if (op >= 0x85 && op <= 0x93) {
        const castType = this.castType(op);
        push({ k: "cast", expr: pop(), type: castType });
      } else if (op >= 0x94 && op <= 0x98) {
        const right = pop();
        const left = pop();
        const mode = op === 0x94 ? "l" : op <= 0x96 ? "f" : "d";
        push({ k: "cmp", left, right, type: { sort: "int" }, mode, nanResult: op === 0x96 || op === 0x98 });
      } else if (isConditionalBranch(op)) {
        const cond = this.branchCondition(instr, pop);
        const fallthrough = block.endPc < (this.method.code?.code.length ?? 0) ? block.endPc : null;
        terminal = { kind: "branch", cond, target: instr.target!, fallthrough };
        explicitTerminal = true;
      } else if (isGoto(op)) {
        terminal = { kind: "goto", target: instr.target! };
        explicitTerminal = true;
      } else if (op === 0xaa || op === 0xab) {
        const selector = pop();
        const targets = instr.targets ?? [];
        const keys = op === 0xaa ? targets.map((_, i) => (instr.low ?? 0) + i) : instr.keys ?? [];
        terminal = {
          kind: "switch",
          selector,
          cases: targets.map((target, i) => ({ keys: [keys[i] ?? i], target })),
          defaultTarget: instr.defaultTarget ?? block.endPc,
        };
        explicitTerminal = true;
      } else if (isReturn(op)) {
        const returnType = this.method.parsedDescriptor.returns;
        if (op === 0xb1) {
          terminal = { kind: "return" };
        } else {
          terminal = { kind: "return", expr: coerce(pop(), returnType) };
        }
        explicitTerminal = true;
      } else if (op === 0xbf) {
        terminal = { kind: "throw", expr: pop() };
        explicitTerminal = true;
      } else if (op >= 0xb2 && op <= 0xb5) {
        const ref = this.file.constantPool.member(instr.operand ?? 0);
        const fieldType = parseFieldDescriptor(ref.descriptor);
        if (op === 0xb2) {
          push({ k: "field", target: null, owner: ref.className, name: ref.name, type: fieldType, static: true });
        } else if (op === 0xb4) {
          const target = pop();
          push({ k: "field", target, owner: ref.className, name: ref.name, type: fieldType, static: false });
        } else if (op === 0xb3) {
          const value = pop();
          emit({
            k: "assign",
            target: { k: "field", target: null, owner: ref.className, name: ref.name, type: fieldType, static: true },
            value: coerce(value, fieldType),
          });
        } else {
          const value = pop();
          const target = pop();
          emit({
            k: "assign",
            target: { k: "field", target, owner: ref.className, name: ref.name, type: fieldType, static: false },
            value: coerce(value, fieldType),
          });
        }
      } else if (op >= 0xb6 && op <= 0xb9) {
        this.applyInvoke(instr, stack, pop, popN, emit, coerce);
      } else if (op === 0xba) {
        this.applyInvokedynamic(instr, stack, popN, coerce);
      } else if (op === 0xbb) {
        const internalName = this.file.constantPool.className(instr.operand ?? 0);
        push({ k: "new", internalName, args: [], type: { sort: "object", internalName }, outer: null });
      } else if (op === 0xbc) {
        const count = pop();
        const arrayType = this.primitiveArrayType(instr.operand ?? 0);
        push({ k: "newarray", type: arrayType, dims: [count] });
      } else if (op === 0xbd) {
        const count = pop();
        const component = classRefToType(this.file.constantPool.className(instr.operand ?? 0));
        push({ k: "newarray", type: { sort: "array", component }, dims: [count] });
      } else if (op === 0xbe) {
        push({ k: "arraylength", expr: pop(), type: { sort: "int" } });
      } else if (op === 0xc0) {
        const type = classRefToType(this.file.constantPool.className(instr.operand ?? 0));
        push({ k: "cast", expr: pop(), type });
      } else if (op === 0xc1) {
        const type = classRefToType(this.file.constantPool.className(instr.operand ?? 0));
        push({ k: "instanceof", expr: pop(), type });
      } else if (op === 0xc5) {
        const type = classRefToType(this.file.constantPool.className(instr.operand ?? 0));
        const dims = popN(instr.dimensions ?? 1);
        push({ k: "newarray", type, dims });
      } else if (op === 0x00) {
        // nop
      } else {
        throw new FlowUnsupported(`Unsupported bytecode instruction ${mnemonic}`, instr.pc);
      }
    }

    if (!explicitTerminal) {
      terminal = {
        kind: "fallthrough",
        target: block.endPc < (this.method.code?.code.length ?? 0) ? block.endPc : null,
      };
    }

    if (pass === 2) {
      this.appendMergeAssignments(block, stack, statements, terminal);
    }

    return { endStack: stack, statements, terminal };
  }

  private appendMergeAssignments(block: BasicBlock, endStack: Expr[], statements: Stmt[], terminal: Terminal): void {
    const successors =
      terminal.kind === "goto"
        ? [terminal.target]
        : terminal.kind === "fallthrough" && terminal.target !== null
          ? [terminal.target]
          : terminal.kind === "branch"
            ? [terminal.target, terminal.fallthrough].filter((t): t is number => t !== null)
            : terminal.kind === "switch"
              ? [...terminal.cases.map((c) => c.target), terminal.defaultTarget]
              : [];
    if (successors.length === 0) return;
    let needsAssignment = false;
    for (const targetStart of successors) {
      const target = this.byStart.get(targetStart);
      if (!target?.entryStack || target.isHandler) continue;
      if (target.entryStack.length !== endStack.length) {
        throw new FlowUnsupported(`Stack depth mismatch leaving block ${block.startPc}`, block.startPc);
      }
      for (let i = 0; i < endStack.length; i++) {
        if (target.mergeVars[i] && !sameExpr(target.entryStack[i], endStack[i])) {
          needsAssignment = true;
        }
      }
    }
    if (!needsAssignment) return;
    if (terminal.kind === "branch" || terminal.kind === "switch") {
      throw new FlowUnsupported("Value on stack across a conditional branch could not be reconstructed", block.startPc);
    }
    for (const targetStart of successors) {
      const target = this.byStart.get(targetStart);
      if (!target?.entryStack || target.isHandler) continue;
      for (let i = 0; i < endStack.length; i++) {
        if (!target.mergeVars[i]) continue;
        if (sameExpr(target.entryStack[i], endStack[i])) continue;
        if (target.entryStack[i].k !== "name") continue;
        statements.push({ k: "assign", target: target.entryStack[i], value: endStack[i] });
      }
    }
  }

  private readConstant(index: number): Expr {
    const entry = this.file.constantPool.get(index);
    switch (entry.tag) {
      case 3:
        return { k: "literal", text: String(entry.value), type: { sort: "int" } };
      case 4:
        return { k: "literal", text: floatLiteral(entry.value, true), type: { sort: "float" } };
      case 5:
        return { k: "literal", text: `${entry.value.toString()}L`, type: { sort: "long" } };
      case 6:
        return { k: "literal", text: floatLiteral(entry.value, false), type: { sort: "double" } };
      case 8:
        return {
          k: "literal",
          text: escapeJavaString(this.file.constantPool.stringValue(index)),
          type: { sort: "object", internalName: "java/lang/String" },
        };
      case 7:
        return {
          k: "classliteral",
          internalName: this.file.constantPool.className(index),
          type: { sort: "object", internalName: "java/lang/Class" },
        };
      default:
        this.warn(`Constant pool entry ${index} (tag ${entry.tag}) is not supported and was replaced with an opaque value`);
        return { k: "unknown", note: `constant-${entry.tag}`, type: { sort: "object", internalName: "java/lang/Object" } };
    }
  }

  private arrayLoadType(op: number, arrayType: JavaType): JavaType {
    switch (op) {
      case 0x2e:
        return { sort: "int" };
      case 0x2f:
        return { sort: "long" };
      case 0x30:
        return { sort: "float" };
      case 0x31:
        return { sort: "double" };
      case 0x32:
        return arrayType.component ?? { sort: "object", internalName: "java/lang/Object" };
      case 0x33:
        return { sort: "byte" };
      case 0x34:
        return { sort: "char" };
      case 0x35:
        return { sort: "short" };
      default:
        return { sort: "int" };
    }
  }

  private arrayStoreComponent(op: number, arrayType: JavaType): JavaType {
    const fromArray = arrayType.component;
    switch (op) {
      case 0x4f:
        return { sort: "int" };
      case 0x50:
        return { sort: "long" };
      case 0x51:
        return { sort: "float" };
      case 0x52:
        return { sort: "double" };
      case 0x53:
        return fromArray ?? { sort: "object", internalName: "java/lang/Object" };
      case 0x54:
        return { sort: "byte" };
      case 0x55:
        return { sort: "char" };
      case 0x56:
        return { sort: "short" };
      default:
        return fromArray ?? { sort: "int" };
    }
  }

  private primitiveArrayType(atype: number): JavaType {
    const component: JavaType = (() => {
      switch (atype) {
        case 4:
          return { sort: "boolean" };
        case 5:
          return { sort: "char" };
        case 6:
          return { sort: "float" };
        case 7:
          return { sort: "double" };
        case 8:
          return { sort: "byte" };
        case 9:
          return { sort: "short" };
        case 10:
          return { sort: "int" };
        case 11:
          return { sort: "long" };
        default:
          return { sort: "int" };
      }
    })();
    return { sort: "array", component };
  }

  private castType(op: number): JavaType {
    switch (op) {
      case 0x85:
        return { sort: "long" };
      case 0x86:
        return { sort: "float" };
      case 0x87:
        return { sort: "double" };
      case 0x88:
        return { sort: "int" };
      case 0x89:
        return { sort: "float" };
      case 0x8a:
        return { sort: "double" };
      case 0x8b:
        return { sort: "int" };
      case 0x8c:
        return { sort: "long" };
      case 0x8d:
        return { sort: "double" };
      case 0x8e:
        return { sort: "int" };
      case 0x8f:
        return { sort: "long" };
      case 0x90:
        return { sort: "float" };
      case 0x91:
        return { sort: "byte" };
      case 0x92:
        return { sort: "char" };
      case 0x93:
        return { sort: "short" };
      default:
        return { sort: "int" };
    }
  }

  private applyStackOp(op: number, stack: Expr[], stabilize: (e: Expr) => Expr): void {
    const top = (): Expr => {
      const v = stack[stack.length - 1];
      if (!v) throw new FlowUnsupported("Stack underflow in dup operation");
      return v;
    };
    switch (op) {
      case 0x59:
        stack.push(stabilize(top()));
        break;
      case 0x5a: {
        const v1 = stack.pop();
        const v2 = stack.pop();
        if (!v1 || !v2) throw new FlowUnsupported("Stack underflow in dup_x1");
        const copy = stabilize(v1);
        stack.push(copy, v2, copy);
        break;
      }
      case 0x5b: {
        const v1 = stack.pop();
        if (!v1) throw new FlowUnsupported("Stack underflow in dup_x2");
        if (sizeOf(v1) === 1) {
          const v2 = stack.pop();
          const v3 = stack.pop();
          if (!v2 || !v3) throw new FlowUnsupported("Stack underflow in dup_x2");
          const copy = stabilize(v1);
          stack.push(copy, v3, v2, copy);
        } else {
          const v2 = stack.pop();
          if (!v2) throw new FlowUnsupported("Stack underflow in dup_x2");
          const copy = stabilize(v1);
          stack.push(copy, v2, copy);
        }
        break;
      }
      case 0x5c: {
        const v1 = stack.pop();
        if (!v1) throw new FlowUnsupported("Stack underflow in dup2");
        if (sizeOf(v1) === 2) {
          const copy = stabilize(v1);
          stack.push(copy, copy);
        } else {
          const v2 = stack.pop();
          if (!v2) throw new FlowUnsupported("Stack underflow in dup2");
          const c1 = stabilize(v1);
          const c2 = stabilize(v2);
          stack.push(c2, c1, c2, c1);
        }
        break;
      }
      case 0x5d: {
        const v1 = stack.pop();
        if (!v1) throw new FlowUnsupported("Stack underflow in dup2_x1");
        if (sizeOf(v1) === 2) {
          const v2 = stack.pop();
          if (!v2) throw new FlowUnsupported("Stack underflow in dup2_x1");
          const c1 = stabilize(v1);
          stack.push(c1, v2, c1);
        } else {
          const v2 = stack.pop();
          const v3 = stack.pop();
          if (!v2 || !v3) throw new FlowUnsupported("Stack underflow in dup2_x1");
          const c1 = stabilize(v1);
          const c2 = stabilize(v2);
          stack.push(c2, c1, v3, c2, c1);
        }
        break;
      }
      case 0x5e: {
        const v1 = stack.pop();
        if (!v1) throw new FlowUnsupported("Stack underflow in dup2_x2");
        if (sizeOf(v1) === 2) {
          const v2 = stack.pop();
          if (!v2) throw new FlowUnsupported("Stack underflow in dup2_x2");
          if (sizeOf(v2) === 2) {
            const c1 = stabilize(v1);
            stack.push(c1, v2, c1);
          } else {
            const v3 = stack.pop();
            if (!v3) throw new FlowUnsupported("Stack underflow in dup2_x2");
            const c1 = stabilize(v1);
            stack.push(c1, v3, v2, c1);
          }
        } else {
          const v2 = stack.pop();
          if (!v2) throw new FlowUnsupported("Stack underflow in dup2_x2");
          if (sizeOf(v2) === 1) {
            const v3 = stack.pop();
            const v4 = stack.pop();
            if (!v3 || !v4) throw new FlowUnsupported("Stack underflow in dup2_x2");
            const c1 = stabilize(v1);
            const c2 = stabilize(v2);
            stack.push(c2, c1, v4, v3, c2, c1);
          } else {
            const v3 = stack.pop();
            if (!v3) throw new FlowUnsupported("Stack underflow in dup2_x2");
            const c1 = stabilize(v1);
            const c2 = stabilize(v2);
            stack.push(c2, c1, v3, c2, c1);
          }
        }
        break;
      }
      case 0x5f: {
        const v1 = stack.pop();
        const v2 = stack.pop();
        if (!v1 || !v2) throw new FlowUnsupported("Stack underflow in swap");
        stack.push(v1, v2);
        break;
      }
    }
  }

  private applyArithmetic(instr: Instruction, stack: Expr[], pop: () => Expr): void {
    const mnemonic = instr.mnemonic;
    const suffix = mnemonic.slice(1);
    const type = mnemonic[0] === "l" ? "long" : mnemonic[0] === "f" ? "float" : mnemonic[0] === "d" ? "double" : "int";
    const opMap: Record<string, string> = {
      add: "+",
      sub: "-",
      mul: "*",
      div: "/",
      rem: "%",
      shl: "<<",
      shr: ">>",
      ushr: ">>>",
      and: "&",
      or: "|",
      xor: "^",
    };
    const operator = opMap[suffix];
    if (!operator) throw new FlowUnsupported(`Unsupported arithmetic instruction ${mnemonic}`, instr.pc);
    const right = pop();
    const left = pop();
    stack.push({
      k: "binary",
      op: operator as BinaryOp,
      left,
      right,
      type: { sort: type } as JavaType,
    });
  }

  private branchCondition(instr: Instruction, pop: () => Expr): Expr {
    const bool = (value: Expr): boolean => value.type.sort === "boolean";
    const compare = (left: Expr, right: Expr, op: "==" | "!=" | "<" | ">=" | ">" | "<="): Expr => ({
      k: "binary",
      op,
      left,
      right,
      type: { sort: "boolean" },
    });
    const compareZero = (value: Expr, op: "==" | "!=" | "<" | ">=" | ">" | "<="): Expr => {
      if (value.k === "cmp") {
        return compare(value.left, value.right, op);
      }
      return compare(value, { k: "literal", text: "0", type: { sort: "int" } }, op);
    };
    const opcode = instr.opcode;
    if (opcode >= 0x9f && opcode <= 0xa4) {
      const right = pop();
      const left = pop();
      const ops = ["==", "!=", "<", ">=", ">", "<="] as const;
      return compare(left, right, ops[opcode - 0x9f]);
    }
    if (opcode === 0xa5 || opcode === 0xa6) {
      const right = pop();
      const left = pop();
      return compare(left, right, opcode === 0xa5 ? "==" : "!=");
    }
    if (opcode === 0xc6) {
      return compare(pop(), { k: "literal", text: "null", type: { sort: "object", internalName: "java/lang/Object" } }, "==");
    }
    if (opcode === 0xc7) {
      return compare(pop(), { k: "literal", text: "null", type: { sort: "object", internalName: "java/lang/Object" } }, "!=");
    }
    const value = pop();
    switch (opcode) {
      case 0x99:
        return bool(value) ? negateExpr(value) : compareZero(value, "==");
      case 0x9a:
        return bool(value) ? value : compareZero(value, "!=");
      case 0x9b:
        return compareZero(value, "<");
      case 0x9c:
        return compareZero(value, ">=");
      case 0x9d:
        return compareZero(value, ">");
      case 0x9e:
        return compareZero(value, "<=");
      default:
        throw new FlowUnsupported(`Unsupported branch ${instr.mnemonic}`, instr.pc);
    }
  }

  private applyInvoke(
    instr: Instruction,
    stack: Expr[],
    pop: () => Expr,
    popN: (n: number) => Expr[],
    emit: (stmt: Stmt) => void,
    coerce: (value: Expr, target: JavaType) => Expr,
  ): void {
    const ref = this.file.constantPool.member(instr.operand ?? 0);
    const descriptor = parseMethodDescriptor(ref.descriptor);
    const args = popN(descriptor.params.length).map((arg, i) => coerce(arg, descriptor.params[i]));
    const isStatic = instr.opcode === 0xb8;
    const receiver = isStatic ? null : pop();

    if (ref.name === "<init>") {
      if (receiver && receiver.k === "new") {
        const created: Expr = { ...receiver, args };
        // `new` + `dup` leaves two uninitialized references. The constructor
        // initializes the object they both point to, so every remaining copy is
        // replaced instead of pushing a third value.
        let replaced = false;
        for (let i = 0; i < stack.length; i++) {
          if (stack[i] === receiver || sameExpr(stack[i], receiver)) {
            stack[i] = created;
            replaced = true;
          }
        }
        if (!replaced) stack.push(created);
        return;
      }
      if (!receiver) throw new FlowUnsupported("Constructor invocation without receiver", instr.pc);
      const ownerIsThis = ref.className === this.file.thisClass;
      emit({
        k: "expr",
        expr: {
          k: "call",
          target: receiver,
          owner: ref.className,
          name: ref.name,
          descriptor: ref.descriptor,
          args,
          type: { sort: "void" },
          callKind: "special",
          ctor: ownerIsThis ? "this" : "super",
        },
      });
      return;
    }

    let callTarget = receiver;
    if (
      !isStatic &&
      receiver &&
      receiver.k === "name" &&
      receiver.name === "this" &&
      ref.className !== this.file.thisClass
    ) {
      callTarget = { k: "name", name: "super", type: { sort: "object", internalName: ref.className } };
    }
    if (ref.name.startsWith("access$") && receiver && receiver.k === "name" && receiver.name === "this") {
      this.warn(`Synthetic accessor ${ref.name} kept in output; it is part of the original bytecode`);
    }
    const type = descriptor.returns;
    const call: Expr = {
      k: "call",
      target: isStatic ? null : callTarget,
      owner: ref.className,
      name: ref.name,
      descriptor: ref.descriptor,
      args,
      type,
      callKind: instr.opcode === 0xb8 ? "static" : instr.opcode === 0xb9 ? "interface" : instr.opcode === 0xb7 ? "special" : "virtual",
    };
    if (type.sort === "void") {
      emit({ k: "expr", expr: call });
      return;
    }
    stack.push(call);
  }

  private applyInvokedynamic(
    instr: Instruction,
    stack: Expr[],
    popN: (n: number) => Expr[],
    coerce: (value: Expr, target: JavaType) => Expr,
  ): void {
    const index = instr.operand ?? 0;
    const entry = this.file.constantPool.get(index);
    if (entry.tag !== 18) throw new FlowUnsupported("invokedynamic does not reference a dynamic constant", instr.pc);
    const callSite = this.file.constantPool.nameAndType(entry.nameAndTypeIndex);
    const descriptor = parseMethodDescriptor(callSite.descriptor);
    const args = popN(descriptor.params.length).map((arg, i) => coerce(arg, descriptor.params[i]));
    const bootstrap = this.file.bootstrapMethods[entry.bootstrapMethodIndex];
    if (!bootstrap) throw new FlowUnsupported("Missing bootstrap method for invokedynamic", instr.pc);
    const bootstrapRef = this.file.constantPool.get(bootstrap.methodRef);
    const bsm =
      bootstrapRef.tag === 15
        ? this.file.constantPool.methodHandle(bootstrap.methodRef).reference
        : this.file.constantPool.member(bootstrap.methodRef);

    if (bsm.className === "java/lang/invoke/StringConcatFactory" && bsm.name === "makeConcatWithConstants") {
      const recipeIndex = bootstrap.arguments[0];
      const recipe = recipeIndex !== undefined ? this.file.constantPool.stringValue(recipeIndex) : "";
      const extra = bootstrap.arguments.slice(1);
      let extraCursor = 0;
      const parts: Array<Expr | string> = [];
      let buffer = "";
      for (const ch of recipe) {
        if (ch === "\u0001") {
          if (buffer) {
            parts.push(buffer);
            buffer = "";
          }
          const arg = args.shift();
          if (arg) parts.push(arg);
        } else if (ch === "\u0002") {
          if (buffer) {
            parts.push(buffer);
            buffer = "";
          }
          const constantIndex = extra[extraCursor++];
          try {
            const constant = this.file.constantPool.constant(constantIndex);
            parts.push(String(constant.value));
          } catch {
            parts.push("?");
          }
        } else {
          buffer += ch;
        }
      }
      if (buffer) parts.push(buffer);
      if (args.length > 0) parts.push(...args);
      let expr: Expr | null = null;
      for (const part of parts) {
        const piece: Expr =
          typeof part === "string"
            ? { k: "literal", text: escapeJavaString(part), type: { sort: "object", internalName: "java/lang/String" } }
            : part;
        expr = expr
          ? { k: "binary", op: "+", left: expr, right: piece, type: { sort: "object", internalName: "java/lang/String" } }
          : piece;
      }
      stack.push(
        expr ?? { k: "literal", text: '""', type: { sort: "object", internalName: "java/lang/String" } },
      );
      return;
    }

    if (bsm.className === "java/lang/invoke/LambdaMetafactory") {
      const samTypeIndex = bootstrap.arguments[0];
      const implIndex = bootstrap.arguments[1];
      const instantiatedIndex = bootstrap.arguments[2];
      if (implIndex === undefined) {
        this.warn(`Lambda call site "${callSite.name}" has no implementation method handle`);
        stack.push({ k: "unknown", note: "lambda", type: descriptor.returns });
        return;
      }
      const implHandle = this.file.constantPool.methodHandle(implIndex);
      const impl = implHandle.reference;
      const samDescriptor = this.methodTypeDescriptor(instantiatedIndex ?? samTypeIndex);
      if (!samDescriptor) {
        this.warn(`Lambda call site "${callSite.name}" has an unreadable method type`);
        stack.push({ k: "unknown", note: "lambda", type: descriptor.returns });
        return;
      }
      const samParams = parseMethodDescriptor(samDescriptor).params;
      const params = samParams.map((type, i) => ({
        name: `_l${i}`,
        type,
      }));
      const paramExprs: Expr[] = params.map((p) => ({ k: "name", name: p.name, type: p.type }));
      const captures = args;
      let body: Expr;
      if (impl.name === "<init>") {
        body = { k: "new", internalName: impl.className, args: paramExprs, type: { sort: "object", internalName: impl.className }, outer: null };
      } else if (implHandle.kind === 6) {
        body = {
          k: "call",
          target: null,
          owner: impl.className,
          name: impl.name,
          descriptor: impl.descriptor,
          args: [...captures, ...paramExprs],
          type: descriptor.returns,
          callKind: "static",
        };
      } else if (captures.length > 0) {
        const receiver = captures[0];
        body = {
          k: "call",
          target: receiver,
          owner: impl.className,
          name: impl.name,
          descriptor: impl.descriptor,
          args: [...captures.slice(1), ...paramExprs],
          type: descriptor.returns,
          callKind: implHandle.kind === 9 ? "interface" : "virtual",
        };
      } else if (paramExprs.length > 0) {
        const receiver = paramExprs[0];
        body = {
          k: "call",
          target: receiver,
          owner: impl.className,
          name: impl.name,
          descriptor: impl.descriptor,
          args: paramExprs.slice(1),
          type: descriptor.returns,
          callKind: implHandle.kind === 9 ? "interface" : "virtual",
        };
      } else {
        this.warn(`Lambda call site "${callSite.name}" could not be reconstructed`);
        stack.push({ k: "unknown", note: "lambda", type: descriptor.returns });
        return;
      }
      stack.push({ k: "lambda", params, body, type: descriptor.returns });
      return;
    }

    this.warn(`Bootstrap method ${bsm.className}.${bsm.name} for invokedynamic "${callSite.name}" is not supported`);
    stack.push({ k: "unknown", note: `invokedynamic:${callSite.name}`, type: descriptor.returns });
  }

  private methodTypeDescriptor(index: number | undefined): string | null {
    if (index === undefined) return null;
    const entry = this.file.constantPool.get(index);
    if (entry.tag !== 16) return null;
    return this.file.constantPool.utf8(entry.descriptorIndex);
  }
}

export function parameterTypes(method: MethodInfo): JavaType[] {
  return method.parsedDescriptor.params;
}

export function isStaticMethod(method: MethodInfo): boolean {
  return hasFlag(method.accessFlags, ACC_STATIC);
}
