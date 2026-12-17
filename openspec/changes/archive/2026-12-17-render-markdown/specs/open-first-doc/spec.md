# open-first-doc Specification

## MODIFIED Requirements

### Requirement: Plain render

Markdown SHALL be rendered on the server by `renderMarkdown` in `src/core/render.ts`; what it renders, how raw HTML is sanitized and how images are served is specified by `render-markdown`. A raw script tag in the source SHALL NOT appear as an element.

#### Scenario: Heading and escaped HTML
- **WHEN** the source is `# Title` and `<script>x</script>`
- **THEN** the HTML holds an `h1` with `Title` and no script element
