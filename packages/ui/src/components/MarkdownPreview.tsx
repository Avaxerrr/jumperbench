import MarkdownIt from "markdown-it";
import { useMemo } from "preact/hooks";

// Raw HTML stays escaped. MarkdownIt's URL validation rejects unsafe protocols.
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: false });
// Reading local documents must not send requests to embedded image URLs.
markdown.renderer.rules.image = (tokens, index) =>
  `<span class="jb-markdown-image">[Image: ${markdown.utils.escapeHtml(tokens[index]?.content || "attachment")}]</span>`;
markdown.renderer.rules.link_open = (tokens, index, options, _env, renderer) => {
  tokens[index]?.attrSet("target", "_blank");
  tokens[index]?.attrSet("rel", "noopener noreferrer");
  return renderer.renderToken(tokens, index, options);
};

export function MarkdownPreview({ text }: { text: string }) {
  const html = useMemo(() => markdown.render(text), [text]);
  return <article class="jb-markdown-preview" aria-label="Markdown preview" dangerouslySetInnerHTML={{ __html: html }} />;
}
