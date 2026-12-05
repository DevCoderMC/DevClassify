import type { JavaType } from "./types";
import type { ConstantPool } from "./parser";

export const ACC_PUBLIC = 0x0001;
export const ACC_PRIVATE = 0x0002;
export const ACC_PROTECTED = 0x0004;
export const ACC_STATIC = 0x0008;
export const ACC_FINAL = 0x0010;
export const ACC_SYNCHRONIZED = 0x0020;
export const ACC_VOLATILE = 0x0040;
export const ACC_BRIDGE = 0x0040;
export const ACC_TRANSIENT = 0x0080;
export const ACC_VARARGS = 0x0080;
export const ACC_NATIVE = 0x0100;
export const ACC_INTERFACE = 0x0200;
export const ACC_ABSTRACT = 0x0400;
export const ACC_STRICT = 0x0800;
export const ACC_SYNTHETIC = 0x1000;
export const ACC_ANNOTATION = 0x2000;
export const ACC_ENUM = 0x4000;
export const ACC_MODULE = 0x8000;

export type CpEntry =
  | { tag: 1; value: string }
  | { tag: 3; value: number }
  | { tag: 4; value: number }
  | { tag: 5; value: bigint }
  | { tag: 6; value: number }
  | { tag: 7; nameIndex: number }
  | { tag: 8; stringIndex: number }
  | { tag: 9; classIndex: number; nameAndTypeIndex: number }
  | { tag: 10; classIndex: number; nameAndTypeIndex: number }
  | { tag: 11; classIndex: number; nameAndTypeIndex: number }
  | { tag: 12; nameIndex: number; descriptorIndex: number }
  | { tag: 15; referenceKind: number; referenceIndex: number }
  | { tag: 16; descriptorIndex: number }
  | { tag: 17; bootstrapMethodIndex: number; nameAndTypeIndex: number }
  | { tag: 18; bootstrapMethodIndex: number; nameAndTypeIndex: number }
  | { tag: 19; nameIndex: number }
  | { tag: 20; nameIndex: number };

export interface MemberReference {
  className: string;
  name: string;
  descriptor: string;
  /** 9 = field, 10 = method, 11 = interface method */
  tag: 9 | 10 | 11;
}

export interface AnnotationValue {
  kind: "primitive" | "string" | "enum" | "class" | "annotation" | "array";
  constName?: string;
  value?: string | number | boolean;
  type?: string;
  name?: string;
  descriptor?: string;
  annotation?: Annotation;
  values?: AnnotationValue[];
}

export interface Annotation {
  type: string;
  values: Array<{ name: string; value: AnnotationValue }>;
}

export interface RawAttribute {
  name: string;
  data: Uint8Array;
}

export interface ExceptionTableEntry {
  startPc: number;
  endPc: number;
  handlerPc: number;
  catchType: string | null;
}

export interface LocalVariable {
  startPc: number;
  length: number;
  name: string;
  descriptor: string;
  /** Generic signature from LocalVariableTypeTable when present. */
  signature?: string;
  index: number;
}

export interface CodeAttribute {
  maxStack: number;
  maxLocals: number;
  code: Uint8Array;
  exceptionTable: ExceptionTableEntry[];
  lineNumbers: Array<{ startPc: number; line: number }>;
  localVariables: LocalVariable[];
}

export interface FieldInfo {
  accessFlags: number;
  name: string;
  descriptor: string;
  signature?: string;
  type: JavaType;
  genericType?: JavaType;
  constantValue?: { value: number | bigint | string | null; type: string };
  annotations: Annotation[];
  deprecated: boolean;
  synthetic: boolean;
}

export interface MethodParameter {
  name: string;
  accessFlags: number;
  type: JavaType;
}

export interface MethodInfo {
  accessFlags: number;
  name: string;
  descriptor: string;
  parsedDescriptor: { params: JavaType[]; returns: JavaType };
  signature?: string;
  genericSignature?: { typeParameters: unknown[]; params: JavaType[]; returns: JavaType; throws: JavaType[] };
  code?: CodeAttribute;
  exceptions: string[];
  annotations: Annotation[];
  parameterAnnotations: Annotation[][];
  parameters: MethodParameter[];
  deprecated: boolean;
  synthetic: boolean;
  bridge: boolean;
  varargs: boolean;
}

export interface InnerClassInfo {
  innerClass: string;
  outerClass: string | null;
  innerName: string | null;
  accessFlags: number;
}

export interface RecordComponent {
  name: string;
  descriptor: string;
  signature?: string;
  type: JavaType;
  annotations: Annotation[];
}

export interface BootstrapMethod {
  methodRef: number;
  arguments: number[];
}

export interface ClassFile {
  minorVersion: number;
  majorVersion: number;
  accessFlags: number;
  constantPool: ConstantPool;
  thisClass: string;
  superClass: string | null;
  interfaces: string[];
  fields: FieldInfo[];
  methods: MethodInfo[];
  sourceFile?: string;
  signature?: string;
  typeParameters: Array<{ name: string; classBound?: JavaType; interfaceBounds: JavaType[] }>;
  annotations: Annotation[];
  innerClasses: InnerClassInfo[];
  enclosingMethod: { className: string; name: string; descriptor: string } | null;
  bootstrapMethods: BootstrapMethod[];
  recordComponents: RecordComponent[] | null;
  nestHost: string | null;
  nestMembers: string[];
  permittedSubclasses: string[];
  deprecated: boolean;
  synthetic: boolean;
  isModule: boolean;
  attributes: RawAttribute[];
  javaVersion: number;
}

export function javaVersionForMajor(major: number): number {
  if (major >= 56) return major - 44;
  if (major === 55) return 11;
  if (major === 54) return 10;
  if (major === 53) return 9;
  if (major === 52) return 8;
  if (major === 51) return 7;
  if (major === 50) return 6;
  if (major === 49) return 5;
  if (major === 48) return 4;
  if (major >= 45) return 1.1 + (major - 45) * 0.1;
  return 0;
}

export function hasFlag(flags: number, flag: number): boolean {
  return (flags & flag) !== 0;
}
