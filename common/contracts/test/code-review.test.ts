import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { reviewCode } from '../src/ai.ts';
import { KEYED_METHODS } from '../src/assistant.ts';
import { CODE_SCAN_VERSION, isWidgetCode, REVIEW_FILES, SCAN_FILES, type ScanRule } from '../src/code-review.ts';

const scanSchema = JSON.parse(readFileSync(new URL('../ai/code-scan.json', import.meta.url), 'utf8')) as {
  properties: { schemaVersion: { const: number }; files: { items: { properties: { findings: { items: { properties: { rule: { enum: string[] } } } } } } } };
};

describe('the CodeReview methods', () => {
  it('are single-user only, and only Review carries the key', () => {
    expect(SCAN_FILES).toBe('singleuser.CodeReview/Scan');
    expect(REVIEW_FILES).toBe('singleuser.CodeReview/Review');
    expect(KEYED_METHODS).toContain(REVIEW_FILES);
    expect(KEYED_METHODS).not.toContain(SCAN_FILES);
  });

  it("type the scan's rules as code-scan.json lists them", () => {
    const rules: ScanRule[] = ['network', 'browser', 'dynamic-code', 'system', 'unlisted-import', 'unreadable'];
    expect(scanSchema.properties.files.items.properties.findings.items.properties.rule.enum).toEqual(rules);
    expect(CODE_SCAN_VERSION).toBe(scanSchema.properties.schemaVersion.const);
  });

  it("tell a widget's script or stylesheet from Python by its extension", () => {
    expect(['widget.js', 'a/b.MJS', 'x.cjs', 'widgets/Chart/widget.css'].map(isWidgetCode)).toEqual([true, true, true, true]);
    expect(['prices/load.py', 'widget.json', 'src/index.ts', 'README.md'].map(isWidgetCode)).toEqual([false, false, false, false]);
  });

  it("type the review as submit_review's arguments", () => {
    const [submit] = reviewCode.operations;
    const schema = submit!.inputSchema as { required: string[]; properties: Record<string, { items?: { required: string[] } }> };
    expect(schema.required).toEqual(['summary', 'bricks', 'concerns', 'commits']);
    expect(schema.properties.bricks!.items!.required).toEqual(['file', 'summary', 'hosts', 'mismatches']);
    expect(schema.properties.concerns!.items!.required).toEqual(['severity', 'file', 'line', 'concern']);
  });
});
