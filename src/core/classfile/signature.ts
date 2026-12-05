import type { JavaType } from "./types";
import { parseFieldDescriptorAt } from "./types";

export interface TypeParameter {
  name: string;
  classBound?: JavaType;
  interfaceBounds: JavaType[];
}

export interface ClassSignature {
  typeParameters: TypeParameter[];
  superClass: JavaType;
  interfaces: JavaType[];
}

export interface MethodSignature {
  typeParameters: TypeParameter[];
  params: JavaType[];
  returns: JavaType;
  throws: JavaType[];
}

class SignatureCursor {
  pos = 0;
  constructor(readonly text: string) {}

  peek(): string {
    return this.text[this.pos] ?? "";
  }

  take(expected?: string): string {
    const ch = this.text[this.pos++];
    if (ch === undefined) throw new Error("Unexpected end of signature");
    if (expected && ch !== expected) {
      throw new Error(`Expected "${expected}" at ${this.pos - 1} in signature ${this.text}`);
    }
    return ch;
  }

  eof(): boolean {
    return this.pos >= this.text.length;
  }

  identifier(stopAt: string): string {
    const start = this.pos;
    while (this.pos < this.text.length && !stopAt.includes(this.text[this.pos])) this.pos++;
    return this.text.slice(start, this.pos);
  }
}

function parseTypeParameters(cur: SignatureCursor): TypeParameter[] {
  if (cur.peek() !== "<") return [];
  cur.take("<");
  const params: TypeParameter[] = [];
  while (cur.peek() !== ">") {
    const name = cur.identifier(":");
    cur.take(":");
    const param: TypeParameter = { name, interfaceBounds: [] };
    if (cur.peek() !== ":") param.classBound = parseType(cur);
    while (cur.peek() === ":") {
      cur.take(":");
      param.interfaceBounds.push(parseType(cur));
    }
    params.push(param);
  }
  cur.take(">");
  return params;
}

function parseTypeArguments(cur: SignatureCursor): JavaType[] {
  if (cur.peek() !== "<") return [];
  cur.take("<");
  const args: JavaType[] = [];
  while (cur.peek() !== ">") {
    const ch = cur.peek();
    if (ch === "*") {
      cur.take("*");
      args.push({ sort: "typevar", varName: "?", wildcard: "any" });
    } else if (ch === "+" || ch === "-") {
      cur.take();
      const bound = parseType(cur);
      args.push({ ...bound, wildcard: ch === "+" ? "extends" : "super" });
    } else {
      args.push(parseType(cur));
    }
  }
  cur.take(">");
  return args;
}

function parseClassType(cur: SignatureCursor): JavaType {
  cur.take("L");
  let name = "";
  let typeArgs: JavaType[] | undefined;
  while (true) {
    name += cur.identifier("</.;");
    if (cur.peek() === "<") {
      const args = parseTypeArguments(cur);
      if (!typeArgs) typeArgs = args;
    }
    const next = cur.peek();
    if (next === ".") {
      cur.take(".");
      name += "$";
      continue;
    }
    if (next === "/") {
      cur.take("/");
      name += "/";
      continue;
    }
    if (next === ";") {
      cur.take(";");
      break;
    }
    if (next === "") throw new Error("Unterminated class type signature");
    throw new Error(`Malformed class type signature near "${cur.text.slice(cur.pos, cur.pos + 12)}"`);
  }
  return { sort: "object", internalName: name, typeArgs };
}

export function parseType(cur: SignatureCursor): JavaType {
  const ch = cur.peek();
  if ("BCDFIJSZV".includes(ch)) {
    cur.take();
    switch (ch) {
      case "B":
        return { sort: "byte" };
      case "C":
        return { sort: "char" };
      case "D":
        return { sort: "double" };
      case "F":
        return { sort: "float" };
      case "I":
        return { sort: "int" };
      case "J":
        return { sort: "long" };
      case "S":
        return { sort: "short" };
      case "Z":
        return { sort: "boolean" };
      default:
        return { sort: "void" };
    }
  }
  if (ch === "L") {
    const parsed = parseClassType(cur);
    return parsed;
  }
  if (ch === "T") {
    cur.take("T");
    const name = cur.identifier(";");
    cur.take(";");
    return { sort: "typevar", varName: name };
  }
  if (ch === "[") {
    cur.take("[");
    return { sort: "array", component: parseType(cur) };
  }
  throw new Error(`Unknown signature type "${ch}" at ${cur.pos} in ${cur.text}`);
}

export function parseFieldSignature(text: string): JavaType | null {
  try {
    const cur = new SignatureCursor(text);
    const type = parseType(cur);
    return cur.eof() ? type : null;
  } catch {
    return null;
  }
}

export function parseMethodSignature(text: string): MethodSignature | null {
  try {
    const cur = new SignatureCursor(text);
    const typeParameters = parseTypeParameters(cur);
    cur.take("(");
    const params: JavaType[] = [];
    while (cur.peek() !== ")") params.push(parseType(cur));
    cur.take(")");
    const returns = parseType(cur);
    const throws: JavaType[] = [];
    while (!cur.eof() && cur.peek() === "^") {
      cur.take("^");
      throws.push(parseType(cur));
    }
    if (!cur.eof()) return null;
    return { typeParameters, params, returns, throws };
  } catch {
    return null;
  }
}

export function parseClassSignature(text: string): ClassSignature | null {
  try {
    const cur = new SignatureCursor(text);
    const typeParameters = parseTypeParameters(cur);
    const superClass = parseType(cur);
    const interfaces: JavaType[] = [];
    while (!cur.eof()) interfaces.push(parseType(cur));
    return { typeParameters, superClass, interfaces };
  } catch {
    return null;
  }
}

export function collectNamedTypes(type: JavaType, out: Set<string>): void {
  if (type.sort === "object" && type.internalName) out.add(type.internalName);
  if (type.sort === "array" && type.component) collectNamedTypes(type.component, out);
  for (const arg of type.typeArgs ?? []) collectNamedTypes(arg, out);
}

export function typesFromDescriptor(desc: string, out: Set<string>): void {
  let pos = desc.startsWith("(") ? 1 : 0;
  while (pos < desc.length && desc[pos] !== ")") {
    const parsed = parseFieldDescriptorAt(desc, pos);
    collectNamedTypes(parsed.type, out);
    pos = parsed.next;
  }
}
