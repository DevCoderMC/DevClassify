import { ByteReader, ClassFormatError, decodeModifiedUtf8 } from "./reader";
import {
  ACC_BRIDGE,
  ACC_ENUM,
  ACC_INTERFACE,
  ACC_STATIC,
  ACC_SYNTHETIC,
  ACC_VARARGS,
  type Annotation,
  type AnnotationValue,
  type BootstrapMethod,
  type ClassFile,
  type CodeAttribute,
  type CpEntry,
  type FieldInfo,
  type InnerClassInfo,
  type MemberReference,
  type MethodInfo,
  type MethodParameter,
  type RawAttribute,
  type RecordComponent,
  hasFlag,
  javaVersionForMajor,
} from "./classfile";
import {
  OBJECT,
  type JavaType,
  parseFieldDescriptor,
  parseMethodDescriptor,
} from "./types";
import {
  parseClassSignature,
  parseFieldSignature,
  parseMethodSignature,
  type ClassSignature,
  type TypeParameter,
} from "./signature";

export class ConstantPool {
  entries: Array<CpEntry | null> = [null];

  constructor(pool: Array<CpEntry | null>) {
    this.entries = pool;
  }

  get(index: number): CpEntry {
    const entry = this.entries[index];
    if (!entry) throw new ClassFormatError(`Invalid constant pool index ${index}`);
    return entry;
  }

  utf8(index: number): string {
    const entry = this.get(index);
    if (entry.tag !== 1) throw new ClassFormatError(`Constant pool entry ${index} is not a UTF-8 string`);
    return entry.value;
  }

  className(index: number): string {
    const entry = this.get(index);
    if (entry.tag !== 7) throw new ClassFormatError(`Constant pool entry ${index} is not a class reference`);
    return this.utf8(entry.nameIndex);
  }

  classNameOrNull(index: number): string | null {
    if (index === 0) return null;
    return this.className(index);
  }

  nameAndType(index: number): { name: string; descriptor: string } {
    const entry = this.get(index);
    if (entry.tag !== 12) throw new ClassFormatError(`Constant pool entry ${index} is not a name-and-type`);
    return { name: this.utf8(entry.nameIndex), descriptor: this.utf8(entry.descriptorIndex) };
  }

  member(index: number): MemberReference {
    const entry = this.get(index);
    if (entry.tag !== 9 && entry.tag !== 10 && entry.tag !== 11) {
      throw new ClassFormatError(`Constant pool entry ${index} is not a member reference`);
    }
    const { name, descriptor } = this.nameAndType(entry.nameAndTypeIndex);
    return { className: this.className(entry.classIndex), name, descriptor, tag: entry.tag };
  }

  stringValue(index: number): string {
    const entry = this.get(index);
    if (entry.tag !== 8) throw new ClassFormatError(`Constant pool entry ${index} is not a string`);
    return this.utf8(entry.stringIndex);
  }

  constant(index: number): { value: number | bigint | string; type: string } {
    const entry = this.get(index);
    switch (entry.tag) {
      case 3:
        return { value: entry.value, type: "int" };
      case 4:
        return { value: entry.value, type: "float" };
      case 5:
        return { value: entry.value, type: "long" };
      case 6:
        return { value: entry.value, type: "double" };
      case 8:
        return { value: this.stringValue(index), type: "String" };
      default:
        throw new ClassFormatError(`Constant pool entry ${index} is not a literal`);
    }
  }

  methodHandle(index: number): { kind: number; reference: MemberReference } {
    const entry = this.get(index);
    if (entry.tag !== 15) throw new ClassFormatError(`Constant pool entry ${index} is not a method handle`);
    return { kind: entry.referenceKind, reference: this.member(entry.referenceIndex) };
  }

  utf8OrNull(index: number): string | null {
    if (index === 0) return null;
    return this.utf8(index);
  }
}

function readAttribute(reader: ByteReader, pool: ConstantPool): RawAttribute {
  const name = pool.utf8(reader.u2());
  const length = reader.u4();
  return { name, data: reader.bytesN(length) };
}

function readAttributes(reader: ByteReader, pool: ConstantPool): RawAttribute[] {
  const count = reader.u2();
  const attributes: RawAttribute[] = [];
  for (let i = 0; i < count; i++) attributes.push(readAttribute(reader, pool));
  return attributes;
}

function attributeOf(attrs: RawAttribute[], name: string): RawAttribute | undefined {
  return attrs.find((a) => a.name === name);
}

export function readConstantPool(reader: ByteReader): ConstantPool {
  const count = reader.u2();
  const entries: Array<CpEntry | null> = new Array(count).fill(null);
  let index = 1;
  while (index < count) {
    const tag = reader.u1();
    switch (tag) {
      case 1: {
        const length = reader.u2();
        const bytes = reader.bytesN(length);
        entries[index] = { tag: 1, value: decodeModifiedUtf8(bytes) };
        break;
      }
      case 3:
        entries[index] = { tag: 3, value: reader.s4() };
        break;
      case 4:
        entries[index] = { tag: 4, value: reader.f4() };
        break;
      case 5:
        entries[index] = { tag: 5, value: reader.u8() };
        index++;
        break;
      case 6:
        entries[index] = { tag: 6, value: reader.f8() };
        index++;
        break;
      case 7:
        entries[index] = { tag: 7, nameIndex: reader.u2() };
        break;
      case 8:
        entries[index] = { tag: 8, stringIndex: reader.u2() };
        break;
      case 9:
      case 10:
      case 11:
        entries[index] = { tag, classIndex: reader.u2(), nameAndTypeIndex: reader.u2() } as CpEntry;
        break;
      case 12:
        entries[index] = { tag: 12, nameIndex: reader.u2(), descriptorIndex: reader.u2() };
        break;
      case 15: {
        const referenceKind = reader.u1();
        entries[index] = { tag: 15, referenceKind, referenceIndex: reader.u2() };
        break;
      }
      case 16:
        entries[index] = { tag: 16, descriptorIndex: reader.u2() };
        break;
      case 17:
      case 18:
        entries[index] = { tag, bootstrapMethodIndex: reader.u2(), nameAndTypeIndex: reader.u2() } as CpEntry;
        break;
      case 19:
      case 20:
        entries[index] = { tag, nameIndex: reader.u2() } as CpEntry;
        break;
      default:
        throw new ClassFormatError(`Unknown constant pool tag ${tag}`, reader.offset - 1);
    }
    index++;
  }
  const pool = new ConstantPool(entries);
  return pool;
}

function readAnnotation(reader: ByteReader, pool: ConstantPool): Annotation {
  const type = pool.utf8(reader.u2());
  const count = reader.u2();
  const values: Annotation["values"] = [];
  for (let i = 0; i < count; i++) {
    const name = pool.utf8(reader.u2());
    values.push({ name, value: readElementValue(reader, pool) });
  }
  return { type, values };
}

function readElementValue(reader: ByteReader, pool: ConstantPool): AnnotationValue {
  const tag = String.fromCharCode(reader.u1());
  switch (tag) {
    case "B":
    case "C":
    case "D":
    case "F":
    case "I":
    case "J":
    case "S":
    case "Z": {
      const index = reader.u2();
      const constant = pool.constant(index);
      const raw = constant.value;
      return {
        kind: "primitive",
        constName: tag,
        value: typeof raw === "bigint" ? raw.toString() : raw,
      };
    }
    case "s":
      return { kind: "string", value: pool.utf8(reader.u2()) };
    case "e":
      return { kind: "enum", type: pool.utf8(reader.u2()), name: pool.utf8(reader.u2()) };
    case "c":
      return { kind: "class", descriptor: pool.utf8(reader.u2()) };
    case "@":
      return { kind: "annotation", annotation: readAnnotation(reader, pool) };
    case "[": {
      const count = reader.u2();
      const values: AnnotationValue[] = [];
      for (let i = 0; i < count; i++) values.push(readElementValue(reader, pool));
      return { kind: "array", values };
    }
    default:
      throw new ClassFormatError(`Unknown annotation element tag "${tag}"`, reader.offset - 1);
  }
}

function readAnnotations(attrs: RawAttribute[], pool: ConstantPool): Annotation[] {
  const result: Annotation[] = [];
  for (const attr of attrs) {
    if (attr.name !== "RuntimeVisibleAnnotations" && attr.name !== "RuntimeInvisibleAnnotations") continue;
    try {
      const reader = new ByteReader(attr.data);
      const count = reader.u2();
      for (let i = 0; i < count; i++) result.push(readAnnotation(reader, pool));
    } catch (error) {
      if (error instanceof ClassFormatError) continue;
      throw error;
    }
  }
  return result;
}

function readParameterAnnotations(attrs: RawAttribute[], pool: ConstantPool): Annotation[][] {
  for (const attr of attrs) {
    if (attr.name !== "RuntimeVisibleParameterAnnotations" && attr.name !== "RuntimeInvisibleParameterAnnotations") {
      continue;
    }
    try {
      const reader = new ByteReader(attr.data);
      const paramCount = reader.u1();
      const result: Annotation[][] = [];
      for (let p = 0; p < paramCount; p++) {
        const count = reader.u2();
        const annotations: Annotation[] = [];
        for (let i = 0; i < count; i++) annotations.push(readAnnotation(reader, pool));
        result.push(annotations);
      }
      return result;
    } catch {
      return [];
    }
  }
  return [];
}

function readCode(attr: RawAttribute, pool: ConstantPool): CodeAttribute {
  const reader = new ByteReader(attr.data);
  const maxStack = reader.u2();
  const maxLocals = reader.u2();
  const codeLength = reader.u4();
  const code = reader.bytesN(codeLength);
  const exceptionCount = reader.u2();
  const exceptionTable = [];
  for (let i = 0; i < exceptionCount; i++) {
    exceptionTable.push({
      startPc: reader.u2(),
      endPc: reader.u2(),
      handlerPc: reader.u2(),
      catchType: pool.classNameOrNull(reader.u2()),
    });
  }
  const attributes = readAttributes(reader, pool);
  const lineNumbers: CodeAttribute["lineNumbers"] = [];
  const localVariables: CodeAttribute["localVariables"] = [];
  const signatures = new Map<string, string>();
  for (const nested of attributes) {
    if (nested.name === "LineNumberTable") {
      const r = new ByteReader(nested.data);
      const count = r.u2();
      for (let i = 0; i < count; i++) lineNumbers.push({ startPc: r.u2(), line: r.u2() });
    } else if (nested.name === "LocalVariableTable") {
      const r = new ByteReader(nested.data);
      const count = r.u2();
      for (let i = 0; i < count; i++) {
        localVariables.push({
          startPc: r.u2(),
          length: r.u2(),
          name: pool.utf8(r.u2()),
          descriptor: pool.utf8(r.u2()),
          index: r.u2(),
        });
      }
    } else if (nested.name === "LocalVariableTypeTable") {
      const r = new ByteReader(nested.data);
      const count = r.u2();
      for (let i = 0; i < count; i++) {
        const startPc = r.u2();
        const length = r.u2();
        const name = pool.utf8(r.u2());
        const signature = pool.utf8(r.u2());
        const index = r.u2();
        signatures.set(`${startPc}:${length}:${index}:${name}`, signature);
      }
    }
  }
  for (const variable of localVariables) {
    const signature = signatures.get(`${variable.startPc}:${variable.length}:${variable.index}:${variable.name}`);
    if (signature) variable.signature = signature;
  }
  return { maxStack, maxLocals, code, exceptionTable, lineNumbers, localVariables };
}

function readBootstrapMethods(attrs: RawAttribute[]): BootstrapMethod[] {
  const attr = attributeOf(attrs, "BootstrapMethods");
  if (!attr) return [];
  const reader = new ByteReader(attr.data);
  const count = reader.u2();
  const methods: BootstrapMethod[] = [];
  for (let i = 0; i < count; i++) {
    const methodRef = reader.u2();
    const argCount = reader.u2();
    const args: number[] = [];
    for (let a = 0; a < argCount; a++) args.push(reader.u2());
    methods.push({ methodRef, arguments: args });
  }
  return methods;
}

function readInnerClasses(attrs: RawAttribute[], pool: ConstantPool): InnerClassInfo[] {
  const attr = attributeOf(attrs, "InnerClasses");
  if (!attr) return [];
  const reader = new ByteReader(attr.data);
  const count = reader.u2();
  const classes: InnerClassInfo[] = [];
  for (let i = 0; i < count; i++) {
    const innerClassIndex = reader.u2();
    const outerClassIndex = reader.u2();
    const innerNameIndex = reader.u2();
    const accessFlags = reader.u2();
    classes.push({
      innerClass: pool.className(innerClassIndex),
      outerClass: outerClassIndex === 0 ? null : pool.className(outerClassIndex),
      innerName: pool.utf8OrNull(innerNameIndex),
      accessFlags,
    });
  }
  return classes;
}

function readRecordComponents(attrs: RawAttribute[], pool: ConstantPool): RecordComponent[] | null {
  const attr = attributeOf(attrs, "Record");
  if (!attr) return null;
  const reader = new ByteReader(attr.data);
  const count = reader.u2();
  const components: RecordComponent[] = [];
  for (let i = 0; i < count; i++) {
    const name = pool.utf8(reader.u2());
    const descriptor = pool.utf8(reader.u2());
    const attributes = readAttributes(reader, pool);
    const sig = attributeOf(attributes, "Signature");
    const signature = sig ? pool.utf8(new ByteReader(sig.data).u2()) : undefined;
    components.push({
      name,
      descriptor,
      signature,
      type: (signature ? parseFieldSignature(signature) : null) ?? parseFieldDescriptor(descriptor),
      annotations: readAnnotations(attributes, pool),
    });
  }
  return components;
}

function readMethodParameters(attrs: RawAttribute[], pool: ConstantPool): Array<{ name: string; accessFlags: number }> {
  const attr = attributeOf(attrs, "MethodParameters");
  if (!attr) return [];
  const reader = new ByteReader(attr.data);
  const count = reader.u1();
  const params = [];
  for (let i = 0; i < count; i++) {
    params.push({ name: pool.utf8OrNull(reader.u2()) ?? "", accessFlags: reader.u2() });
  }
  return params;
}

function parseField(reader: ByteReader, pool: ConstantPool): FieldInfo {
  const accessFlags = reader.u2();
  const name = pool.utf8(reader.u2());
  const descriptor = pool.utf8(reader.u2());
  const attributes = readAttributes(reader, pool);
  const signatureAttr = attributeOf(attributes, "Signature");
  const signature = signatureAttr ? pool.utf8(new ByteReader(signatureAttr.data).u2()) : undefined;
  const constantAttr = attributeOf(attributes, "ConstantValue");
  let constantValue: FieldInfo["constantValue"];
  if (constantAttr) {
    const index = new ByteReader(constantAttr.data).u2();
    const entry = pool.get(index);
    if (entry.tag === 5) constantValue = { value: entry.value, type: "long" };
    else if (entry.tag === 6) constantValue = { value: entry.value, type: "double" };
    else if (entry.tag === 8) constantValue = { value: pool.stringValue(index), type: "String" };
    else if (entry.tag === 3) constantValue = { value: entry.value, type: "int" };
    else if (entry.tag === 4) constantValue = { value: entry.value, type: "float" };
  }
  const type = (signature ? parseFieldSignature(signature) : null) ?? parseFieldDescriptor(descriptor);
  return {
    accessFlags,
    name,
    descriptor,
    signature,
    type,
    genericType: signature ? parseFieldSignature(signature) ?? undefined : undefined,
    constantValue,
    annotations: readAnnotations(attributes, pool),
    deprecated: Boolean(attributeOf(attributes, "Deprecated")),
    synthetic: hasFlag(accessFlags, ACC_SYNTHETIC) || Boolean(attributeOf(attributes, "Synthetic")),
  };
}

function parseMethod(reader: ByteReader, pool: ConstantPool): MethodInfo {
  const accessFlags = reader.u2();
  const name = pool.utf8(reader.u2());
  const descriptor = pool.utf8(reader.u2());
  const attributes = readAttributes(reader, pool);
  const codeAttr = attributeOf(attributes, "Code");
  const code = codeAttr ? readCode(codeAttr, pool) : undefined;
  const exceptionsAttr = attributeOf(attributes, "Exceptions");
  let exceptions: string[] = [];
  if (exceptionsAttr) {
    const r = new ByteReader(exceptionsAttr.data);
    const count = r.u2();
    for (let i = 0; i < count; i++) exceptions.push(pool.className(r.u2()));
  }
  const signatureAttr = attributeOf(attributes, "Signature");
  const signature = signatureAttr ? pool.utf8(new ByteReader(signatureAttr.data).u2()) : undefined;
  const parsedDescriptor = parseMethodDescriptor(descriptor);
  const generic = signature ? parseMethodSignature(signature) : null;
  const parameterNames = readMethodParameters(attributes, pool);
  const isStatic = hasFlag(accessFlags, ACC_STATIC);
  const parameters: MethodParameter[] = parsedDescriptor.params.map((type, index) => {
    let paramName = parameterNames[index]?.name ?? "";
    if (!paramName && code) {
      const slot = slotForParam(parsedDescriptor.params, index, isStatic ? 0 : 1);
      const variable = code.localVariables.find((v) => v.index === slot && v.startPc === 0);
      if (variable) paramName = variable.name;
    }
    return {
      name: paramName || `arg${index}`,
      accessFlags: parameterNames[index]?.accessFlags ?? 0,
      type,
    };
  });
  return {
    accessFlags,
    name,
    descriptor,
    parsedDescriptor,
    signature,
    genericSignature: generic
      ? { typeParameters: generic.typeParameters, params: generic.params, returns: generic.returns, throws: generic.throws }
      : undefined,
    code,
    exceptions,
    annotations: readAnnotations(attributes, pool),
    parameterAnnotations: readParameterAnnotations(attributes, pool),
    parameters,
    deprecated: Boolean(attributeOf(attributes, "Deprecated")),
    synthetic: hasFlag(accessFlags, ACC_SYNTHETIC) || Boolean(attributeOf(attributes, "Synthetic")),
    bridge: hasFlag(accessFlags, ACC_BRIDGE),
    varargs: hasFlag(accessFlags, ACC_VARARGS),
  };
}

function slotForParam(params: JavaType[], index: number, startSlot: number): number {
  let slot = startSlot;
  for (let i = 0; i < index; i++) {
    const type = params[i];
    slot += type.sort === "long" || type.sort === "double" ? 2 : 1;
  }
  return slot;
}

function readTypeParameters(signature: string | undefined): TypeParameter[] {
  if (!signature) return [];
  const parsed: ClassSignature | null = parseClassSignature(signature);
  return parsed?.typeParameters ?? [];
}

export function parseClassFile(bytes: Uint8Array): ClassFile {
  const reader = new ByteReader(bytes);
  const magic = reader.u4();
  if (magic !== 0xcafebabe) throw new ClassFormatError("Not a Java class file (bad magic number)");
  const minorVersion = reader.u2();
  const majorVersion = reader.u2();
  const pool = readConstantPool(reader);
  const accessFlags = reader.u2();
  const thisClass = pool.className(reader.u2());
  const superIndex = reader.u2();
  const superClass = superIndex === 0 ? null : pool.className(superIndex);
  const interfaceCount = reader.u2();
  const interfaces: string[] = [];
  for (let i = 0; i < interfaceCount; i++) interfaces.push(pool.className(reader.u2()));
  const fieldCount = reader.u2();
  const fields: FieldInfo[] = [];
  for (let i = 0; i < fieldCount; i++) fields.push(parseField(reader, pool));
  const methodCount = reader.u2();
  const methods: MethodInfo[] = [];
  for (let i = 0; i < methodCount; i++) methods.push(parseMethod(reader, pool));
  const attributes = readAttributes(reader, pool);
  const signatureAttr = attributeOf(attributes, "Signature");
  const signature = signatureAttr ? pool.utf8(new ByteReader(signatureAttr.data).u2()) : undefined;
  const sourceFileAttr = attributeOf(attributes, "SourceFile");
  const enclosingAttr = attributeOf(attributes, "EnclosingMethod");
  let enclosingMethod: ClassFile["enclosingMethod"] = null;
  if (enclosingAttr) {
    const r = new ByteReader(enclosingAttr.data);
    const className = pool.className(r.u2());
    const methodIndex = r.u2();
    const method = methodIndex === 0 ? { name: "", descriptor: "" } : pool.nameAndType(methodIndex);
    enclosingMethod = { className, ...method };
  }
  const nestHostAttr = attributeOf(attributes, "NestHost");
  const nestMembersAttr = attributeOf(attributes, "NestMembers");
  const permittedAttr = attributeOf(attributes, "PermittedSubclasses");
  const nestMembers: string[] = [];
  if (nestMembersAttr) {
    const r = new ByteReader(nestMembersAttr.data);
    const count = r.u2();
    for (let i = 0; i < count; i++) nestMembers.push(pool.className(r.u2()));
  }
  const permittedSubclasses: string[] = [];
  if (permittedAttr) {
    const r = new ByteReader(permittedAttr.data);
    const count = r.u2();
    for (let i = 0; i < count; i++) permittedSubclasses.push(pool.className(r.u2()));
  }
  return {
    minorVersion,
    majorVersion,
    accessFlags,
    constantPool: pool,
    thisClass,
    superClass,
    interfaces,
    fields,
    methods,
    sourceFile: sourceFileAttr ? pool.utf8(new ByteReader(sourceFileAttr.data).u2()) : undefined,
    signature,
    typeParameters: readTypeParameters(signature),
    annotations: readAnnotations(attributes, pool),
    innerClasses: readInnerClasses(attributes, pool),
    enclosingMethod,
    bootstrapMethods: readBootstrapMethods(attributes),
    recordComponents: readRecordComponents(attributes, pool),
    nestHost: nestHostAttr ? pool.className(new ByteReader(nestHostAttr.data).u2()) : null,
    nestMembers,
    permittedSubclasses,
    deprecated: Boolean(attributeOf(attributes, "Deprecated")),
    synthetic: hasFlag(accessFlags, ACC_SYNTHETIC) || Boolean(attributeOf(attributes, "Synthetic")),
    isModule: hasFlag(accessFlags, 0x8000),
    attributes,
    javaVersion: javaVersionForMajor(majorVersion),
  };
}

// Kept for callers that only need a quick sanity check before parsing.
export function looksLikeClassFile(bytes: Uint8Array): boolean {
  return bytes.length >= 10 && bytes[0] === 0xca && bytes[1] === 0xfe && bytes[2] === 0xba && bytes[3] === 0xbe;
}

export function classKind(file: ClassFile): "class" | "interface" | "enum" | "record" | "annotation" | "module" {
  if (file.isModule) return "module";
  if (hasFlag(file.accessFlags, 0x2000)) return "annotation";
  if (hasFlag(file.accessFlags, ACC_INTERFACE)) return "interface";
  if (file.recordComponents) return "record";
  if (hasFlag(file.accessFlags, ACC_ENUM)) return "enum";
  return "class";
}

export const CLASS_BASE: JavaType = OBJECT;
