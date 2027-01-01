const { Plugin, editorLivePreviewField } = require("obsidian");
const { ViewPlugin, Decoration, WidgetType } = require("@codemirror/view");
const { syntaxTree } = require("@codemirror/language");
const { RangeSetBuilder } = require("@codemirror/state");

const RANKS = { a: "A", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7",
  8: "8", 9: "9", 10: "T", t: "T", j: "J", q: "Q", k: "K" };
const RANK_NAMES = { A: "Ace", T: "10", J: "Jack", Q: "Queen", K: "King" };
const SUITS = {
  s: { symbol: "♠", name: "spades", color: "black" },
  h: { symbol: "♥", name: "hearts", color: "red" },
  d: { symbol: "♦", name: "diamonds", color: "blue" },
  c: { symbol: "♣", name: "clubs", color: "green" },
};

// :As: :10h: :Td: :Qc: (any capitalisation)
const PATTERN = /:(10|[2-9atjqk])([shdc]):/gi;

function makeCard(match) {
  const el = document.createElement("span");
  el.className = "playing-card";
  const rank = RANKS[match[1].toLowerCase()];
  const suit = SUITS[match[2].toLowerCase()];
  el.textContent = rank + suit.symbol;
  el.classList.add("playing-card-" + suit.color);
  const label = (RANK_NAMES[rank] || rank) + " of " + suit.name;
  el.setAttribute("aria-label", label);
  return el;
}

// Reading view
function renderCards(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.parentElement.closest("code, pre, .math")) nodes.push(node);
  }
  for (const node of nodes) {
    const text = node.nodeValue;
    const matches = [...text.matchAll(PATTERN)];
    if (!matches.length) continue;
    const fragment = document.createDocumentFragment();
    let last = 0;
    for (const m of matches) {
      fragment.append(text.slice(last, m.index), makeCard(m));
      last = m.index + m[0].length;
    }
    fragment.append(text.slice(last));
    node.replaceWith(fragment);
  }
}

// Live Preview
class CardWidget extends WidgetType {
  constructor(match) { super(); this.match = match; }
  eq(other) { return other.match[0] === this.match[0]; }
  toDOM() { return makeCard(this.match); }
}

function buildDecorations(view) {
  const builder = new RangeSetBuilder();
  if (!view.state.field(editorLivePreviewField)) return builder.finish();
  const tree = syntaxTree(view.state);
  for (const { from, to } of view.visibleRanges) {
    for (const m of view.state.sliceDoc(from, to).matchAll(PATTERN)) {
      const start = from + m.index;
      const end = start + m[0].length;
      // Show the raw code while the cursor is on it
      if (view.state.selection.ranges.some(r => r.from <= end && r.to >= start)) continue;
      // Leave code, math and frontmatter alone
      if (/code|math|frontmatter/i.test(tree.resolveInner(start, 1).name)) continue;
      builder.add(start, end, Decoration.replace({ widget: new CardWidget(m) }));
    }
  }
  return builder.finish();
}

const livePreview = ViewPlugin.fromClass(
  class {
    constructor(view) { this.decorations = buildDecorations(view); }
    update(update) {
      this.decorations = buildDecorations(update.view);
    }
  },
  { decorations: v => v.decorations }
);

module.exports = class CardEmojisPlugin extends Plugin {
  onload() {
    this.registerMarkdownPostProcessor(renderCards);
    this.registerEditorExtension(livePreview);
  }
};
