// FunctionCatalog's contract: FunctionService's brick methods.

import type { FunctionInfoJson, FunctionMetadataJson, FunctionResponseJson } from '@microquant/contracts/shared/faasd';
import { describe, expect, it } from 'vitest';
import { aborted, harness, type Connect } from './gateway.ts';
import { expectRejection, failWith, floats, STATUS } from './values.ts';

const SERVICE = 'mq.faasd.FunctionService';
const RUNTIME = { org: '_root', bucket: 'lib', name: 'pyodide' };
const CODE = 'def handle(x: float) -> float:\n    return 2 * x\n';

const METADATA: FunctionMetadataJson = {
  inputs: [{ name: 'x', spec: { dataType: { scalar: 'FLOAT' } } }],
  outputs: [{ name: '', dataType: { scalar: 'FLOAT' } }],
  doc: 'Doubles x.',
  runtimeEnvId: RUNTIME,
};

export function functionCatalogContract(connect: Connect): void {
  describe('FunctionCatalog', () => {
    const setup = harness(connect);

    it('list asks ListFunctions for every brick in the org', async () => {
      const { backend, gateway } = setup();
      const list = { items: { '_private/double': METADATA } };
      gateway.answer(`${SERVICE}/ListFunctions`, () => list);
      await expect(backend.functionCatalog.list('_root')).resolves.toEqual(list);
      expect(gateway.calls).toMatchObject([{ method: `${SERVICE}/ListFunctions`, body: { org: '_root', query: '.*', queryIsRegex: true } }]);
    });

    it('get asks GetFunction for the brick and resolves with its code and metadata', async () => {
      const { backend, gateway } = setup();
      const info: FunctionInfoJson = { metadata: METADATA, code: CODE };
      gateway.answer(`${SERVICE}/GetFunction`, () => info);
      await expect(backend.functionCatalog.get('_private/double')).resolves.toEqual(info);
      expect(gateway.calls).toMatchObject([{ method: `${SERVICE}/GetFunction`, body: { functionId: '_private/double' } }]);
    });

    it('saveTemp saves the code with SaveTmpFunction, in the runtime, and resolves with its metadata', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${SERVICE}/SaveTmpFunction`, () => METADATA);
      await expect(backend.functionCatalog.saveTemp('_private/double', CODE, RUNTIME)).resolves.toEqual(METADATA);
      expect(gateway.calls).toMatchObject([{
        method: `${SERVICE}/SaveTmpFunction`,
        body: { functionCode: { functionId: '_private/double', code: CODE, runtimeEnvId: RUNTIME } },
      }]);
    });

    it('saveTemp asks SaveTmpFunction not to replace a brick there, with disallowOverwrite, as a new brick is saved', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${SERVICE}/SaveTmpFunction`, () => METADATA);
      await backend.functionCatalog.saveTemp('_private/double', CODE, RUNTIME, { disallowOverwrite: true });
      expect(gateway.calls).toMatchObject([{
        method: `${SERVICE}/SaveTmpFunction`,
        body: { functionCode: { functionId: '_private/double', code: CODE, runtimeEnvId: RUNTIME }, disallowOverwrite: true },
      }]);
    });

    it('deleteTemp calls DeleteTmpFunction and resolves with nothing', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${SERVICE}/DeleteTmpFunction`, () => ({}));
      await expect(backend.functionCatalog.deleteTemp('_private/double')).resolves.toBeUndefined();
      expect(gateway.calls).toMatchObject([{ method: `${SERVICE}/DeleteTmpFunction`, body: { functionId: '_private/double' } }]);
    });

    it('validateSyntax calls ValidateSyntax, resolving with nothing for good code and rejecting with the syntax error', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${SERVICE}/ValidateSyntax`, () => ({}));
      await expect(backend.functionCatalog.validateSyntax('_private/double', CODE)).resolves.toBeUndefined();
      expect(gateway.calls).toMatchObject([{ method: `${SERVICE}/ValidateSyntax`, body: { functionId: '_private/double', code: CODE } }]);

      const syntaxError = { code: 3, message: 'invalid syntax (line 1)', details: [{ '@type': 'type.googleapis.com/google.rpc.BadRequest', fieldViolations: [] }] };
      gateway.answer(`${SERVICE}/ValidateSyntax`, failWith(syntaxError));
      await expectRejection(backend.functionCatalog.validateSyntax('_private/double', 'def handle(:'), syntaxError);
    });

    it('run computes the brick with Compute, with its stdout and stderr', async () => {
      const { backend, gateway } = setup();
      const response: FunctionResponseJson = { functionId: '_private/double', outputs: floats('', 42), logs: [] };
      gateway.answer(`${SERVICE}/Compute`, () => response);
      await expect(backend.functionCatalog.run('_private/double', floats('x', 21))).resolves.toEqual(response);
      expect(gateway.calls).toMatchObject([{
        method: `${SERVICE}/Compute`,
        body: { functionId: '_private/double', inputs: floats('x', 21), withStdouterr: true },
      }]);
    });

    it('run cancels the call when its signal aborts, and rejects with the reason', async () => {
      const { backend, gateway } = setup();
      let cancelled = false;
      gateway.answer(`${SERVICE}/Compute`, async ({ signal }) => {
        await aborted(signal);
        cancelled = true;
        return {};
      });
      const controller = new AbortController();
      const run = backend.functionCatalog.run('_private/double', floats('x', 21), controller.signal);
      await expect.poll(() => gateway.calls.length).toBe(1);
      const reason = new Error('stop');
      controller.abort(reason);
      await expect(run).rejects.toBe(reason);
      await expect.poll(() => cancelled).toBe(true);
    });

    it('describeCode asks DescribeCode for the metadata of code that isn\'t saved, in its runtime', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${SERVICE}/DescribeCode`, () => METADATA);
      await expect(backend.functionCatalog.describeCode({ runtimeEnvId: RUNTIME, code: CODE, functionId: '_private/double' })).resolves.toEqual(METADATA);
      // A brick that was never saved has no id
      await expect(backend.functionCatalog.describeCode({ runtimeEnvId: RUNTIME, code: CODE })).resolves.toEqual(METADATA);
      expect(gateway.calls.map(({ method, body }) => ({ method, body }))).toEqual([
        { method: `${SERVICE}/DescribeCode`, body: { runtimeEnvId: RUNTIME, functionId: '_private/double', code: CODE } },
        { method: `${SERVICE}/DescribeCode`, body: { runtimeEnvId: RUNTIME, code: CODE } },
      ]);
    });

    it("runCode computes code that isn't saved with ComputeCode, in its runtime, with its stdout and stderr", async () => {
      const { backend, gateway } = setup();
      const response: FunctionResponseJson = { functionId: '_private/double', outputs: floats('', 42), logs: [] };
      gateway.answer(`${SERVICE}/ComputeCode`, () => response);
      await expect(backend.functionCatalog.runCode({ runtimeEnvId: RUNTIME, code: CODE, functionId: '_private/double' }, floats('x', 21)))
        .resolves.toEqual(response);
      expect(gateway.calls).toMatchObject([{
        method: `${SERVICE}/ComputeCode`,
        body: { runtimeEnvId: RUNTIME, functionId: '_private/double', code: CODE, inputs: floats('x', 21), withStdouterr: true },
      }]);
    });

    it('runCode cancels the call when its signal aborts, and rejects with the reason', async () => {
      const { backend, gateway } = setup();
      let cancelled = false;
      gateway.answer(`${SERVICE}/ComputeCode`, async ({ signal }) => {
        await aborted(signal);
        cancelled = true;
        return {};
      });
      const controller = new AbortController();
      const run = backend.functionCatalog.runCode({ runtimeEnvId: RUNTIME, code: CODE }, floats('x', 21), controller.signal);
      await expect.poll(() => gateway.calls.length).toBe(1);
      const reason = new Error('stop');
      controller.abort(reason);
      await expect(run).rejects.toBe(reason);
      await expect.poll(() => cancelled).toBe(true);
    });

    it('every method rejects with the Response of a failed call', async () => {
      const { backend, gateway } = setup();
      for (const method of ['ListFunctions', 'GetFunction', 'SaveTmpFunction', 'DeleteTmpFunction', 'ValidateSyntax', 'Compute', 'DescribeCode', 'ComputeCode']) {
        gateway.answer(`${SERVICE}/${method}`, failWith(STATUS));
      }
      const catalog = backend.functionCatalog;
      await expectRejection(catalog.list('_root'), STATUS);
      await expectRejection(catalog.get('_private/double'), STATUS);
      await expectRejection(catalog.saveTemp('_private/double', CODE, RUNTIME), STATUS);
      await expectRejection(catalog.deleteTemp('_private/double'), STATUS);
      await expectRejection(catalog.validateSyntax('_private/double', CODE), STATUS);
      await expectRejection(catalog.run('_private/double', floats('x', 21)), STATUS);
      await expectRejection(catalog.describeCode({ runtimeEnvId: RUNTIME, code: CODE }), STATUS);
      await expectRejection(catalog.runCode({ runtimeEnvId: RUNTIME, code: CODE }, floats('x', 21)), STATUS);
    });
  });
}
