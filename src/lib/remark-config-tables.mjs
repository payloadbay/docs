import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';

// Turns a table that documents settings or environment variables into a <TypeTable>:
//
//   | Variable | Required | Default | Meaning |   name, required, default, description
//   | Label | Stored as | What it controls |       name, type (the stored value), description
//
// Only tables whose first column is headed Setting, Variable or Label, and that have a
// Default or Stored as column, are converted. A plain two-column "Setting | Purpose" table
// stays a Markdown table: a TypeTable would hide its descriptions behind a click.
const firstColumns = new Set(['setting', 'variable', 'label']);
const descriptionColumns = new Set(['purpose', 'meaning', 'what it controls']);

function literal(value) {
  if (typeof value === 'string') return { type: 'Literal', value, raw: JSON.stringify(value) };
  if (typeof value === 'boolean') return { type: 'Literal', value, raw: String(value) };
  return {
    type: 'ObjectExpression',
    properties: Object.entries(value).map(([key, item]) => ({
      type: 'Property',
      kind: 'init',
      method: false,
      shorthand: false,
      computed: false,
      key: { type: 'Literal', value: key, raw: JSON.stringify(key) },
      value: literal(item),
    })),
  };
}

function plain(cell) {
  return toString(cell).replace(/\s+/g, ' ').trim();
}

export function remarkConfigTables() {
  return (tree) => {
    visit(tree, 'table', (node, index, parent) => {
      if (!parent || index === undefined) return;
      const [header, ...rows] = node.children;
      const names = header.children.map((cell) => plain(cell).toLowerCase());
      if (!firstColumns.has(names[0]) || !rows.length) return;
      if (!names.includes('default') && !names.includes('stored as')) return;

      const entries = {};
      for (const row of rows) {
        const cells = row.children.map(plain);
        // settings of the "Stored as" kind always exist; the others are optional unless marked
        const entry = { type: 'string', ...(names.includes('stored as') ? { required: true } : {}) };
        names.forEach((name, column) => {
          if (column === 0 || !cells[column]) return;
          if (descriptionColumns.has(name)) entry.description = cells[column];
          else if (name === 'stored as') entry.type = cells[column];
          else if (name === 'default') entry.default = cells[column];
          else if (name === 'required') entry.required = /^yes$/i.test(cells[column]);
        });
        entries[cells[0]] = entry;
      }

      const expression = literal(entries);
      parent.children[index] = {
        type: 'mdxJsxFlowElement',
        name: 'TypeTable',
        attributes: [
          {
            type: 'mdxJsxAttribute',
            name: 'type',
            value: {
              type: 'mdxJsxAttributeValueExpression',
              value: '',
              data: { estree: { type: 'Program', sourceType: 'module', body: [{ type: 'ExpressionStatement', expression }] } },
            },
          },
        ],
        children: [],
      };
    });
  };
}
