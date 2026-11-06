// CodeReview's contract, for a backend of the single-user edition: the static findings in
// code from outside the workspace, singleuser.CodeReview/Scan, and the AI vendor's review of it,
// singleuser.CodeReview/Review. The key's metadata is AssistantKey's suite's. backend-http has no
// CodeReview, so describeBackendContract leaves this suite out.

import { Code, type RpcStatus } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import type { CodeReviewRequest, CodeReviewResult, CodeScan } from '../ports.ts';
import { aborted, harness, type Connect } from './gateway.ts';
import { expectRejection, failWith } from './values.ts';

// As @microquant/contracts/code-review declares them. Written out, since studio, which loads these
// suites, doesn't load that entry.
const SCAN_FILES = 'singleuser.CodeReview/Scan';
const REVIEW_FILES = 'singleuser.CodeReview/Review';

const FILES = [
  { path: 'prices/load.py', text: 'import requests\n\ndef handle(s):\n    return requests.get("https://api.example.com/" + s).json()\n' },
  { path: 'prices/clean.py', text: 'def handle(prices):\n    return prices.dropna()\n' },
];

const SCAN: CodeScan = {
  schemaVersion: 1,
  files: [
    { file: 'prices/clean.py', hosts: [], findings: [] },
    {
      file: 'prices/load.py', hosts: ['api.example.com'],
      findings: [
        { rule: 'network', name: 'requests.get', line: 4, column: 12, message: 'Calls requests.get, which contacts api.example.com', hosts: ['api.example.com'] },
      ],
    },
  ],
  hosts: ['api.example.com'],
};

const REQUEST: CodeReviewRequest = {
  title: 'prices.zip', description: 'prices: daily prices', files: FILES, findings: SCAN,
  update: { diff: '-old\n+new\n', commits: ['Read prices from a new host'] },
};

const REVIEW: CodeReviewResult = {
  summary: 'It reads prices from one API, as its description says.',
  bricks: [
    { file: 'prices/load.py', summary: "Fetches a ticker's prices.", hosts: [{ host: 'api.example.com', why: 'The prices.' }], mismatches: [] },
    { file: 'prices/clean.py', summary: 'Drops the empty rows.', hosts: [], mismatches: [] },
  ],
  concerns: [{ severity: 'medium', file: 'prices/load.py', line: 4, concern: 'The new host is not in the description.' }],
  commits: 'The change moves the prices to a new host, as the message says.',
};

const TOO_LONG: RpcStatus = { code: Code.INVALID_ARGUMENT, message: 'This code is too long for a review', details: [] };

export function codeReviewContract(connect: Connect): void {
  describe('CodeReview', () => {
    const setup = harness(connect);

    const connectCodeReview = () => {
      const { backend, gateway } = setup();
      expect(backend.codeReview).toBeDefined();
      return { codeReview: backend.codeReview!, gateway };
    };

    it('scan calls Scan with the files, and the modules when given, and resolves with the findings', async () => {
      const { codeReview, gateway } = connectCodeReview();
      gateway.answer(SCAN_FILES, () => SCAN);
      await expect(codeReview.scan(FILES)).resolves.toEqual(SCAN);
      await codeReview.scan(FILES.slice(0, 1), ['prices']);
      expect(gateway.calls.map(({ method, body }) => [method, body])).toEqual([
        [SCAN_FILES, { files: FILES }],
        [SCAN_FILES, { files: FILES.slice(0, 1), modules: ['prices'] }],
      ]);
    });

    it('review calls Review with the request, and resolves with the review', async () => {
      const { codeReview, gateway } = connectCodeReview();
      gateway.answer(REVIEW_FILES, () => REVIEW);
      await expect(codeReview.review(REQUEST)).resolves.toEqual(REVIEW);
      const [call, ...others] = gateway.calls;
      expect(others).toEqual([]);
      expect(call).toMatchObject({ method: REVIEW_FILES, body: REQUEST });
    });

    it("scan and review reject as the gateway's client does", async () => {
      const { codeReview, gateway } = connectCodeReview();
      gateway.answer(SCAN_FILES, failWith(TOO_LONG)).answer(REVIEW_FILES, failWith(TOO_LONG));
      await expectRejection(codeReview.scan(FILES), TOO_LONG);
      await expectRejection(codeReview.review(REQUEST), TOO_LONG);
    });

    it('review cancels the review when the signal aborts, and rejects with its reason', async () => {
      const { codeReview, gateway } = connectCodeReview();
      let cancelled = false;
      gateway.answer(REVIEW_FILES, async ({ signal }) => {
        await aborted(signal);
        cancelled = true;
        return REVIEW;
      });
      const controller = new AbortController();
      const reason = new Error('the user cancelled');
      const reviewed = codeReview.review(REQUEST, controller.signal);
      await expect.poll(() => gateway.calls.length).toBe(1);
      controller.abort(reason);
      await expect(reviewed).rejects.toBe(reason);
      await expect.poll(() => cancelled).toBe(true);
    });
  });
}
