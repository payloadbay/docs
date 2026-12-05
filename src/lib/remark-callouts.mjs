import { visit } from 'unist-util-visit';

// Turns GitHub style alerts ("> [!NOTE]") and leading bold labels
// ("> **Status: unreleased.**") in plain Markdown blockquotes into Fumadocs callouts.
const alertTypes = {
  note: ['info', 'Note'],
  tip: ['idea', 'Tip'],
  important: ['warn', 'Important'],
  warning: ['warn', 'Warning'],
  caution: ['error', 'Caution'],
};

const labelTypes = {
  status: 'warn',
  note: 'info',
  important: 'warn',
  warning: 'warn',
  caution: 'error',
  tip: 'idea',
};

function toCallout(node) {
  const first = node.children[0];
  if (!first || first.type !== 'paragraph' || !first.children.length) return null;
  const lead = first.children[0];

  if (lead.type === 'text') {
    const alert = lead.value.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i);
    if (alert) {
      const [type, title] = alertTypes[alert[1].toLowerCase()];
      lead.value = lead.value.slice(alert[0].length);
      if (!lead.value) first.children.shift();
      if (!first.children.length) node.children.shift();
      return { type, title, children: node.children };
    }
  }

  if (lead.type === 'strong' && lead.children[0]?.type === 'text') {
    const label = lead.children[0].value.match(/^(status|note|important|warning|caution|tip)\b/i);
    if (label) return { type: labelTypes[label[1].toLowerCase()], title: undefined, children: node.children };
  }

  return null;
}

export function remarkCallouts() {
  return (tree) => {
    visit(tree, 'blockquote', (node, index, parent) => {
      if (!parent || index === undefined || parent.type !== 'root') return;
      const callout = toCallout(node);
      if (!callout || !callout.children.length) return;
      const attributes = [{ type: 'mdxJsxAttribute', name: 'type', value: callout.type }];
      if (callout.title) attributes.push({ type: 'mdxJsxAttribute', name: 'title', value: callout.title });
      parent.children[index] = { type: 'mdxJsxFlowElement', name: 'Callout', attributes, children: callout.children };
    });
  };
}
