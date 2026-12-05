import type { Expr, Stmt } from "./ast";
import { negateExpr } from "./ast";
import type { BasicBlock, MethodFlow } from "./simulator";
import { FlowUnsupported } from "./simulator";

const EXIT = -1;

interface LoopInfo {
  header: number;
  body: Set<number>;
  latches: Set<number>;
  continuation: number | null;
  kind: "while" | "do" | "infinite";
}

interface TryRegion {
  start: number;
  end: number;
  handlers: Array<{ handler: number; type: string | null }>;
}

interface StructureResult {
  statements: Stmt[];
  warnings: string[];
}

function endsAbruptly(statements: Stmt[]): boolean {
  const last = statements[statements.length - 1];
  if (!last) return false;
  if (last.k === "return" || last.k === "throw" || last.k === "break" || last.k === "continue") return true;
  if (last.k === "if" && last.else) {
    return endsAbruptly(last.then) && endsAbruptly(last.else);
  }
  return false;
}

export class Structurer {
  private readonly blocks: Map<number, BasicBlock>;
  private readonly dom = new Map<number, Set<number>>();
  private readonly pdom = new Map<number, Set<number>>();
  private readonly ipdom = new Map<number, number>();
  private readonly loops = new Map<number, LoopInfo>();
  private readonly tryRegions = new Map<number, TryRegion>();
  private readonly emitted = new Set<number>();
  private readonly warnings: string[] = [];
  private readonly successors = new Map<number, number[]>();
  private readonly predecessors = new Map<number, number[]>();
  private readonly reachable: number[] = [];

  constructor(private readonly flow: MethodFlow) {
    this.blocks = flow.byStart;
    for (const block of flow.blocks) {
      if (!block.reachable) continue;
      this.reachable.push(block.startPc);
      const succ: number[] = [];
      const terminal = block.terminal;
      if (terminal) {
        switch (terminal.kind) {
          case "branch":
            succ.push(terminal.target);
            if (terminal.fallthrough !== null) succ.push(terminal.fallthrough);
            break;
          case "goto":
            succ.push(terminal.target);
            break;
          case "switch":
            succ.push(...terminal.cases.map((c) => c.target), terminal.defaultTarget);
            break;
          case "return":
          case "throw":
            succ.push(EXIT);
            break;
          case "fallthrough":
            if (terminal.target !== null) succ.push(terminal.target);
            break;
          case "exit":
            break;
        }
      } else {
        succ.push(...block.successors);
      }
      this.successors.set(block.startPc, [...new Set(succ)]);
      if (succ.length === 0) this.successors.set(block.startPc, []);
    }
    for (const [from, targets] of this.successors) {
      for (const target of targets) {
        if (!this.predecessors.has(target)) this.predecessors.set(target, []);
        this.predecessors.get(target)!.push(from);
      }
    }
    this.computeDominators();
    this.computePostDominators();
    this.computeImmediatePostDominators();
    this.computeLoops();
    this.computeTryRegions();
  }

  private computeDominators(): void {
    const nodes = [...this.reachable, EXIT];
    const all = new Set(nodes);
    const entry = this.flow.entry.startPc;
    for (const node of nodes) this.dom.set(node, new Set(all));
    this.dom.set(entry, new Set([entry]));
    let changed = true;
    let guard = 0;
    while (changed && guard++ < nodes.length + 10) {
      changed = false;
      for (const node of nodes) {
        if (node === entry) continue;
        const preds = this.predecessors.get(node) ?? [];
        let next: Set<number>;
        if (preds.length === 0) {
          next = new Set([node]);
        } else {
          next = new Set(this.dom.get(preds[0]) ?? all);
          for (let i = 1; i < preds.length; i++) {
            const other = this.dom.get(preds[i]) ?? all;
            next = new Set([...next].filter((value) => other.has(value)));
          }
          next.add(node);
        }
        const previous = this.dom.get(node) ?? new Set();
        if (next.size !== previous.size || [...next].some((value) => !previous.has(value))) {
          this.dom.set(node, next);
          changed = true;
        }
      }
    }
  }

  private computePostDominators(): void {
    const nodes = [...this.reachable, EXIT];
    const all = new Set(nodes);
    for (const node of nodes) this.pdom.set(node, new Set(all));
    this.pdom.set(EXIT, new Set([EXIT]));
    let changed = true;
    let guard = 0;
    while (changed && guard++ < nodes.length + 10) {
      changed = false;
      for (const node of nodes) {
        if (node === EXIT) continue;
        const succs = this.successors.get(node) ?? [];
        let next: Set<number>;
        if (succs.length === 0) {
          next = new Set([node]);
        } else {
          next = new Set(this.pdom.get(succs[0]) ?? all);
          for (let i = 1; i < succs.length; i++) {
            const other = this.pdom.get(succs[i]) ?? all;
            next = new Set([...next].filter((value) => other.has(value)));
          }
          next.add(node);
        }
        const previous = this.pdom.get(node) ?? new Set();
        if (next.size !== previous.size || [...next].some((value) => !previous.has(value))) {
          this.pdom.set(node, next);
          changed = true;
        }
      }
    }
  }

  private computeImmediatePostDominators(): void {
    for (const node of this.reachable) {
      const candidates = [...(this.pdom.get(node) ?? [])].filter((value) => value !== node);
      let best: number | null = null;
      let bestSize = -1;
      for (const candidate of candidates) {
        const size = this.pdom.get(candidate)?.size ?? 0;
        if (size > bestSize) {
          best = candidate;
          bestSize = size;
        }
      }
      if (best !== null) this.ipdom.set(node, best);
    }
  }

  private computeLoops(): void {
    for (const block of this.reachable) {
      for (const target of this.successors.get(block) ?? []) {
        if (target === EXIT) continue;
        const dominated = this.dom.get(block)?.has(target) ?? false;
        if (!dominated) continue;
        if (!this.loops.has(target)) {
          this.loops.set(target, {
            header: target,
            body: new Set(),
            latches: new Set(),
            continuation: null,
            kind: "infinite",
          });
        }
        const loop = this.loops.get(target)!;
        loop.latches.add(block);
        loop.body.add(target);
        const work = [block];
        while (work.length > 0) {
          const node = work.pop()!;
          if (loop.body.has(node)) continue;
          loop.body.add(node);
          if (node === target) continue;
          for (const predecessor of this.predecessors.get(node) ?? []) {
            if (predecessor !== EXIT) work.push(predecessor);
          }
        }
      }
    }
    for (const loop of this.loops.values()) {
      const header = this.blocks.get(loop.header);
      if (!header) continue;
      const immediate = this.ipdom.get(loop.header) ?? EXIT;
      loop.continuation = immediate === EXIT ? null : loop.body.has(immediate) ? null : immediate;
    }
  }

  private computeTryRegions(): void {
    const grouped = new Map<string, TryRegion>();
    for (const entry of this.flow.exceptionTable) {
      const key = `${entry.startPc}:${entry.endPc}`;
      let region = grouped.get(key);
      if (!region) {
        region = { start: entry.startPc, end: entry.endPc, handlers: [] };
        grouped.set(key, region);
      }
      if (!region.handlers.some((h) => h.handler === entry.handlerPc)) {
        region.handlers.push({ handler: entry.handlerPc, type: entry.catchType });
      }
    }
    for (const region of grouped.values()) {
      const typedHandlers = region.handlers.filter((handler) => handler.type !== null);
      if (typedHandlers.length !== region.handlers.length) {
        this.warn(
          "A finally-like handler was folded into the inline code path; exceptions thrown inside the try body are covered only by the duplicated finally code",
        );
      }
      if (typedHandlers.length === 0) continue;
      region.handlers = typedHandlers;
      if (this.tryRegions.has(region.start)) {
        throw new FlowUnsupported(`Overlapping exception regions starting at pc ${region.start}`);
      }
      this.tryRegions.set(region.start, region);
    }
  }

  private warn(message: string): void {
    if (!this.warnings.includes(message)) this.warnings.push(message);
  }

  private breakTarget(loop: LoopInfo | null): number | null {
    return loop?.continuation ?? null;
  }

  private isInsideLoop(target: number, loop: LoopInfo | null): boolean {
    return Boolean(loop && loop.body.has(target));
  }

  private canRepeatExit(pc: number): boolean {
    const terminal = this.blocks.get(pc)?.terminal;
    return terminal?.kind === "return" || terminal?.kind === "throw";
  }

  private inlineTerminal(start: number): Stmt[] | null {
    const statements: Stmt[] = [];
    let current: number | null = start;
    const visited = new Set<number>();
    const markEmitted = (): void => {
      for (const pc of visited) this.emitted.add(pc);
    };
    while (current !== null) {
      if (visited.has(current)) return null;
      visited.add(current);
      const block = this.blocks.get(current);
      if (!block || !block.reachable || block.isHandler) return null;
      if (current !== start && this.emitted.has(current)) return null;
      statements.push(...block.statements);
      const terminal = block.terminal;
      if (!terminal) return null;
      if (terminal.kind === "return") {
        statements.push({ k: "return", expr: terminal.expr });
        markEmitted();
        return statements;
      }
      if (terminal.kind === "throw") {
        statements.push({ k: "throw", expr: terminal.expr });
        markEmitted();
        return statements;
      }
      if (terminal.kind === "goto") {
        current = terminal.target;
      } else if (terminal.kind === "fallthrough") {
        current = terminal.target;
      } else {
        return null;
      }
    }
    markEmitted();
    return statements;
  }

  private stopSet(base: Set<number>, follow: number | null): Set<number> {
    const result = new Set(base);
    if (follow !== null) result.add(follow);
    return result;
  }

  private withoutLoop<T>(header: number, body: () => T): T {
    const saved = this.loops.get(header);
    this.loops.delete(header);
    try {
      return body();
    } finally {
      if (saved) this.loops.set(header, saved);
    }
  }

  private withoutTry<T>(start: number, body: () => T): T {
    const saved = this.tryRegions.get(start);
    this.tryRegions.delete(start);
    try {
      return body();
    } finally {
      if (saved) this.tryRegions.set(start, saved);
    }
  }

  structure(): StructureResult {
    const entry = this.flow.entry.startPc;
    const normalReachable = this.normalReachableFrom(entry);
    const statements = this.structureRegion(entry, new Set(), null, false);
    for (const block of this.flow.blocks) {
      if (!block.reachable) continue;
      if (block.isHandler) continue;
      if (!normalReachable.has(block.startPc)) continue;
      if (!this.emitted.has(block.startPc)) {
        throw new FlowUnsupported(`Control flow could not be structured; block at pc ${block.startPc} was not reached`);
      }
    }
    return { statements, warnings: this.warnings };
  }

  private normalReachableFrom(entry: number): Set<number> {
    const seen = new Set<number>();
    const stack = [entry];
    while (stack.length > 0) {
      const pc = stack.pop()!;
      if (seen.has(pc)) continue;
      if (this.blocks.get(pc)?.isHandler) continue;
      seen.add(pc);
      for (const target of this.successors.get(pc) ?? []) {
        if (target !== EXIT && !seen.has(target)) stack.push(target);
      }
    }
    return seen;
  }

  private structureRegion(
    start: number | null,
    stop: Set<number>,
    loop: LoopInfo | null,
    allowStart: boolean,
  ): Stmt[] {
    const out: Stmt[] = [];
    let current = start;
    let first = true;
    let guard = 0;
    while (current !== null) {
      if (++guard > 20000) throw new FlowUnsupported("Control-flow structuring exceeded the safety limit");
      if (current === EXIT) break;
      if ((!first || !allowStart) && stop.has(current)) break;
      first = false;
      const block = this.blocks.get(current);
      if (!block) throw new FlowUnsupported(`Missing block at pc ${current}`);
      if (!block.reachable) break;
      const isStart = current === start;
      if (block.isHandler && !isStart && !stop.has(current)) {
        throw new FlowUnsupported(`Exception handler at pc ${current} was reached through normal control flow`);
      }
      if (this.emitted.has(current)) {
        if (this.canRepeatExit(current)) {
          const repeated = this.blocks.get(current)!;
          out.push(...repeated.statements);
          const terminal = repeated.terminal;
          if (terminal?.kind === "return") out.push({ k: "return", expr: terminal.expr });
          else if (terminal?.kind === "throw") out.push({ k: "throw", expr: terminal.expr });
          break;
        }
        throw new FlowUnsupported(`Control flow re-enters an already structured block at pc ${current}`);
      }

      const tryRegion = this.tryRegions.get(current);
      if (tryRegion && tryRegion.end > tryRegion.start) {
        const result = this.emitTryRegion(tryRegion, stop, loop);
        out.push(...result);
        current = tryRegion.end;
        continue;
      }

      const loopHere = this.loops.get(current);
      if (loopHere) {
        this.classifyLoop(loopHere);
        const result = this.emitLoop(loopHere, stop, loop);
        out.push(...result.statements);
        current = result.continuation;
        continue;
      }

      this.emitted.add(current);
      out.push(...block.statements);
      const terminal = block.terminal;
      if (!terminal) throw new FlowUnsupported(`Missing terminator for block ${current}`);

      if (terminal.kind === "return") {
        out.push({ k: "return", expr: terminal.expr });
        break;
      }
      if (terminal.kind === "throw") {
        out.push({ k: "throw", expr: terminal.expr });
        break;
      }
      if (terminal.kind === "exit") break;
      if (terminal.kind === "goto") {
        const target = terminal.target;
        if (loop && target === loop.header) {
          current = target;
          continue;
        }
        if (loop && target === this.breakTarget(loop)) {
          out.push({ k: "break" });
          break;
        }
        if (loop && !this.isInsideLoop(target, loop) && target !== this.breakTarget(loop)) {
          const inlined = this.inlineTerminal(target);
          if (inlined) {
            out.push(...inlined);
            break;
          }
          throw new FlowUnsupported(`Loop exit to pc ${target} could not be reconstructed`);
        }
        if (this.blocks.get(target)?.isHandler) {
          throw new FlowUnsupported(`Normal flow jumps into an exception handler at pc ${target}`);
        }
        current = target;
        continue;
      }
      if (terminal.kind === "fallthrough") {
        const target = terminal.target;
        if (target === null) break;
        if (loop && target === loop.header) {
          current = target;
          continue;
        }
        if (loop && target === this.breakTarget(loop)) {
          out.push({ k: "break" });
          break;
        }
        if (loop && !this.isInsideLoop(target, loop)) {
          const inlined = this.inlineTerminal(target);
          if (inlined) {
            out.push(...inlined);
            break;
          }
          throw new FlowUnsupported(`Loop exit to pc ${target} could not be reconstructed`);
        }
        current = target;
        continue;
      }
      if (terminal.kind === "branch") {
        this.emitBranch(terminal.cond, terminal.target, terminal.fallthrough, current, stop, loop, out);
        break;
      }
      if (terminal.kind === "switch") {
        this.emitSwitch(terminal, current, stop, loop, out);
        break;
      }
      throw new FlowUnsupported(`Unsupported control-flow terminator in block ${current}`);
    }
    return out;
  }

  private emitBranch(
    cond: Expr,
    target: number,
    fallthrough: number | null,
    current: number,
    stop: Set<number>,
    loop: LoopInfo | null,
    out: Stmt[],
  ): void {
    const header = loop?.header ?? null;
    const breakTarget = this.breakTarget(loop);

    if (header !== null && target === header) {
      if (fallthrough === null) {
        out.push({ k: "if", cond, then: [{ k: "continue" }], else: null });
        return;
      }
      if (fallthrough === breakTarget) {
        out.push({ k: "if", cond, then: [{ k: "continue" }], else: [{ k: "break" }] });
        return;
      }
      out.push({ k: "if", cond, then: [{ k: "continue" }], else: null });
      this.emitTail(fallthrough, stop, loop, out);
      return;
    }
    if (header !== null && fallthrough === header) {
      if (target === breakTarget) {
        out.push({ k: "if", cond: negateExpr(cond), then: [{ k: "continue" }], else: [{ k: "break" }] });
        return;
      }
      out.push({ k: "if", cond: negateExpr(cond), then: [{ k: "continue" }], else: null });
      this.emitTail(target, stop, loop, out);
      return;
    }

    if (loop && target === breakTarget) {
      out.push({ k: "if", cond, then: [{ k: "break" }], else: null });
      if (fallthrough !== null) this.emitTail(fallthrough, stop, loop, out);
      return;
    }
    if (loop && fallthrough === breakTarget) {
      out.push({ k: "if", cond: negateExpr(cond), then: [{ k: "break" }], else: null });
      this.emitTail(target, stop, loop, out);
      return;
    }

    if (loop && target !== breakTarget && !this.isInsideLoop(target, loop)) {
      const inlined = this.inlineTerminal(target);
      if (!inlined) throw new FlowUnsupported(`Conditional exit to pc ${target} could not be reconstructed`);
      out.push({ k: "if", cond, then: inlined, else: null });
      if (fallthrough !== null) this.emitTail(fallthrough, stop, loop, out);
      return;
    }
    if (loop && fallthrough !== null && fallthrough !== breakTarget && !this.isInsideLoop(fallthrough, loop)) {
      const inlined = this.inlineTerminal(fallthrough);
      if (!inlined) throw new FlowUnsupported(`Conditional exit to pc ${fallthrough} could not be reconstructed`);
      out.push({ k: "if", cond: negateExpr(cond), then: inlined, else: null });
      this.emitTail(target, stop, loop, out);
      return;
    }

    const follow = this.ipdom.get(current) ?? null;
    if (target === fallthrough) {
      if (fallthrough !== null) this.emitTail(fallthrough, stop, loop, out);
      return;
    }
    if (follow === target) {
      const elseBody = this.structureRegion(fallthrough, this.stopSet(stop, follow), loop, false);
      if (elseBody.length > 0) out.push({ k: "if", cond: negateExpr(cond), then: elseBody, else: null });
      if (follow !== null) this.emitTail(follow, stop, loop, out);
      return;
    }
    if (follow === fallthrough) {
      const thenBody = this.structureRegion(target, this.stopSet(stop, follow), loop, false);
      if (thenBody.length > 0) out.push({ k: "if", cond, then: thenBody, else: null });
      if (follow !== null) this.emitTail(follow, stop, loop, out);
      return;
    }
    if (follow === null) {
      const thenBody = this.structureRegion(target, new Set(stop), loop, false);
      const elseBody = fallthrough !== null ? this.structureRegion(fallthrough, new Set(stop), loop, false) : [];
      out.push({ k: "if", cond, then: thenBody, else: elseBody.length > 0 ? elseBody : null });
      return;
    }
    const thenBody = this.structureRegion(target, this.stopSet(stop, follow), loop, false);
    const elseBody =
      fallthrough !== null ? this.structureRegion(fallthrough, this.stopSet(stop, follow), loop, false) : [];
    out.push({ k: "if", cond, then: thenBody, else: elseBody.length > 0 ? elseBody : null });
    this.emitTail(follow, stop, loop, out);
  }

  private emitTail(target: number, stop: Set<number>, loop: LoopInfo | null, out: Stmt[]): void {
    if (stop.has(target) || target === EXIT) return;
    const tail = this.structureRegion(target, stop, loop, false);
    out.push(...tail);
  }

  private emitSwitch(
    terminal: Extract<BasicBlock["terminal"], { kind: "switch" }>,
    current: number,
    stop: Set<number>,
    loop: LoopInfo | null,
    out: Stmt[],
  ): void {
    const follow = this.ipdom.get(current) ?? null;
    const grouped = new Map<number, number[]>();
    for (const c of terminal.cases) {
      const keys = grouped.get(c.target) ?? [];
      keys.push(...c.keys);
      grouped.set(c.target, keys);
    }
    const caseStops = this.stopSet(stop, follow);
    if (loop) {
      caseStops.add(loop.header);
      if (loop.continuation !== null) caseStops.add(loop.continuation);
    }
    const cases: Array<{ keys: number[]; body: Stmt[] }> = [];
    for (const [target, keys] of grouped) {
      let body: Stmt[];
      if (loop && target === loop.continuation && loop.continuation !== null) {
        body = [];
      } else if (loop && target === loop.header) {
        body = [{ k: "continue" }];
      } else if (loop && !this.isInsideLoop(target, loop)) {
        const inlined = this.inlineTerminal(target);
        if (!inlined) throw new FlowUnsupported(`Switch case at pc ${target} leaves the loop unexpectedly`);
        body = inlined;
      } else {
        body = this.structureRegion(target, caseStops, loop, false);
      }
      if (body.length === 0 || !endsAbruptly(body)) {
        if (!(loop && target === loop.continuation)) body.push({ k: "break" });
      }
      cases.push({ keys, body });
    }
    let defaultBody: Stmt[] | null = null;
    if (terminal.defaultTarget !== follow) {
      if (loop && terminal.defaultTarget === loop.continuation) {
        defaultBody = null;
      } else if (loop && terminal.defaultTarget === loop.header) {
        defaultBody = [{ k: "continue" }];
      } else if (loop && !this.isInsideLoop(terminal.defaultTarget, loop)) {
        defaultBody = this.inlineTerminal(terminal.defaultTarget);
        if (!defaultBody) throw new FlowUnsupported("Switch default leaves the loop unexpectedly");
      } else {
        defaultBody = this.structureRegion(terminal.defaultTarget, caseStops, loop, false);
        if (defaultBody.length > 0 && !endsAbruptly(defaultBody)) defaultBody.push({ k: "break" });
      }
    }
    out.push({ k: "switch", selector: terminal.selector, cases, defaultBody });
    if (follow !== null && loop && follow === loop.continuation) {
      out.push({ k: "break" });
      return;
    }
    if (follow !== null && loop && follow === loop.header) return;
    if (follow !== null) this.emitTail(follow, stop, loop, out);
  }

  private classifyLoop(loop: LoopInfo): void {
    const header = this.blocks.get(loop.header);
    if (!header) return;
    const terminal = header.terminal;
    if (loop.latches.size === 1) {
      const latchPc = [...loop.latches][0];
      const latch = this.blocks.get(latchPc);
      const latchTerminal = latch?.terminal;
      if (latchTerminal && latchTerminal.kind === "branch") {
        if (latchTerminal.target === loop.header && latchTerminal.fallthrough !== null) {
          loop.kind = "do";
          loop.continuation = latchTerminal.fallthrough;
          return;
        }
        if (latchTerminal.fallthrough === loop.header && latchTerminal.target !== loop.header) {
          loop.kind = "do";
          loop.continuation = latchTerminal.target;
          return;
        }
      }
    }
    if (terminal?.kind === "branch") {
      const targetInside = this.isInsideLoop(terminal.target, loop);
      const fallthroughInside = terminal.fallthrough !== null && this.isInsideLoop(terminal.fallthrough, loop);
      if (targetInside !== fallthroughInside) {
        loop.kind = "while";
        const exit = targetInside ? terminal.fallthrough : terminal.target;
        if (exit !== null) loop.continuation = exit;
        return;
      }
    }
    loop.kind = "infinite";
  }

  private emitLoop(
    loop: LoopInfo,
    stop: Set<number>,
    outerLoop: LoopInfo | null,
  ): { statements: Stmt[]; continuation: number | null } {
    const header = this.blocks.get(loop.header);
    if (!header) throw new FlowUnsupported(`Missing loop header at pc ${loop.header}`);
    if (loop.kind === "do") {
      return this.emitDoLoop(loop, stop);
    }
    if (loop.kind === "while") {
      return this.emitWhileLoop(loop, stop);
    }
    return this.emitInfiniteLoop(loop, stop, outerLoop);
  }

  private emitWhileLoop(loop: LoopInfo, stop: Set<number>): { statements: Stmt[]; continuation: number | null } {
    const header = this.blocks.get(loop.header)!;
    const terminal = header.terminal;
    if (!terminal || terminal.kind !== "branch") throw new FlowUnsupported("While loop header has no condition");
    const targetInside = this.isInsideLoop(terminal.target, loop);
    const fallthrough = terminal.fallthrough;
    const bodyEntry = targetInside ? terminal.target : fallthrough;
    const exit = targetInside ? fallthrough : terminal.target;
    if (bodyEntry === null || exit === null) throw new FlowUnsupported("While loop has no exit");
    const stayCond = targetInside ? terminal.cond : negateExpr(terminal.cond);
    this.emitted.add(loop.header);
    const bodyStop = new Set(stop);
    bodyStop.add(loop.header);
    if (loop.continuation !== null) bodyStop.add(loop.continuation);
    const body: Stmt[] = [...header.statements];
    body.push(...this.structureRegion(bodyEntry, bodyStop, loop, false));
    const statements: Stmt[] = [];
    if (header.statements.length === 0) {
      statements.push({ k: "while", cond: stayCond, body });
    } else {
      statements.push({
        k: "while",
        cond: { k: "literal", text: "true", type: { sort: "boolean" } },
        body: [
          ...header.statements,
          { k: "if", cond: negateExpr(stayCond), then: [{ k: "break" }], else: null },
          ...body.slice(header.statements.length),
        ],
      });
    }
    return { statements, continuation: exit };
  }

  private emitDoLoop(loop: LoopInfo, stop: Set<number>): { statements: Stmt[]; continuation: number | null } {
    const header = this.blocks.get(loop.header)!;
    const latchPc = [...loop.latches][0];
    const latch = this.blocks.get(latchPc);
    if (!latch || !latch.terminal || latch.terminal.kind !== "branch") {
      throw new FlowUnsupported("Do-while loop latch has no condition");
    }
    const latchTerminal = latch.terminal;
    const cond = latchTerminal.target === loop.header ? latchTerminal.cond : negateExpr(latchTerminal.cond);
    const exit = latchTerminal.target === loop.header ? latchTerminal.fallthrough : latchTerminal.target;
    let body: Stmt[];
    if (latchPc === loop.header) {
      this.emitted.add(loop.header);
      body = [...header.statements];
    } else {
      const bodyStop = new Set<number>(stop);
      bodyStop.add(latchPc);
      body = this.withoutLoop(loop.header, () =>
        this.structureRegion(loop.header, bodyStop, loop, false),
      );
      this.emitted.add(latchPc);
      body.push(...latch.statements);
    }
    return {
      statements: [{ k: "do", cond, body }],
      continuation: exit ?? loop.continuation,
    };
  }

  private emitInfiniteLoop(
    loop: LoopInfo,
    stop: Set<number>,
    outerLoop: LoopInfo | null,
  ): { statements: Stmt[]; continuation: number | null } {
    const bodyStop = new Set(stop);
    bodyStop.add(loop.header);
    if (loop.continuation !== null) bodyStop.add(loop.continuation);
    const body: Stmt[] = [];
    body.push(
      ...this.withoutLoop(loop.header, () => this.structureRegion(loop.header, bodyStop, loop, true)),
    );
    const statements: Stmt[] = [
      {
        k: "while",
        cond: { k: "literal", text: "true", type: { sort: "boolean" } },
        body,
      },
    ];
    if (loop.continuation === null) {
      this.warn("An endless loop without a reachable exit was emitted as while (true)");
    }
    if (outerLoop && loop.continuation === outerLoop.header) {
      this.warn("A loop edge targeting the outer loop header was preserved as a break");
    }
    return { statements, continuation: loop.continuation };
  }

  private emitTryRegion(region: TryRegion, stop: Set<number>, loop: LoopInfo | null): Stmt[] {
    const bodyStop = new Set(stop);
    bodyStop.add(region.end);
    const body = this.withoutTry(region.start, () =>
      this.structureRegion(region.start, bodyStop, loop, false),
    );
    const catches = [];
    for (const handler of region.handlers) {
      const variable = this.flow.handlerVars.get(handler.handler);
      if (!variable) continue;
      const catchStop = new Set(stop);
      catchStop.add(region.end);
      const catchBody = this.structureRegion(handler.handler, catchStop, loop, false);
      catches.push({
        type: handler.type ? { sort: "object" as const, internalName: handler.type } : null,
        name: variable.name,
        body: catchBody,
      });
    }
    if (catches.length === 0) throw new FlowUnsupported("Exception region has no usable handler");
    return [{ k: "try", body, catches }];
  }
}

export function structureMethod(flow: MethodFlow): StructureResult {
  return new Structurer(flow).structure();
}
