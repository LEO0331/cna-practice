import ts from "typescript";
import path from "node:path";

// Advisory inventory, not a deletion list: Next convention exports and namespace consumers
// cannot always be recognized by static syntax inspection.
const config = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
if (config.error) throw new Error("Cannot read TypeScript configuration");
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const program = ts.createProgram(parsed.fileNames, parsed.options);
const checker = program.getTypeChecker();
const sourceFiles = program.getSourceFiles().filter(file => !file.isDeclarationFile && path.relative(process.cwd(), file.fileName).split(path.sep).join("/").startsWith("src/"));
const uses = new Set();
const namespace = new Set();
const target = symbol => symbol && (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
for (const file of sourceFiles) {
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const symbol = node.moduleSpecifier && checker.getSymbolAtLocation(node.moduleSpecifier);
      if (symbol && (ts.isImportDeclaration(node) && node.importClause?.namedBindings && ts.isNamespaceImport(node.importClause.namedBindings) || ts.isExportDeclaration(node) && !node.exportClause)) namespace.add(symbol);
    }
    if (ts.isIdentifier(node)) {
      const symbol = checker.getSymbolAtLocation(node);
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) uses.add(target(symbol));
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
}
let count = 0;
for (const file of sourceFiles) {
  const relative = path.relative(process.cwd(), file.fileName).split(path.sep).join("/");
  if (relative.startsWith("src/app/") || relative.startsWith("src/data/")) continue;
  const moduleSymbol = checker.getSymbolAtLocation(file);
  if (!moduleSymbol || namespace.has(moduleSymbol)) continue;
  for (const exp of checker.getExportsOfModule(moduleSymbol)) {
    if (!uses.has(target(exp))) { count++; console.log(relative + ": " + exp.name); }
  }
}
console.log("Advisory unused-export candidates:", count, "(tests in .mjs, dynamic consumers and framework conventions may be missed; review before deleting)");
