import type { JavaType } from "../classfile/types";

export type BinaryOp =
  | "+"
  | "-"
  | "*"
  | "/"
  | "%"
  | "<<"
  | ">>"
  | ">>>"
  | "&"
  | "|"
  | "^"
  | "=="
  | "!="
  | "<"
  | ">"
  | "<="
  | ">="
  | "&&"
  | "||";

export type Expr =
  | { k: "literal"; text: string; type: JavaType }
  | { k: "name"; name: string; type: JavaType }
  | { k: "field"; target: Expr | null; owner: string; name: string; type: JavaType; static: boolean }
  | { k: "array"; array: Expr; index: Expr; type: JavaType }
  | {
      k: "call";
      target: Expr | null;
      owner: string;
      name: string;
      descriptor: string;
      args: Expr[];
      type: JavaType;
      callKind: "virtual" | "special" | "static" | "interface";
      ctor?: "super" | "this";
    }
  | { k: "new"; internalName: string; args: Expr[]; type: JavaType; outer: Expr | null }
  | { k: "unary"; op: "!" | "-" | "~" | "+"; expr: Expr; type: JavaType }
  | { k: "binary"; op: BinaryOp; left: Expr; right: Expr; type: JavaType }
  | { k: "cast"; expr: Expr; type: JavaType }
  | { k: "instanceof"; expr: Expr; type: JavaType }
  | { k: "arraylength"; expr: Expr; type: JavaType }
  | { k: "newarray"; type: JavaType; dims: Expr[] }
  | { k: "classliteral"; internalName: string; type: JavaType }
  | { k: "lambda"; params: Array<{ name: string; type: JavaType }>; body: Expr; type: JavaType }
  | { k: "cmp"; left: Expr; right: Expr; type: JavaType; mode: "l" | "f" | "d"; nanResult: boolean }
  | { k: "methodref"; owner: string; name: string; isStatic: boolean; type: JavaType }
  | { k: "unknown"; note: string; type: JavaType };

export interface CatchClause {
  type: JavaType | null;
  name: string;
  body: Stmt[];
}

export type Stmt =
  | { k: "expr"; expr: Expr }
  | { k: "assign"; target: Expr; value: Expr }
  | { k: "increment"; target: Expr; amount: number }
  | { k: "if"; cond: Expr; then: Stmt[]; else: Stmt[] | null }
  | { k: "while"; cond: Expr; body: Stmt[]; label?: string }
  | { k: "do"; cond: Expr; body: Stmt[] }
  | { k: "for"; init: Stmt[]; cond: Expr | null; update: Stmt[]; body: Stmt[] }
  | {
      k: "switch";
      selector: Expr;
      cases: Array<{ keys: number[]; body: Stmt[] }>;
      defaultBody: Stmt[] | null;
    }
  | { k: "try"; body: Stmt[]; catches: CatchClause[] }
  | { k: "return"; expr?: Expr }
  | { k: "throw"; expr: Expr }
  | { k: "break" }
  | { k: "continue" }
  | { k: "synchronized"; lock: Expr; body: Stmt[] }
  | { k: "comment"; text: string }
  | { k: "empty" };

export function hasSideEffects(expr: Expr): boolean {
  switch (expr.k) {
    case "call":
    case "new":
      return true;
    case "field":
      return expr.target ? hasSideEffects(expr.target) : false;
    case "array":
      return hasSideEffects(expr.array) || hasSideEffects(expr.index);
    case "binary":
      return hasSideEffects(expr.left) || hasSideEffects(expr.right);
    case "unary":
    case "cast":
    case "instanceof":
    case "arraylength":
      return hasSideEffects(expr.expr);
    case "newarray":
      return expr.dims.some(hasSideEffects);
    case "lambda":
      return false;
    case "cmp":
      return hasSideEffects(expr.left) || hasSideEffects(expr.right);
    default:
      return false;
  }
}

export function negateExpr(expr: Expr): Expr {
  if (expr.k === "unary" && expr.op === "!") return expr.expr;
  if (expr.k === "binary") {
    const invert: Partial<Record<BinaryOp, BinaryOp>> = {
      "==": "!=",
      "!=": "==",
      "<": ">=",
      ">=": "<",
      ">": "<=",
      "<=": ">",
    };
    const inverted = invert[expr.op];
    if (inverted) return { ...expr, op: inverted };
  }
  return { k: "unary", op: "!", expr, type: { sort: "boolean" } };
}
