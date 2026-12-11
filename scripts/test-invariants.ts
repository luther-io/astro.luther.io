import assert from "node:assert/strict";
import { glob, readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

test("CI and Workers Builds use Node 26 or newer", async () => {
  const pin = (await readFile(".nvmrc", "utf8")).trim();
  assert.match(pin, /^\d+\.\d+\.\d+$/);
  // Earlier defaults give Micro.blog's IPv4 connection only 250 ms before trying IPv6.
  assert.ok(Number(pin.split(".")[0]) >= 26, `Unsupported Node pin: ${pin}`);
});

test("OG endpoints delegate the PNG response to the shared renderer", async () => {
  const endpoints = [];
  for await (const path of glob("src/pages/**/og.png.ts")) {
    endpoints.push(path);
    const source = ts.createSourceFile(path, await readFile(path, "utf8"), ts.ScriptTarget.Latest);
    const helpers = new Set<string>();
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
        continue;
      }
      const imports = statement.importClause?.namedBindings;
      if (
        !statement.moduleSpecifier.text.endsWith("/lib/og") ||
        !imports ||
        !ts.isNamedImports(imports)
      ) {
        continue;
      }
      for (const { name, propertyName } of imports.elements) {
        if (/^(og|profileOg|photoOg|linkOg)ImageResponse$/.test((propertyName ?? name).text)) {
          helpers.add(name.text);
        }
      }
    }
    let usesHelper = false;
    function inspect(node: ts.Node): void {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        usesHelper ||= helpers.has(node.expression.text);
      }
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
        assert.notEqual(node.expression.text, "Response", `${path}: use an OG response helper`);
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        assert.notEqual(node.name.text, "prerender", `${path}: this site renders statically`);
      }
      ts.forEachChild(node, inspect);
    }
    inspect(source);
    assert.ok(usesHelper, `${path}: call a shared OG response helper`);
  }
  assert.ok(endpoints.length > 0, "no OG endpoints discovered");
});
