import { decodeBytecode, type Instruction } from "../bytecode/opcodes";
import {
  ACC_ABSTRACT,
  ACC_ANNOTATION,
  ACC_BRIDGE,
  ACC_ENUM,
  ACC_FINAL,
  ACC_INTERFACE,
  ACC_NATIVE,
  ACC_PRIVATE,
  ACC_PROTECTED,
  ACC_PUBLIC,
  ACC_STATIC,
  ACC_STRICT,
  ACC_SYNCHRONIZED,
  ACC_TRANSIENT,
  ACC_VOLATILE,
  hasFlag,
  type Annotation,
  type AnnotationValue,
  type ClassFile,
  type CodeAttribute,
  type FieldInfo,
  type MethodInfo,
  type RecordComponent,
} from "../classfile/classfile";
import { defaultValue, parseFieldDescriptor, type JavaType } from "../classfile/types";
import { parseFieldSignature, parseClassSignature } from "../classfile/signature";
import type { CatchClause, Expr, Stmt } from "./ast";
import { escapeJavaString, FlowUnsupported, MethodSimulator } from "./simulator";
import { structureMethod } from "./structurer";
import type { LocalVar } from "./variables";

export interface EmitOptions {
  knownClasses: Set<string>;
  className: string;
}

export interface EmitResult {
  source: string;
  warnings: string[];
  status: "ok" | "partial" | "failed";
  methodsDecompiled: number;
  methodsFailed: number;
  bytecodeFallbacks: number;
}

const INDENT = "    ";

interface Ctx {
  knownClasses: Set<string>;
  thisClass: string;
}

function objectName(internalName: string, ctx: Ctx): string {
  const dotted = internalName.replace(/\//g, ".");
  const inArchive = ctx.knownClasses.has(internalName);
  const name = inArchive ? dotted : dotted.replace(/\$/g, ".");
  if (name.startsWith("java.lang.") && !name.slice("java.lang.".length).includes(".")) {
    return name.slice("java.lang.".length);
  }
  return name;
}

export function typeName(type: JavaType, ctx: Ctx): string {
  if (type.wildcard === "any") return "?";
  if (type.wildcard === "extends" || type.wildcard === "super") {
    return `? ${type.wildcard} ${typeName({ ...type, wildcard: undefined }, ctx)}`;
  }
  switch (type.sort) {
    case "boolean":
    case "byte":
    case "char":
    case "short":
    case "int":
    case "long":
    case "float":
    case "double":
    case "void":
      return type.sort;
    case "typevar":
      return type.varName ?? "T";
    case "array":
      return `${typeName(type.component ?? { sort: "int" }, ctx)}[]`;
    case "object": {
      const base = objectName(type.internalName ?? "java/lang/Object", ctx);
      if (type.typeArgs && type.typeArgs.length > 0) {
        return `${base}<${type.typeArgs.map((arg) => typeName(arg, ctx)).join(", ")}>`;
      }
      return base;
    }
  }
}

function simpleClassName(internalName: string): string {
  const slash = internalName.lastIndexOf("/");
  return slash >= 0 ? internalName.slice(slash + 1) : internalName;
}

function packageName(internalName: string): string {
  const slash = internalName.lastIndexOf("/");
  return slash >= 0 ? internalName.slice(0, slash).replace(/\//g, ".") : "";
}

function accessModifier(flags: number): string | null {
  if (hasFlag(flags, ACC_PUBLIC)) return "public";
  if (hasFlag(flags, ACC_PROTECTED)) return "protected";
  if (hasFlag(flags, ACC_PRIVATE)) return "private";
  return null;
}

const BINARY_PRECEDENCE: Record<string, number> = {
  "||": 3,
  "&&": 4,
  "|": 5,
  "^": 6,
  "&": 7,
  "==": 8,
  "!=": 8,
  "<": 9,
  ">": 9,
  "<=": 9,
  ">=": 9,
  "<<": 10,
  ">>": 10,
  ">>>": 10,
  "+": 11,
  "-": 11,
  "*": 12,
  "/": 12,
  "%": 12,
};

const PREC_UNARY = 13;
const PREC_POSTFIX = 14;

function needsParens(parent: number, own: number): boolean {
  return own < parent;
}

function exprToJava(expr: Expr, ctx: Ctx, parent = 0, specialNames?: Map<string, string>): string {
  switch (expr.k) {
    case "literal":
      return expr.text;
    case "name": {
      const special = specialNames?.get(expr.name);
      return special ?? expr.name;
    }
    case "field": {
      const target = expr.target ? exprToJava(expr.target, ctx, PREC_POSTFIX, specialNames) : objectName(expr.owner, ctx);
      return `${target}.${expr.name}`;
    }
    case "array":
      return `${exprToJava(expr.array, ctx, PREC_POSTFIX, specialNames)}[${exprToJava(expr.index, ctx, 0, specialNames)}]`;
    case "call": {
      const args = expr.args.map((arg) => exprToJava(arg, ctx, 0, specialNames)).join(", ");
      if (expr.name === "<init>" && expr.ctor) {
        return `${expr.ctor}(${args})`;
      }
      if (expr.target) {
        const target = exprToJava(expr.target, ctx, PREC_POSTFIX, specialNames);
        return `${target}.${expr.name}(${args})`;
      }
      return `${objectName(expr.owner, ctx)}.${expr.name}(${args})`;
    }
    case "new":
      return `new ${typeName(expr.type, ctx)}(${expr.args.map((arg) => exprToJava(arg, ctx, 0, specialNames)).join(", ")})`;
    case "unary": {
      const operand = exprToJava(expr.expr, ctx, PREC_UNARY, specialNames);
      return `${expr.op}${operand}`;
    }
    case "binary": {
      const precedence = BINARY_PRECEDENCE[expr.op] ?? 11;
      const left = exprToJava(expr.left, ctx, precedence, specialNames);
      const right = exprToJava(expr.right, ctx, precedence + 1, specialNames);
      const text = `${left} ${expr.op} ${right}`;
      return needsParens(parent, precedence) ? `(${text})` : text;
    }
    case "cast":
      return `(${typeName(expr.type, ctx)}) ${exprToJava(expr.expr, ctx, PREC_UNARY, specialNames)}`;
    case "instanceof":
      return `${exprToJava(expr.expr, ctx, 9, specialNames)} instanceof ${typeName(expr.type, ctx)}`;
    case "arraylength":
      return `${exprToJava(expr.expr, ctx, PREC_POSTFIX, specialNames)}.length`;
    case "newarray": {
      let base = expr.type;
      for (let i = 0; i < expr.dims.length && base.sort === "array"; i++) {
        base = base.component ?? { sort: "int" };
      }
      const dims = expr.dims.map((dim) => `[${exprToJava(dim, ctx, 0, specialNames)}]`).join("");
      let trailing = "";
      let cursor = base;
      while (cursor.sort === "array") {
        trailing += "[]";
        cursor = cursor.component ?? { sort: "int" };
      }
      return `new ${typeName(cursor, ctx)}${dims}${trailing}`;
    }
    case "classliteral":
      return `${objectName(expr.internalName, ctx)}.class`;
    case "lambda": {
      const params =
        expr.params.length === 1
          ? expr.params[0].name
          : `(${expr.params.map((param) => `${typeName(param.type, ctx)} ${param.name}`).join(", ")})`;
      return `${params} -> ${exprToJava(expr.body, ctx, 0, specialNames)}`;
    }
    case "cmp": {
      const helper = expr.mode === "l" ? "Long.compare" : expr.mode === "f" ? "Float.compare" : "Double.compare";
      return `${helper}(${exprToJava(expr.left, ctx, 0, specialNames)}, ${exprToJava(expr.right, ctx, 0, specialNames)})`;
    }
    case "methodref":
      return `${objectName(expr.owner, ctx)}::${expr.name}`;
    case "unknown":
      return `/* unresolved: ${expr.note} */ ${defaultValue(expr.type)}`;
  }
}

function statementToJava(stmt: Stmt, ctx: Ctx, depth: number, specialNames?: Map<string, string>): string[] {
  const pad = INDENT.repeat(depth);
  const inner = (list: Stmt[], level: number): string[] => list.flatMap((item) => statementToJava(item, ctx, level, specialNames));
  const block = (list: Stmt[], level: number): string[] => {
    if (list.length === 0) return [`${INDENT.repeat(level)}{`, `${INDENT.repeat(level)}}`];
    return [`${INDENT.repeat(level)}{`, ...inner(list, level + 1), `${INDENT.repeat(level)}}`];
  };
  switch (stmt.k) {
    case "expr":
      return [`${pad}${exprToJava(stmt.expr, ctx, 0, specialNames)};`];
    case "assign":
      return [`${pad}${exprToJava(stmt.target, ctx, 0, specialNames)} = ${exprToJava(stmt.value, ctx, 0, specialNames)};`];
    case "increment": {
      const target = exprToJava(stmt.target, ctx, PREC_POSTFIX, specialNames);
      if (stmt.amount === 1) return [`${pad}${target}++;`];
      if (stmt.amount === -1) return [`${pad}${target}--;`];
      return [`${pad}${target} += ${stmt.amount};`];
    }
    case "if": {
      const lines = [`${pad}if (${exprToJava(stmt.cond, ctx, 0, specialNames)})`, ...block(stmt.then, depth)];
      if (stmt.else && stmt.else.length > 0) {
        lines.push(`${pad}else`);
        lines.push(...block(stmt.else, depth));
      }
      return lines;
    }
    case "while":
      return [`${pad}while (${exprToJava(stmt.cond, ctx, 0, specialNames)})`, ...block(stmt.body, depth)];
    case "do":
      return [`${pad}do`, ...block(stmt.body, depth), `${pad}while (${exprToJava(stmt.cond, ctx, 0, specialNames)});`];
    case "for": {
      const init = stmt.init.map((item) => statementToJava(item, ctx, 0, specialNames).join(" ").replace(/;$/, "")).join(", ");
      const cond = stmt.cond ? exprToJava(stmt.cond, ctx, 0, specialNames) : "";
      const update = stmt.update.map((item) => statementToJava(item, ctx, 0, specialNames).join(" ").replace(/;$/, "")).join(", ");
      return [`${pad}for (${init}; ${cond}; ${update})`, ...block(stmt.body, depth)];
    }
    case "switch": {
      const lines = [`${pad}switch (${exprToJava(stmt.selector, ctx, 0, specialNames)}) {`];
      for (const item of stmt.cases) {
        for (const key of item.keys) lines.push(`${pad}${INDENT}case ${key}:`);
        lines.push(`${pad}${INDENT}{`, ...inner(item.body, depth + 2), `${pad}${INDENT}}`);
      }
      if (stmt.defaultBody) {
        lines.push(`${pad}${INDENT}default:`);
        lines.push(`${pad}${INDENT}{`, ...inner(stmt.defaultBody, depth + 2), `${pad}${INDENT}}`);
      }
      lines.push(`${pad}}`);
      return lines;
    }
    case "try": {
      const lines = [`${pad}try`, ...block(stmt.body, depth)];
      for (const clause of stmt.catches) {
        lines.push(...catchToJava(clause, ctx, depth, specialNames));
      }
      return lines;
    }
    case "return":
      return [stmt.expr ? `${pad}return ${exprToJava(stmt.expr, ctx, 0, specialNames)};` : `${pad}return;`];
    case "throw":
      return [`${pad}throw ${exprToJava(stmt.expr, ctx, 0, specialNames)};`];
    case "break":
      return [`${pad}break;`];
    case "continue":
      return [`${pad}continue;`];
    case "synchronized":
      return [`${pad}synchronized (${exprToJava(stmt.lock, ctx, 0, specialNames)})`, ...block(stmt.body, depth)];
    case "comment":
      return [`${pad}// ${stmt.text}`];
    case "empty":
      return [`${pad};`];
  }
}

function catchToJava(clause: CatchClause, ctx: Ctx, depth: number, specialNames?: Map<string, string>): string[] {
  const pad = INDENT.repeat(depth);
  const type = clause.type ? typeName(clause.type, ctx) : "Throwable";
  const lines = [`${pad}catch (${type} ${clause.name})`, `${pad}{`];
  lines.push(...clause.body.flatMap((stmt) => statementToJava(stmt, ctx, depth + 1, specialNames)));
  lines.push(`${pad}}`);
  return lines;
}

function annotationTypeName(descriptor: string, ctx: Ctx): string {
  try {
    return typeName(parseFieldDescriptor(descriptor), ctx);
  } catch {
    return descriptor.replace(/^L|;$/g, "").replace(/\//g, ".");
  }
}

function renderAnnotationValue(value: AnnotationValue, ctx: Ctx): string {
  switch (value.kind) {
    case "primitive": {
      if (value.constName === "Z") return String(value.value);
      if (value.constName === "C") {
        const code = typeof value.value === "number" ? value.value : Number(value.value);
        return `'${Number.isFinite(code) && code >= 0x20 && code < 0x7f ? String.fromCharCode(code) : "\\u" + code.toString(16).padStart(4, "0")}'`;
      }
      if (value.constName === "J") return `${value.value}L`;
      if (value.constName === "F") return `${value.value}f`;
      if (value.constName === "D") return String(value.value);
      return String(value.value);
    }
    case "string":
      return escapeJavaString(String(value.value ?? ""));
    case "enum":
      return `${annotationTypeName(value.type ?? "", ctx)}.${value.name}`;
    case "class":
      return `${annotationTypeName(value.descriptor ?? "", ctx)}.class`;
    case "annotation":
      return value.annotation ? renderAnnotation(value.annotation, ctx) : "@/* missing */";
    case "array":
      return `{ ${(value.values ?? []).map((item) => renderAnnotationValue(item, ctx)).join(", ")} }`;
  }
}

function renderAnnotation(annotation: Annotation, ctx: Ctx): string {
  const name = annotationTypeName(annotation.type, ctx);
  if (annotation.values.length === 0) return `@${name}`;
  const single = annotation.values.length === 1 && annotation.values[0].name === "value";
  const body = annotation.values
    .map((item) => (single ? renderAnnotationValue(item.value, ctx) : `${item.name} = ${renderAnnotationValue(item.value, ctx)}`))
    .join(", ");
  return `@${name}(${body})`;
}

function typeParametersToJava(params: Array<{ name: string; classBound?: JavaType; interfaceBounds: JavaType[] }>, ctx: Ctx): string {
  if (params.length === 0) return "";
  const rendered = params.map((param) => {
    const bounds = [param.classBound, ...param.interfaceBounds].filter((bound): bound is JavaType => Boolean(bound));
    const filtered = bounds.filter((bound) => typeName(bound, ctx) !== "Object");
    return filtered.length > 0 ? `${param.name} extends ${filtered.map((bound) => typeName(bound, ctx)).join(" & ")}` : param.name;
  });
  return `<${rendered.join(", ")}>`;
}

function constantValueToJava(field: FieldInfo): string | null {
  if (!field.constantValue) return null;
  const value = field.constantValue.value;
  if (value === null) return "null";
  switch (field.constantValue.type) {
    case "Z":
      return value ? "true" : "false";
    case "C": {
      const code = typeof value === "number" ? value : Number(value);
      if (code >= 0x20 && code < 0x7f) {
        return `'${String.fromCharCode(code).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
      }
      return `'\\u${code.toString(16).padStart(4, "0")}'`;
    }
    case "J":
      return `${value}L`;
    case "F":
      return `${value}f`;
    case "D":
      return String(value);
    case "Ljava/lang/String;":
      return escapeJavaString(String(value));
    default:
      return String(value);
  }
}

function fieldToJava(field: FieldInfo, ctx: Ctx): string | null {
  const modifiers: string[] = [];
  const access = accessModifier(field.accessFlags);
  if (access) modifiers.push(access);
  if (hasFlag(field.accessFlags, ACC_STATIC)) modifiers.push("static");
  if (hasFlag(field.accessFlags, ACC_FINAL)) modifiers.push("final");
  if (hasFlag(field.accessFlags, ACC_VOLATILE)) modifiers.push("volatile");
  if (hasFlag(field.accessFlags, ACC_TRANSIENT)) modifiers.push("transient");
  const annotations = field.annotations.map((annotation) => renderAnnotation(annotation, ctx));
  const type = field.genericType ?? field.type;
  const initializer = constantValueToJava(field);
  const lines = [...annotations.map((annotation) => `${annotation}`)];
  lines.push(
    `${modifiers.join(" ")} ${typeName(type, ctx)} ${field.name}${initializer !== null ? ` = ${initializer}` : ""};`,
  );
  return lines.join("\n");
}

interface MethodOutcome {
  lines: string[];
  warnings: string[];
  status: "ok" | "partial" | "failed";
}

function bytecodeListing(code: CodeAttribute): string[] {
  let instructions: Instruction[];
  try {
    instructions = decodeBytecode(code.code);
  } catch {
    const hex = Array.from(code.code.slice(0, 96))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(" ");
    return [`Bytecode could not be decoded. First bytes: ${hex}`];
  }
  return instructions.map((instr) => {
    const parts: string[] = [`${instr.pc}:`, instr.mnemonic];
    if (instr.target !== undefined) parts.push(`-> ${instr.target}`);
    else if (instr.operand !== undefined) parts.push(String(instr.operand));
    if (instr.increment !== undefined) parts.push(String(instr.increment));
    return parts.join(" ");
  });
}

function replaceSuperCall(statements: Stmt[]): Stmt[] {
  return statements.filter((stmt) => {
    if (stmt.k === "expr" && stmt.expr.k === "call" && stmt.expr.ctor === "super") return false;
    return true;
  });
}


function recordMethodsBootstrap(
  file: ClassFile,
  method: MethodInfo,
): { className: string; name: string; arguments: number[] } | null {
  if (!method.code) return null;
  const calls = decodeBytecode(method.code.code).filter((instruction) => instruction.opcode === 0xba);
  if (calls.length !== 1) return null;
  const entry = file.constantPool.get(calls[0].operand ?? -1);
  if (entry.tag !== 18) return null;
  const bootstrap = file.bootstrapMethods[entry.bootstrapMethodIndex];
  if (!bootstrap) return null;
  const ref = file.constantPool.get(bootstrap.methodRef);
  const target =
    ref.tag === 15
      ? file.constantPool.methodHandle(bootstrap.methodRef).reference
      : file.constantPool.member(bootstrap.methodRef);
  return { className: target.className, name: target.name, arguments: bootstrap.arguments };
}

/**
 * A record already gets toString/hashCode/equals from the compiler. Bytecode
 * that only forwards to java/lang/runtime/ObjectMethods.bootstrap is that same
 * generated pair, so emitting a stub for it would be wrong.
 */
function isImplicitRecordMethod(file: ClassFile, method: MethodInfo): boolean {
  if (!file.recordComponents) return false;
  if (method.name !== "toString" && method.name !== "hashCode" && method.name !== "equals") return false;
  const bootstrap = recordMethodsBootstrap(file, method);
  return bootstrap?.className === "java/lang/runtime/ObjectMethods" && bootstrap.name === "bootstrap";
}

function methodToJava(method: MethodInfo, file: ClassFile, ctx: Ctx, isEnum: boolean, isRecord: boolean): MethodOutcome {
  const warnings: string[] = [];
  if (hasFlag(method.accessFlags, ACC_BRIDGE)) {
    return { lines: [], warnings: [], status: "ok" };
  }
  if (
    isEnum &&
    (method.name === "values" || method.name === "valueOf" || method.name === "$values") &&
    hasFlag(method.accessFlags, ACC_STATIC)
  ) {
    // Java regenerates values() and valueOf() for enums, and $values is a private helper.
    return { lines: [], warnings: [], status: "ok" };
  }

  const modifiers: string[] = [];
  const access = accessModifier(method.accessFlags);
  if (access) modifiers.push(access);
  if (hasFlag(method.accessFlags, ACC_STATIC)) modifiers.push("static");
  if (hasFlag(method.accessFlags, ACC_FINAL)) modifiers.push("final");
  if (hasFlag(method.accessFlags, ACC_ABSTRACT) && !hasFlag(method.accessFlags, ACC_INTERFACE)) modifiers.push("abstract");
  if (hasFlag(method.accessFlags, ACC_NATIVE)) modifiers.push("native");
  if (hasFlag(method.accessFlags, ACC_SYNCHRONIZED)) modifiers.push("synchronized");
  if (hasFlag(method.accessFlags, ACC_STRICT)) modifiers.push("strictfp");
  const annotations = method.annotations.map((annotation) => renderAnnotation(annotation, ctx));

  const isConstructor = method.name === "<init>";
  const generic = method.genericSignature as
    | { typeParameters: Array<{ name: string; classBound?: JavaType; interfaceBounds: JavaType[] }>; params: JavaType[]; returns: JavaType }
    | undefined;
  const typeParams = generic && Array.isArray(generic.typeParameters) ? generic.typeParameters : [];
  const paramTypes =
    generic && generic.params.length === method.parsedDescriptor.params.length ? generic.params : method.parsedDescriptor.params;
  const returnType = generic?.returns ?? method.parsedDescriptor.returns;

  let flow: ReturnType<MethodSimulator["run"]> | null = null;
  let structured: Stmt[] | null = null;
  let structError: string | null = null;
  if (method.code) {
    try {
      flow = new MethodSimulator(file, method).run();
      const structure = structureMethod(flow);
      structured = structure.statements;
      warnings.push(...flow.warnings, ...structure.warnings);
    } catch (error) {
      if (error instanceof FlowUnsupported) structError = error.message;
      else structError = error instanceof Error ? error.message : String(error);
    }
  }

  let dropLeading = isEnum && isConstructor ? 2 : 0;
  const parameterVars = flow ? flow.vars.parameterVars() : [];
  const allParamTypes = paramTypes;
  const allNames = paramTypes.map((_, index) => parameterVars[index]?.name ?? method.parameters[index]?.name ?? `arg${index}`);
  if (dropLeading > allParamTypes.length) dropLeading = 0;

  const specialNames = new Map<string, string>();
  if (dropLeading === 2) {
    specialNames.set(allNames[0], "name()");
    specialNames.set(allNames[1], "ordinal()");
  }

  const signatureParams = allParamTypes.slice(dropLeading);
  const signatureNames = allNames.slice(dropLeading);
  const paramText = signatureParams
    .map((type, index) => `${typeName(type, ctx)} ${signatureNames[index]}`)
    .join(", ");

  const throws = method.exceptions
    .filter((name) => name !== "java/lang/Exception" || method.exceptions.length === 1)
    .map((name) => objectName(name, ctx));
  const throwsText = throws.length > 0 ? ` throws ${throws.join(", ")}` : "";
  const typeParamText = typeParametersToJava(typeParams, ctx);
  const nameText = isConstructor ? simpleClassName(file.thisClass) : method.name;
  const returnText = isConstructor ? "" : `${typeName(returnType, ctx)} `;
  const header = `${modifiers.join(" ")}${modifiers.length ? " " : ""}${typeParamText ? `${typeParamText} ` : ""}${returnText}${nameText}(${paramText})${throwsText}`;

  const prefix = annotations.map((annotation) => annotation);
  const isAbstract = hasFlag(method.accessFlags, ACC_ABSTRACT) || hasFlag(method.accessFlags, ACC_NATIVE) || (!method.code && hasFlag(file.accessFlags, ACC_INTERFACE));

  if (isAbstract) {
    return { lines: [...prefix, `${header};`], warnings, status: "ok" };
  }
  if (!method.code) {
    warnings.push(`Method ${method.name}${method.descriptor} has no bytecode and was emitted as an empty body`);
    return { lines: [...prefix, header, "{", "}"], warnings, status: "partial" };
  }

  if (!structured || !flow) {
    const listing = bytecodeListing(method.code);
    const safeMessage = (structError ?? "unknown error").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const body = [
      `${INDENT}throw new UnsupportedOperationException("Decompilation failed: ${safeMessage}");`,
      `${INDENT}/*`,
      ...listing.map((line) => `${INDENT} * ${line}`),
      `${INDENT} */`,
    ];
    warnings.push(`Method ${method.name}${method.descriptor} could not be structured: ${structError ?? "unknown error"}`);
    return {
      lines: [...prefix, header, "{", ...body, "}"],
      warnings,
      status: "partial",
    };
  }

  let statements = structured;
  if (dropLeading === 2 || isRecord) statements = replaceSuperCall(statements);

  const declarations: string[] = [];
  for (const variable of flow.vars.vars) {
    if (variable.param) continue;
    if (variable.catchVar) continue;
    if (specialNames.has(variable.name)) continue;
    declarations.push(`${typeName(variable.type, ctx)} ${variable.name} = ${defaultValue(variable.type)};`);
  }

  const bodyLines: string[] = [];
  if (declarations.length > 0) {
    for (const declaration of declarations) bodyLines.push(`${INDENT}${declaration}`);
    bodyLines.push("");
  }
  bodyLines.push(...statements.flatMap((stmt) => statementToJava(stmt, ctx, 1, specialNames)));

  if (!isRecord && isConstructor && dropLeading === 0 && !statements.some((stmt) => stmt.k === "expr" && stmt.expr.k === "call" && stmt.expr.ctor)) {
    bodyLines.unshift(`${INDENT}super();`);
  }

  const outcomeLines = [...prefix, header, "{", ...bodyLines, "}"];
  const status = warnings.length > 0 ? "partial" : "ok";
  return { lines: outcomeLines, warnings, status };
}

function enumConstantNames(file: ClassFile): string[] {
  return file.fields.filter((field) => hasFlag(field.accessFlags, ACC_ENUM) && hasFlag(field.accessFlags, ACC_STATIC)).map((field) => field.name);
}

function enumConstantArguments(file: ClassFile, ctx: Ctx, warnings: string[]): Map<string, string> {
  const result = new Map<string, string>();
  const clinit = file.methods.find((method) => method.name === "<clinit>" && method.code);
  if (!clinit) return result;
  const constants = new Set(enumConstantNames(file));
  try {
    const flow = new MethodSimulator(file, clinit).run();
    const statements = structureMethod(flow).statements;
    let pendingArgs: Expr[] | null = null;
    for (const stmt of statements) {
      if (
        stmt.k === "expr" &&
        stmt.expr.k === "call" &&
        stmt.expr.name === "<init>" &&
        stmt.expr.owner === file.thisClass
      ) {
        pendingArgs = stmt.expr.args.slice(2);
        continue;
      }
      if (stmt.k !== "assign" || stmt.target.k !== "field" || !stmt.target.static) continue;
      if (stmt.target.owner !== file.thisClass || !constants.has(stmt.target.name)) continue;
      const args = pendingArgs ?? (stmt.value.k === "new" ? stmt.value.args.slice(2) : []);
      result.set(stmt.target.name, args.map((arg) => exprToJava(arg, ctx)).join(", "));
      pendingArgs = null;
    }
    const otherStaticAssignments = statements.some(
      (stmt) =>
        stmt.k === "assign" &&
        stmt.target.k === "field" &&
        stmt.target.static &&
        stmt.target.owner === file.thisClass &&
        stmt.target.name !== "$VALUES" &&
        !constants.has(stmt.target.name),
    );
    if (otherStaticAssignments) {
      warnings.push("Some enum static field initializers were not reproduced; review the static state manually");
    }
  } catch (error) {
    warnings.push(`Enum constant arguments could not be recovered: ${error instanceof Error ? error.message : String(error)}`);
  }
  return result;
}

function recordComponentsToJava(components: RecordComponent[], ctx: Ctx): string {
  return components
    .map((component) => {
      let type = component.type;
      if (component.signature) {
        const parsed = parseFieldSignature(component.signature);
        if (parsed) type = parsed;
      }
      return `${typeName(type, ctx)} ${component.name}`;
    })
    .join(", ");
}

export function emitClass(file: ClassFile, options: EmitOptions): EmitResult {
  const ctx: Ctx = { knownClasses: options.knownClasses, thisClass: file.thisClass };
  const warnings: string[] = [];
  const pkg = packageName(file.thisClass);
  const simple = simpleClassName(file.thisClass);

  if (file.isModule) {
    return {
      source: `// ${simple} is a module descriptor and has no Java source form\n`,
      warnings: ["Module descriptors are not decompiled into Java source"],
      status: "failed",
      methodsDecompiled: 0,
      methodsFailed: 0,
      bytecodeFallbacks: 0,
    };
  }

  const isEnum = hasFlag(file.accessFlags, ACC_ENUM) && file.superClass === "java/lang/Enum";
  const isInterface = hasFlag(file.accessFlags, ACC_INTERFACE) && !hasFlag(file.accessFlags, ACC_ANNOTATION);
  const isAnnotation = hasFlag(file.accessFlags, ACC_ANNOTATION);
  const isRecord = file.recordComponents !== null;

  const classModifiers: string[] = [];
  const classAccess = accessModifier(file.accessFlags);
  if (classAccess) classModifiers.push(classAccess);
  if (!isEnum && !isInterface && !isAnnotation) {
    if (hasFlag(file.accessFlags, ACC_FINAL)) classModifiers.push("final");
    if (hasFlag(file.accessFlags, ACC_ABSTRACT)) classModifiers.push("abstract");
  }
  if (hasFlag(file.accessFlags, ACC_STRICT)) classModifiers.push("strictfp");
  if (file.permittedSubclasses.length > 0) classModifiers.push("sealed");

  const typeParams = typeParametersToJava(file.typeParameters, ctx);
  const classAnnotations = file.annotations.map((annotation) => renderAnnotation(annotation, ctx));

  const enumConstants = isEnum ? enumConstantNames(file) : [];
  const enumArgs = isEnum ? enumConstantArguments(file, ctx, warnings) : new Map<string, string>();
  const recordComponents = file.recordComponents ?? [];
  const componentNames = new Set(recordComponents.map((component) => component.name));
  const classSignature = file.signature ? parseClassSignature(file.signature) : null;
  const interfaceTypes =
    classSignature && classSignature.interfaces.length > 0
      ? classSignature.interfaces
      : file.interfaces.map((name): JavaType => ({ sort: "object", internalName: name }));
  const superType = classSignature?.superClass ?? (file.superClass ? ({ sort: "object", internalName: file.superClass } as JavaType) : null);
  const interfaceList = interfaceTypes.map((type) => typeName(type, ctx));

  let declaration: string;
  if (isAnnotation) {
    declaration = `${classModifiers.join(" ")} @interface ${simple}`;
  } else if (isInterface) {
    declaration = `${classModifiers.join(" ")} interface ${simple}${typeParams ? typeParams : ""}${interfaceList.length ? ` extends ${interfaceList.join(", ")}` : ""}`;
  } else if (isEnum) {
    declaration = `${classModifiers.join(" ")} enum ${simple}${interfaceList.length ? ` implements ${interfaceList.join(", ")}` : ""}`;
  } else if (isRecord) {
    declaration = `${classModifiers.join(" ")} record ${simple}${typeParams ? typeParams : ""}(${recordComponentsToJava(recordComponents, ctx)})${interfaceList.length ? ` implements ${interfaceList.join(", ")}` : ""}`;
  } else {
    const extendsText =
      superType && superType.internalName !== "java/lang/Object" ? ` extends ${typeName(superType, ctx)}` : "";
    const implementsText = interfaceList.length ? ` implements ${interfaceList.join(", ")}` : "";
    declaration = `${classModifiers.join(" ")} class ${simple}${typeParams ? `${typeParams}` : ""}${extendsText}${implementsText}`;
  }

  const permitted =
    file.permittedSubclasses.length > 0
      ? ` permits ${file.permittedSubclasses.map((name) => objectName(name, ctx)).join(", ")}`
      : "";
  const header = `${declaration}${permitted}`;

  const body: string[] = [];

  const fieldLines: string[] = [];
  for (const field of file.fields) {
    if (isEnum && hasFlag(field.accessFlags, ACC_ENUM)) continue;
    if (isRecord && componentNames.has(field.name)) continue;
    if (isEnum && field.name === "$VALUES") continue;
    const rendered = fieldToJava(field, ctx);
    if (rendered) fieldLines.push(rendered);
  }

  if (isEnum) {
    if (enumConstants.length > 0) {
      const rendered = enumConstants.map((name) => (enumArgs.has(name) ? `${name}(${enumArgs.get(name)})` : name));
      body.push(`${INDENT}${rendered.join(", ")};`);
    } else if (fieldLines.length > 0) {
      body.push(`${INDENT};`);
    }
  }
  for (const field of fieldLines) {
    body.push(
      ...field.split("\n").map((line) => `${INDENT}${line}`),
    );
  }

  let methodsDecompiled = 0;
  let methodsFailed = 0;
  let bytecodeFallbacks = 0;

  for (const method of file.methods) {
    if (method.name === "<clinit>" && isEnum) continue;
    if (isRecord && isImplicitRecordMethod(file, method)) continue;
    const outcome = methodToJava(method, file, ctx, isEnum, isRecord);
    warnings.push(...outcome.warnings);
    if (outcome.lines.length === 0) continue;
    if (outcome.status === "failed") methodsFailed++;
    else methodsDecompiled++;
    if (outcome.status === "partial" && outcome.lines.some((line) => line.includes("UnsupportedOperationException"))) {
      bytecodeFallbacks++;
    }
    if (body.length > 0) body.push("");
    body.push(...outcome.lines.map((line) => (line === "" ? "" : `${INDENT}${line}`)));
  }

  const out: string[] = [];
  out.push(`// Decompiled by JarDecompiler (built-in engine)`);
  out.push(`// Original class: ${file.thisClass.replace(/\//g, ".")} (Java ${file.javaVersion})`);
  if (warnings.length > 0) {
    out.push("//");
    for (const warning of [...new Set(warnings)].slice(0, 20)) {
      out.push(`// Warning: ${warning}`);
    }
  }
  if (pkg) {
    out.push(`package ${pkg};`);
    out.push("");
  }
  for (const annotation of classAnnotations) out.push(annotation);
  out.push(header + " {");
  out.push(...body.map((line) => (line === "" ? "" : line)));
  out.push("}");
  out.push("");

  const uniqueWarnings = [...new Set(warnings)];
  const status: EmitResult["status"] =
    methodsFailed > 0 && methodsDecompiled === 0 && bytecodeFallbacks === 0
      ? "failed"
      : uniqueWarnings.length > 0 || bytecodeFallbacks > 0
        ? "partial"
        : "ok";

  return {
    source: out.join("\n"),
    warnings: uniqueWarnings,
    status,
    methodsDecompiled,
    methodsFailed,
    bytecodeFallbacks,
  };
}

export type { LocalVar };
