# Rich rendering

A TypeScript block that is highlighted:

```ts
// greet someone
export function greet(name: string): string {
  const count = 3;
  return `Hello, ${name} x${count}`;
}
```

A block in a language the highlighter does not know stays plain:

```nosuchlang
plain text stays plain
```

A valid diagram:

```mermaid
flowchart LR
  A[Open folder] --> B[Read document]
  B --> C[Render]
```

An invalid diagram keeps its source and shows an error note:

```mermaid
flowchart LR
  A --> --> B [
```

A long paragraph to measure the reading width. Reading a folder of Markdown in the browser should feel calm, so the column stays narrow enough for the eye to return to the start of the next line without effort, and wide enough that a sentence is not chopped into short pieces. This paragraph keeps going on purpose, with plain words and ordinary punctuation, so that the rendered width and the average width of one character give a believable number of characters per line, which the browser check then compares with the range the requirement names for comfortable reading.
