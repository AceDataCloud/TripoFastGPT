import { afterEach, expect, test, vi } from 'vitest';
import { generate, retrieveTask } from './client.js';

const taskId = 'c823e997-ace8-422a-a59a-7480aace2d56';
const assetId = '1322d194-6773-4f85-80e9-243a00cb1d5e';
const input = { prompt: 'A red ceramic cup', confirmed: true };
const modelUrl = 'https://example.com/model.glb?signature=fixture';
const finished = { id: taskId, type: 'generations', finished_at: 1700000200, progress: 100, response: {
  success: true, task_id: taskId, trace_id: 'trace-fixture', data: [{ id: assetId, format: 'GLB', model_url: modelUrl }], cost: { amount: 3, currency: 'credit' }
} };
afterEach(() => vi.unstubAllGlobals());

test('requires confirmation and submits one asynchronous text request', async () => {
  const mock = vi.fn().mockResolvedValue(Response.json({ task_id: taskId }));
  vi.stubGlobal('fetch', mock);
  await expect(generate({ ...input, confirmed: false }, 'fixture-key')).rejects.toThrow('Confirm');
  expect(mock).not.toHaveBeenCalled();
  await expect(generate(input, 'fixture-key')).resolves.toMatchObject({ taskId, status: 'submitted', models: [] });
  expect(mock).toHaveBeenCalledTimes(1);
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe('https://api.acedata.cloud/tripo/generations');
  expect(options.redirect).toBe('error');
  expect(options.headers.Authorization).toBe('Bearer fixture-key');
  expect(JSON.parse(options.body)).toEqual({ action: 'generate', model: 'v3.1-20260211', texture: 'standard', prompt: input.prompt, async: true });
});

test('polls the original task and withholds model artifacts until terminal', async () => {
  const { finished_at: _, ...pending } = finished;
  const mock = vi.fn().mockResolvedValueOnce(Response.json(pending)).mockResolvedValueOnce(Response.json(finished));
  vi.stubGlobal('fetch', mock);
  await expect(retrieveTask(taskId, 'fixture-key')).resolves.toMatchObject({ taskId, status: 'pending', models: [] });
  await expect(retrieveTask(taskId, 'fixture-key')).resolves.toMatchObject({ taskId, status: 'succeeded', traceId: 'trace-fixture', costAmount: 3, costCurrency: 'credit', models: [{ id: assetId, format: 'GLB', modelUrl }] });
  for (const [url, options] of mock.mock.calls) {
    expect(url).toBe('https://api.acedata.cloud/tripo/tasks');
    expect(JSON.parse(options.body)).toEqual({ action: 'retrieve', id: taskId });
  }
});

test('keeps task mismatch, not found, upstream failure and HTTP 403 explicit', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ ...finished, response: { ...finished.response, task_id: assetId } }))
    .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ ...finished, response: { success: false, task_id: taskId } }))
    .mockResolvedValueOnce(Response.json({ error: 'private diagnostics' }, { status: 403 }));
  vi.stubGlobal('fetch', mock);
  await expect(retrieveTask(taskId, 'fixture-key')).rejects.toThrow('different task ID');
  await expect(retrieveTask(taskId, 'fixture-key')).resolves.toMatchObject({ status: 'not_found', models: [] });
  await expect(retrieveTask(taskId, 'fixture-key')).resolves.toMatchObject({ status: 'failed', models: [] });
  await expect(retrieveTask(taskId, 'fixture-key')).rejects.toThrow('HTTP 403');
  expect(mock).toHaveBeenCalledTimes(4);
});
