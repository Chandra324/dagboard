import { useMemo } from 'react';
import { Box, Typography } from '@mantine/core';
import DOMPurify from 'dompurify';
import { marked } from 'marked';

import type { MarkdownVizWidgetProps } from './config.ts';

// The blocks of text whose direction is their own text's, so that a paragraph in Arabic or Hebrew
// reads right to left among English ones, with its end punctuation on its left
const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, td, th, dt, dd';

// The elements the Markdown may not hold, though DOMPurify keeps them: a style element applies to
// the whole page, not just the widget, and a form, or the controls a user types into, could send
// what the user types to any site
const FORBID_TAGS = ['style', 'form', 'button', 'textarea', 'select'];

/**
 * The Markdown as sanitized HTML, as `marked` writes it, tables and images included, with its
 * links opening in a new tab, as the rich-text editor's do, and each block of text in its own
 * text's direction. Its only inputs are a task list's checkboxes, which can't be changed.
 */
function markdownHtml(markdown: string): string {
  const fragment = DOMPurify.sanitize(
    marked.parse(markdown, { async: false }) as string,
    { RETURN_DOM_FRAGMENT: true, FORBID_TAGS }
  );
  fragment.querySelectorAll('input').forEach((input) => {
    if (input.getAttribute('type')?.toLowerCase() === 'checkbox') {
      input.setAttribute('disabled', '');
    } else {
      input.remove();
    }
  });
  fragment.querySelectorAll('a[href]').forEach((link) => {
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer nofollow');
  });
  fragment
    .querySelectorAll(TEXT_BLOCKS)
    .forEach((block) => block.setAttribute('dir', 'auto'));
  // An image sized by both its width and its height keeps its aspect ratio in a card narrower than
  // its width: the page caps an image's width at the card's, and its height then follows
  fragment
    .querySelectorAll<HTMLImageElement>('img[width][height]')
    .forEach((image) => {
      if (!image.style.height) image.style.height = 'auto';
    });
  const html = document.createElement('div');
  html.appendChild(fragment);
  return html.innerHTML;
}

// Read-only, so it shows the HTML itself: the rich-text editor's document keeps only the nodes its
// extensions know, which drops tables and images
export default function MarkdownWidget({
  inputs: { '': value },
}: MarkdownVizWidgetProps) {
  const html = useMemo(() => markdownHtml(value ?? ''), [value]);
  return (
    <Box h="100%" p="md" style={{ overflow: 'auto' }}>
      <Typography>
        <div
          data-testid="markdown"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </Typography>
    </Box>
  );
}
