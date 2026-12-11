import path from "node:path";

const persistence = new Set(["src/lib/progress.ts", "src/lib/practice-session.ts"]);
export const architecture = {
  rules: {
    boundaries: {
      meta: { type: "problem", schema: [], messages: {
        storage: "Access localStorage only through the persistence modules.",
        domain: "Domain and data modules must not depend on React, Next.js or presentation modules.",
        dataset: "Access the question dataset through the question query module.",
        html: "Render sourced educational content as text, not raw HTML.",
      } },
      create(context) {
        const filename = path.relative(context.cwd, context.filename).split(path.sep).join("/");
        const pure = /^(?:src\/(?:lib|data|types)\/)/.test(filename);
        function imported(node, source) {
          if (!source || typeof source.value !== "string") return;
          const spec = source.value;
          const target = spec.startsWith("@/") ? "src/" + spec.slice(2) : spec.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(filename), spec)) : spec;
          if (pure && /^(?:react(?:-dom)?(?:\/|$)|next(?:\/|$)|src\/(?:app|components)(?:\/|$))/.test(target)) context.report({ node, messageId: "domain" });
          if (/^src\/data\/questions(?:\/|$)/.test(target) && !filename.startsWith("src/data/") && filename !== "src/lib/questions.ts") context.report({ node, messageId: "dataset" });
        }
        return {
          ImportDeclaration(node) { imported(node, node.source); },
          ExportNamedDeclaration(node) { imported(node, node.source); },
          ExportAllDeclaration(node) { imported(node, node.source); },
          ImportExpression(node) { imported(node, node.source); },
          Identifier(node) {
            if (node.name === "localStorage" && !persistence.has(filename)) context.report({ node, messageId: "storage" });
          },
          MemberExpression(node) {
            if (node.computed && node.property.type === "Literal" && node.property.value === "localStorage" && !persistence.has(filename)) context.report({ node, messageId: "storage" });
          },
          JSXAttribute(node) { if (node.name.name === "dangerouslySetInnerHTML") context.report({ node, messageId: "html" }); },
          AssignmentExpression(node) {
            if (node.left.type === "MemberExpression" && (node.left.property.name === "innerHTML" || node.left.property.value === "innerHTML")) context.report({ node, messageId: "html" });
          },
        };
      },
    },
  },
};
