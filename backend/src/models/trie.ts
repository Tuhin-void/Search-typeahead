// Standard prefix tree. Each terminal node remembers the full query string so
// callers can iterate everything that starts with a given prefix in one pass.
//
// Why a trie? `WHERE query LIKE 'pre%'` on SQLite needs the B-tree index to
// scan the leading-prefix range and load each row. A trie walks straight to
// the prefix node and collects the descendants from memory. For typeahead
// (many small reads per keystroke) it's the obvious shape.

class TrieNode {
  readonly children = new Map<string, TrieNode>();
  // Non-null on every node that is the end of an inserted query.
  terminal: string | null = null;
}

export class QueryTrie {
  private readonly root = new TrieNode();

  insert(query: string): void {
    let node = this.root;
    for (const ch of query) {
      let next = node.children.get(ch);
      if (!next) {
        next = new TrieNode();
        node.children.set(ch, next);
      }
      node = next;
    }
    node.terminal = query;
  }

  collect(prefix: string): string[] {
    const start = this.walk(prefix);
    if (!start) return [];
    const out: string[] = [];
    this.gather(start, out);
    return out;
  }

  private walk(prefix: string): TrieNode | null {
    let node = this.root;
    for (const ch of prefix) {
      const next = node.children.get(ch);
      if (!next) return null;
      node = next;
    }
    return node;
  }

  private gather(node: TrieNode, out: string[]): void {
    if (node.terminal) out.push(node.terminal);
    for (const child of node.children.values()) {
      this.gather(child, out);
    }
  }
}
