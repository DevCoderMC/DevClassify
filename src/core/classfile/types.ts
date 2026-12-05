export type PrimitiveSort =
  | "byte"
  | "char"
  | "double"
  | "float"
  | "int"
  | "long"
  | "short"
  | "boolean";

export type TypeSort = PrimitiveSort | "void" | "object" | "array" | "typevar";

export interface JavaType {
  sort: TypeSort;
  /** Internal name for object types, e.g. java/lang/String */
  internalName?: string;
  component?: JavaType;
  /** Type variable name when sort === "typevar" */
  varName?: string;
  typeArgs?: JavaType[];
  wildcard?: "extends" | "super" | "any";
}

export interface MethodDescriptor {
  params: JavaType[];
  returns: JavaType;
}

export const OBJECT: JavaType = { sort: "object", internalName: "java/lang/Object" };
export const INT: JavaType = { sort: "int" };
export const BOOLEAN: JavaType = { sort: "boolean" };
export const VOID: JavaType = { sort: "void" };
export const NULL: JavaType = { sort: "object", internalName: "null" };

export function isPrimitive(t: JavaType): boolean {
  return t.sort !== "object" && t.sort !== "array" && t.sort !== "typevar" && t.sort !== "void";
}

export function isReference(t: JavaType): boolean {
  return t.sort === "object" || t.sort === "array" || t.sort === "typevar";
}

export function slotCount(t: JavaType): number {
  return t.sort === "long" || t.sort === "double" ? 2 : 1;
}

export function defaultTypeName(t: JavaType): string {
  switch (t.sort) {
    case "boolean":
      return "boolean";
    case "byte":
      return "byte";
    case "char":
      return "char";
    case "short":
      return "short";
    case "int":
      return "int";
    case "long":
      return "long";
    case "float":
      return "float";
    case "double":
      return "double";
    case "void":
      return "void";
    case "typevar":
      return t.varName ?? "T";
    case "array":
      return `${defaultTypeName(t.component ?? OBJECT)}[]`;
    case "object":
      return (t.internalName ?? "java/lang/Object").replace(/\//g, ".");
  }
}

export function defaultValue(t: JavaType): string {
  switch (t.sort) {
    case "boolean":
      return "false";
    case "char":
      return "'\\0'";
    case "long":
      return "0L";
    case "float":
      return "0.0f";
    case "double":
      return "0.0d";
    case "byte":
    case "short":
    case "int":
      return "0";
    default:
      return "null";
  }
}

export function descriptorToJava(desc: string): string {
  const { returns } = parseMethodDescriptor(desc);
  return defaultTypeName(returns);
}

export function parseFieldDescriptor(desc: string): JavaType {
  let pos = 0;
  const parse = (): JavaType => {
    const ch = desc[pos++];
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
      case "V":
        return { sort: "void" };
      case "[":
        return { sort: "array", component: parse() };
      case "L": {
        const end = desc.indexOf(";", pos);
        const internalName = desc.slice(pos, end);
        pos = end + 1;
        return { sort: "object", internalName };
      }
      default:
        throw new Error(`Invalid descriptor "${desc}" at position ${pos - 1}`);
    }
  };
  return parse();
}

export function parseMethodDescriptor(desc: string): MethodDescriptor {
  let pos = 0;
  if (desc[pos++] !== "(") throw new Error(`Invalid method descriptor "${desc}"`);
  const params: JavaType[] = [];
  while (desc[pos] !== ")") {
    if (pos >= desc.length) throw new Error(`Unterminated method descriptor "${desc}"`);
    params.push(parseFieldDescriptorAt(desc, pos).type);
    pos = parseFieldDescriptorAt(desc, pos).next;
  }
  pos++;
  let returns: JavaType;
  if (desc[pos] === "V") {
    returns = { sort: "void" };
    pos++;
  } else {
    const parsed = parseFieldDescriptorAt(desc, pos);
    returns = parsed.type;
    pos = parsed.next;
  }
  if (pos !== desc.length) throw new Error(`Trailing characters in descriptor "${desc}"`);
  return { params, returns };
}

export function parseFieldDescriptorAt(desc: string, start: number): { type: JavaType; next: number } {
  let pos = start;
  const dimensionStart = pos;
  while (desc[pos] === "[") pos++;
  const dims = pos - dimensionStart;
  let base: JavaType;
  const ch = desc[pos++];
  switch (ch) {
    case "B":
      base = { sort: "byte" };
      break;
    case "C":
      base = { sort: "char" };
      break;
    case "D":
      base = { sort: "double" };
      break;
    case "F":
      base = { sort: "float" };
      break;
    case "I":
      base = { sort: "int" };
      break;
    case "J":
      base = { sort: "long" };
      break;
    case "S":
      base = { sort: "short" };
      break;
    case "Z":
      base = { sort: "boolean" };
      break;
    case "V":
      base = { sort: "void" };
      break;
    case "L": {
      const end = desc.indexOf(";", pos);
      if (end < 0) throw new Error(`Unterminated object type in "${desc}"`);
      base = { sort: "object", internalName: desc.slice(pos, end) };
      pos = end + 1;
      break;
    }
    default:
      throw new Error(`Invalid descriptor "${desc}" at position ${pos - 1}`);
  }
  let type = base;
  for (let d = 0; d < dims; d++) type = { sort: "array", component: type };
  return { type, next: pos };
}

export function internalToSource(name: string): string {
  return name.replace(/\//g, ".");
}

export function simpleName(name: string): string {
  const cleaned = name.replace(/\[\]/g, "");
  const dot = cleaned.lastIndexOf(".");
  return dot >= 0 ? cleaned.slice(dot + 1) : cleaned;
}

export function packageOf(internalName: string): string {
  const slash = internalName.lastIndexOf("/");
  return slash >= 0 ? internalName.slice(0, slash).replace(/\//g, ".") : "";
}
