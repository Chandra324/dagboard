// An assistant's answer, which models write in Markdown: its headings, lists, task lists, code,
// quotes, links and tables, built as React elements from marked's tokens, so that nothing in the
// answer is HTML the page runs. Raw HTML in it shows as its text. A link opens in a new tab,
// and only http:, https: and mailto: ones are links: any other shows as its text. A table scrolls
// sideways in the narrow panel.
import { Anchor, Box, Code, Table, Typography } from '@mantine/core';
import { marked, type Token, type Tokens } from 'marked';
import { useMemo, type ReactNode } from 'react';

import classes from './AssistantResponse.module.css';

/** The protocols an answer's links may have. */
const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/** `href` if it is an absolute http:, https: or mailto: address, else undefined. */
export function safeHref(href: string): string | undefined {
  try {
    return LINK_PROTOCOLS.has(new URL(href).protocol) ? href : undefined;
  } catch {
    return undefined;
  }
}

/** `html`'s text, with its entities decoded, from a document that runs and loads nothing. */
function htmlText(html: string): string {
  if (!/[<&]/.test(html)) return html;
  // After <body>, so that the parser keeps leading spaces
  return new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html').body.textContent ?? '';
}

/**
 * Markdown text as it reads: its character references, such as `&amp;`, decoded, and nothing in
 * it read as a tag. marked's tokens hold the text as written, so a `<` before a letter, as in
 * `a<b`, is the text's own.
 */
function decoded(text: string): string {
  return text.includes('&') ? htmlText(text.replaceAll('<', '&lt;')) : text;
}

/** The inline tokens of a paragraph, a heading, a cell or a link. */
function inline(tokens: Token[] | undefined): ReactNode[] {
  return (tokens ?? []).map((token, index) => <Inline key={index} token={token} />);
}

function Inline({ token }: { token: Token }): ReactNode {
  const t = token as Tokens.Generic;
  switch (token.type) {
    case 'text':
      return t.tokens ? inline(t.tokens) : decoded(t.text);
    case 'escape':
      return t.text;
    case 'strong':
      return <strong>{inline(t.tokens)}</strong>;
    case 'em':
      return <em>{inline(t.tokens)}</em>;
    case 'del':
      return <del>{inline(t.tokens)}</del>;
    case 'codespan':
      // As written, as code blocks are
      return <Code>{t.text}</Code>;
    case 'br':
      return <br />;
    case 'link': {
      const href = safeHref(t.href);
      if (href === undefined) return inline(t.tokens);
      return (
        <Anchor href={href} title={t.title ?? undefined} target="_blank" rel="noopener noreferrer">
          {inline(t.tokens)}
        </Anchor>
      );
    }
    case 'image':
      // Not loaded: its description stands for it
      return decoded(t.text);
    case 'checkbox':
      return <input type="checkbox" checked={t.checked} readOnly disabled className={classes.checkbox} />;
    case 'html':
      // A tag in a line, such as <b>, leaves its text, which is its own token
      return null;
    default:
      return typeof t.text === 'string' ? decoded(t.text) : null;
  }
}

/** The table, with its header row, in a box that scrolls sideways. */
function AnswerTable({ table }: { table: Tokens.Table }) {
  return (
    <Box className={classes.tableScroll}>
      <Table withTableBorder withColumnBorders striped verticalSpacing={4} horizontalSpacing="xs" fz="sm">
        <Table.Thead>
          <Table.Tr>
            {table.header.map((cell, index) => (
              <Table.Th key={index} ta={cell.align ?? undefined}>
                {inline(cell.tokens)}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {table.rows.map((row, rowIndex) => (
            <Table.Tr key={rowIndex}>
              {row.map((cell, index) => (
                <Table.Td key={index} ta={cell.align ?? undefined}>
                  {inline(cell.tokens)}
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function blocks(tokens: Token[]): ReactNode[] {
  return tokens.map((token, index) => <Block key={index} token={token} />);
}

function Block({ token }: { token: Token }): ReactNode {
  const t = token as Tokens.Generic;
  switch (token.type) {
    case 'space':
    case 'def':
      return null;
    case 'heading': {
      const Heading = `h${Math.min(Math.max(Number(t.depth), 1), 6)}` as 'h1';
      return <Heading>{inline(t.tokens)}</Heading>;
    }
    case 'paragraph':
      return <p>{inline(t.tokens)}</p>;
    case 'text':
      // A tight list item's text
      return t.tokens ? inline(t.tokens) : decoded(t.text);
    case 'code':
      return (
        <pre>
          <code>{t.text}</code>
        </pre>
      );
    case 'blockquote':
      return <blockquote>{blocks(t.tokens ?? [])}</blockquote>;
    case 'hr':
      return <hr />;
    case 'list': {
      const list = token as Tokens.List;
      const task = list.items.some((item) => item.task);
      const items = list.items.map((item, index) => (
        <li key={index} className={item.task ? classes.task : undefined}>
          {item.tokens.map((child, childIndex) =>
            child.type === 'checkbox' ? <Inline key={childIndex} token={child} /> : <Block key={childIndex} token={child} />
          )}
        </li>
      ));
      return list.ordered ? (
        <ol start={list.start === '' ? undefined : Number(list.start)}>{items}</ol>
      ) : (
        <ul className={task ? classes.taskList : undefined}>{items}</ul>
      );
    }
    case 'table':
      return <AnswerTable table={token as Tokens.Table} />;
    case 'html': {
      // Raw HTML shows as its text, as the answer's other text does
      const text = htmlText(t.text).trim();
      return text === '' ? null : <p>{text}</p>;
    }
    default:
      return t.tokens ? <p>{inline(t.tokens)}</p> : null;
  }
}

export const AssistantResponse = ({ chat }: { chat: string }) => {
  const tokens = useMemo(() => marked.lexer(chat), [chat]);
  return (
    <Typography className={classes.answer} data-testid="assistant-answer">
      {blocks(tokens)}
    </Typography>
  );
};
