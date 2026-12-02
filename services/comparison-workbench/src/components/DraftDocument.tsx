import Markdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function DraftDocument({ markdown }: { markdown: string }) {
  return (
    <article className="draft-document" aria-label="Complete original Markdown draft">
      <Markdown skipHtml remarkPlugins={[remarkGfm]} urlTransform={defaultUrlTransform} components={{
        img: ({ alt }) => <span className="image-reference">Image reference (not loaded){alt ? `: ${alt}` : ''}</span>,
        a: ({ href, children }) => href
          ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
          : <span>{children}</span>,
        table: ({ children }) => <div className="table-scroll" role="region" aria-label="Article table" tabIndex={0}><table>{children}</table></div>,
      }}>{markdown}</Markdown>
    </article>
  );
}