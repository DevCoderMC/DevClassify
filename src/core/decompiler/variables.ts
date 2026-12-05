import type { ClassFile } from "../classfile/classfile";
import { hasFlag, ACC_STATIC } from "../classfile/classfile";
import { parseFieldDescriptor, type JavaType } from "../classfile/types";
import { parseFieldSignature } from "../classfile/signature";
import type { MethodInfo } from "../classfile/classfile";

const JAVA_KEYWORDS = new Set(
  (
    "abstract assert boolean break byte case catch char class const continue default do double else enum " +
    "extends final finally float for goto if implements import instanceof int interface long native new " +
    "package private protected public return short static strictfp super switch synchronized this throw " +
    "throws transient try void volatile while true false null var record yield sealed permits"
  ).split(" "),
);

const START_CHAR = /[\p{L}\p{Nl}_$]/u;
const PART_CHAR = /[\p{L}\p{Nl}\p{Nd}\p{Mn}\p{Mc}\p{Pc}_$]/u;

export function sanitizeIdentifier(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  let out = "";
  for (const ch of trimmed) {
    out += PART_CHAR.test(ch) ? ch : "$";
  }
  if (!out || !START_CHAR.test(out[0])) out = `_${out || fallback}`;
  if (JAVA_KEYWORDS.has(out)) out += "_";
  if (out === fallback && !trimmed) out = fallback;
  return out || fallback;
}

export interface LocalVar {
  id: number;
  slot: number;
  type: JavaType;
  name: string;
  param: boolean;
  synthetic: boolean;
  catchVar: boolean;
  /** Bytecode range in which a catch variable holds the exception. */
  catchScope?: { start: number; end: number };
  /** First block (start pc) that stores this variable. */
  firstStore: number | null;
  loadBlocks: Set<number>;
  storeBlocks: Set<number>;
  /** Declared once at the top of the method instead of inline. */
  hoisted: boolean;
}

function categoryOf(type: JavaType): string {
  switch (type.sort) {
    case "long":
      return "long";
    case "double":
      return "double";
    case "float":
      return "float";
    case "int":
    case "byte":
    case "char":
    case "short":
    case "boolean":
      return "int";
    default:
      return "ref";
  }
}

export class VariableManager {
  readonly vars: LocalVar[] = [];
  private byKey = new Map<string, LocalVar>();
  private scoped = new Map<string, LocalVar>();
  private usedNames = new Set<string>();
  private tmpCounter = 0;

  constructor(
    private readonly file: ClassFile,
    private readonly method: MethodInfo,
  ) {
    this.registerParameters();
  }

  private freshName(base: string): string {
    let name = sanitizeIdentifier(base, "var");
    if (!this.usedNames.has(name)) {
      this.usedNames.add(name);
      return name;
    }
    let n = 2;
    while (this.usedNames.has(`${name}${n}`)) n++;
    name = `${name}${n}`;
    this.usedNames.add(name);
    return name;
  }

  fresh(base: string): string {
    return this.freshName(base);
  }

  parameterVars(): LocalVar[] {
    return this.vars.filter((v) => v.param && v.name !== "this");
  }

  private lvtType(slot: number, pc: number): JavaType | null {
    return this.lvtEntry(slot, pc)?.type ?? null;
  }

  private lvtEntry(slot: number, pc: number): { start: number; length: number; type: JavaType; name: string } | null {
    const code = this.method.code;
    if (!code) return null;
    let best: { start: number; length: number; type: JavaType; name: string } | null = null;
    for (const entry of code.localVariables) {
      if (entry.index !== slot) continue;
      if (entry.length <= 0) continue;
      if (pc < entry.startPc || pc >= entry.startPc + entry.length) continue;
      try {
        const type = entry.signature
          ? (parseFieldSignature(entry.signature) ?? parseFieldDescriptor(entry.descriptor))
          : parseFieldDescriptor(entry.descriptor);
        if (!best || entry.length > best.length) {
          best = { start: entry.startPc, length: entry.length, type, name: entry.name };
        }
      } catch {
        // ignore malformed debug info
      }
    }
    return best;
  }

  private registerParameters(): void {
    const isStatic = hasFlag(this.method.accessFlags, ACC_STATIC);
    const thisType: JavaType = { sort: "object", internalName: this.file.thisClass };
    if (!isStatic) {
      const v: LocalVar = {
        id: this.vars.length,
        slot: 0,
        type: thisType,
        name: "this",
        param: true,
        synthetic: false,
        catchVar: false,
        firstStore: null,
        loadBlocks: new Set(),
        storeBlocks: new Set(),
        hoisted: false,
      };
      this.vars.push(v);
      this.byKey.set("0:ref", v);
      this.usedNames.add("this");
    }
    let slot = isStatic ? 0 : 1;
    this.method.parsedDescriptor.params.forEach((paramType, index) => {
      const name = this.method.parameters[index]?.name || `arg${index}`;
      const entity: LocalVar = {
        id: this.vars.length,
        slot,
        type: paramType,
        name: this.freshName(name),
        param: true,
        synthetic: false,
        catchVar: false,
        firstStore: null,
        loadBlocks: new Set(),
        storeBlocks: new Set(),
        hoisted: false,
      };
      this.vars.push(entity);
      this.byKey.set(`${slot}:${categoryOf(paramType)}`, entity);
      slot += paramType.sort === "long" || paramType.sort === "double" ? 2 : 1;
    });
  }

  forSlot(slot: number, type: JavaType, pc: number): LocalVar {
    const category = categoryOf(type);
    const entry = this.lvtEntry(slot, pc);
    if (entry && categoryOf(entry.type) === category) {
      const scopedKey = `${slot}:${category}:${entry.start}`;
      const bound = this.scoped.get(scopedKey);
      if (bound) return bound;
      const fallback = this.byKey.get(`${slot}:${category}`);
      if (fallback?.param) {
        this.scoped.set(scopedKey, fallback);
        return fallback;
      }
      if (fallback?.catchVar) {
        const scope = fallback.catchScope;
        if (!scope || (pc >= scope.start && pc < scope.end)) {
          this.scoped.set(scopedKey, fallback);
          return fallback;
        }
      }
      const entity: LocalVar = {
        id: this.vars.length,
        slot,
        type: entry.type,
        name: this.freshName(entry.name),
        param: false,
        synthetic: false,
        catchVar: false,
        firstStore: null,
        loadBlocks: new Set(),
        storeBlocks: new Set(),
        hoisted: false,
      };
      this.vars.push(entity);
      this.scoped.set(scopedKey, entity);
      const unscopedKey = `${slot}:${category}`;
      if (!this.byKey.has(unscopedKey)) this.byKey.set(unscopedKey, entity);
      return entity;
    }

    const key = `${slot}:${category}`;
    const existing = this.byKey.get(key);
    if (existing) {
      if (existing.catchVar) {
        const scope = existing.catchScope;
        if (!scope || (pc >= scope.start && pc < scope.end)) return existing;
        // Outside the handler the same slot belongs to a different value.
        const outsideKey = `${key}:outside`;
        const outside = this.scoped.get(outsideKey);
        if (outside) return outside;
        const local: LocalVar = {
          id: this.vars.length,
          slot,
          type,
          name: this.freshName(`var${slot}`),
          param: false,
          synthetic: false,
          catchVar: false,
          firstStore: null,
          loadBlocks: new Set(),
          storeBlocks: new Set(),
          hoisted: false,
        };
        this.vars.push(local);
        this.scoped.set(outsideKey, local);
        return local;
      }
      if (category === "ref" && existing.type.internalName === "java/lang/Object" && type.sort !== "typevar") {
        existing.type = type;
      }
      return existing;
    }
    const hint = this.lvtType(slot, pc);
    const chosen = hint && categoryOf(hint) === category ? hint : type;
    const base = `var${slot}`;
    const entity: LocalVar = {
      id: this.vars.length,
      slot,
      type: chosen,
      name: this.freshName(base),
      param: false,
      synthetic: false,
      catchVar: false,
      firstStore: null,
      loadBlocks: new Set(),
      storeBlocks: new Set(),
      hoisted: false,
    };
    this.vars.push(entity);
    this.byKey.set(key, entity);
    return entity;
  }

  createTemp(type: JavaType, hint = "tmp"): LocalVar {
    const entity: LocalVar = {
      id: this.vars.length,
      slot: -1,
      type,
      name: this.freshName(`${hint}${this.tmpCounter++}`),
      param: false,
      synthetic: true,
      catchVar: false,
      firstStore: null,
      loadBlocks: new Set(),
      storeBlocks: new Set(),
      hoisted: true,
    };
    this.vars.push(entity);
    return entity;
  }

  createCatchVar(type: JavaType, index: number): LocalVar {
    const entity: LocalVar = {
      id: this.vars.length,
      slot: -1,
      type,
      name: this.freshName(`ex${index}`),
      param: false,
      synthetic: true,
      catchVar: true,
      firstStore: null,
      loadBlocks: new Set(),
      storeBlocks: new Set(),
      hoisted: true,
    };
    this.vars.push(entity);
    return entity;
  }

  bindSlot(slot: number, type: JavaType, entity: LocalVar): void {
    const key = `${slot}:${categoryOf(type)}`;
    if (!this.byKey.has(key)) this.byKey.set(key, entity);
  }

  /**
   * The exception table binds the catch object to a local slot at the start of
   * the handler. Give that variable the scope and name from the debug table so
   * later loads in the handler reuse it instead of creating a second variable.
   */
  bindCatchVariable(variable: LocalVar, slot: number, pc: number): void {
    const entry = this.lvtEntry(slot, pc);
    if (!entry) {
      variable.catchScope = { start: pc, end: Number.POSITIVE_INFINITY };
      return;
    }
    variable.catchScope = { start: entry.start, end: entry.start + entry.length };
    if (/^ex\d+$/.test(variable.name)) {
      variable.type = entry.type;
      variable.name = this.freshName(entry.name);
    }
  }

  noteStore(v: LocalVar, blockStart: number): void {
    v.storeBlocks.add(blockStart);
    if (v.firstStore === null) v.firstStore = blockStart;
  }

  noteLoad(v: LocalVar, blockStart: number): void {
    v.loadBlocks.add(blockStart);
  }
}
