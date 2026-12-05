import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isClassFile, isZip, readArchive } from "../src/core/archive/zip";
import { parseClassFile } from "../src/core/classfile/parser";
import { analyzeClasses } from "../src/core/deobfuscation";
import { decompileClass } from "../src/core/decompiler/engine";
import { projectToTextFile, projectToZip, reconstructProject } from "../src/core/project/reconstruct";

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(resolve(__dirname, "fixtures", name)));
}

describe("archive and decompiler pipeline", () => {
  it("decompiles the sample jar without inventing results", () => {
    const archive = readArchive("sample-basic.jar", fixture("sample-basic.jar"));
    expect(archive.kind).toBe("jar");
    expect(archive.classEntries.length).toBeGreaterThan(0);
    expect(archive.manifest?.mainClass).toBe("demo.Main");
    expect(archive.entries.some((entry) => entry.path === "META-INF" || entry.path === "demo")).toBe(false);
    expect(archive.resourceEntries.some((entry) => entry.path === "META-INF/MANIFEST.MF")).toBe(true);

    const parsed = archive.classEntries.map((entry) => parseClassFile(entry.data));
    const known = new Set(parsed.map((file) => file.thisClass));
    const results = parsed.map((file) => decompileClass(file, "builtin", known));
    for (const result of results) {
      console.log(
        `[${result.status}] ${result.className} methods=${result.methodsDecompiled} failed=${result.methodsFailed} warnings=${result.warnings.length}`,
      );
      for (const warning of result.warnings) console.log(`    warning: ${warning}`);
    }
    const report = analyzeClasses(parsed);
    expect(report.stats.classCount).toBe(parsed.length);
    expect(results.some((result) => result.source.includes("class Calculator"))).toBe(true);
    expect(results.some((result) => result.source.includes("enum Color"))).toBe(true);

    const project = reconstructProject({
      archiveName: "sample-basic.jar",
      archive,
      classes: results,
      report,
      engineName: "Built-in engine",
    });
    expect(project.summary.classCount).toBe(results.length);
    expect(project.summary.partialCount).toBeGreaterThan(0);
    expect(projectToTextFile(project, "pom.xml")).toContain("<artifactId>sample-basic</artifactId>");
    expect(projectToTextFile(project, "src/main/java/demo/Calculator.java")).toContain("class Calculator");
    const serialized = projectToTextFile(project, "reports/rename-map.json");
    expect(serialized).toBeTruthy();
    expect(() => JSON.parse(serialized as string)).not.toThrow();

    const zip = projectToZip(project);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    const roundTrip = readArchive("project.zip", zip);
    expect(roundTrip.entries.some((entry) => entry.path === "pom.xml")).toBe(true);
    expect(roundTrip.entries.some((entry) => entry.path.endsWith("decompilation-report.md"))).toBe(true);
  });

  it("reconstructs catch variables, records and generic locals", () => {
    const archive = readArchive("sample-basic.jar", fixture("sample-basic.jar"));
    const parsed = archive.classEntries.map((entry) => parseClassFile(entry.data));
    const known = new Set(parsed.map((file) => file.thisClass));
    const sources = new Map(
      parsed.map((file) => [file.thisClass, decompileClass(file, "builtin", known)]),
    );

    const calculator = sources.get("demo/Calculator");
    expect(calculator?.source).toContain("catch (ArithmeticException error)");
    expect(calculator?.source).toContain("var3 = String.valueOf(a / b);");
    expect(calculator?.source).toContain('var4 = "error: " + error.getMessage();');
    expect(calculator?.source).not.toContain("ex0");

    const point = sources.get("demo/Point");
    expect(point?.status).toBe("ok");
    expect(point?.source).toContain("record Point(int x, int y)");
    expect(point?.source).not.toContain("unresolved");

    const main = sources.get("demo/Main");
    expect(main?.source).toContain("System.out.println(calculator.add(2, 3));");
    expect(main?.source).toContain("java.util.List<demo.Shape> shapes");
  });

  it("reads the resource zip and its entries", () => {
    const bytes = fixture("sample-resources.zip");
    expect(isZip(bytes)).toBe(true);
    const archive = readArchive("sample-resources.zip", bytes);
    expect(archive.kind).toBe("zip");
    expect(archive.resourceEntries.some((entry) => entry.path.endsWith("example.properties"))).toBe(true);
    expect(archive.entries.every((entry) => !entry.path.endsWith("/"))).toBe(true);
  });

  it("reads a single class file", () => {
    const bytes = fixture("sample-single.class");
    expect(isClassFile(bytes)).toBe(true);
    const archive = readArchive("sample-single.class", bytes);
    expect(archive.kind).toBe("class");
    expect(archive.classEntries.length).toBe(1);
    const parsed = parseClassFile(archive.classEntries[0].data);
    const result = decompileClass(parsed, "builtin", new Set([parsed.thisClass]));
    expect(result.source.length).toBeGreaterThan(0);
    expect(result.className.length).toBeGreaterThan(0);
  });
});
