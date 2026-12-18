---

status: approved
owner: Juraj
tags: [render, markdown]
---

# Rendering rules

## Alerts

> [!NOTE]
> Math loads only for documents that contain it.

> [!TIP]
> Hover a heading to copy its link.

> [!IMPORTANT]
> Raw HTML still passes the allowlist.

> [!WARNING]
> Mermaid chunks are large; keep them lazy.

> [!CAUTION]
> Never write into the served folder.

## Inline

Footnotes read inline[^1] and ==marked text== stays quiet. Party :tada: time. The cost is $O(n \cdot d)$ and costs stay $5 and $10.

$$
t = \sum_{f \in F} \mathrm{parse}(f) + \mathrm{index}(f)
$$

Broken: $\frac{1$ here.

## Code

```ts
const md = new MarkdownIt({ html: true });
```

```toml
name = "carrel"
```

[^1]: GitHub Docs, Alerts.
