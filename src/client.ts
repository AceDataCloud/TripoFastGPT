const base = 'https://api.acedata.cloud/tripo';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const formats = ['GLB', 'STL', 'OBJ', 'FBX', 'USDZ', '3MF'] as const;
export const states = ['submitted', 'pending', 'succeeded', 'failed', 'not_found'] as const;
type Model = { id: string; format: typeof formats[number]; modelUrl: string; previewUrl: string; container: '' | 'ZIP' };
export type TaskOutput = { taskId: string; status: typeof states[number]; progress: number | null; models: Model[]; traceId: string; costAmount: number | null; costCurrency: string };

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
function text(value: unknown): string { return typeof value === 'string' ? value : ''; }
function number(value: unknown): number | null { return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null; }
function https(value: unknown): string {
  if (typeof value !== 'string' || value.length > 8192) return '';
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? value : ''; } catch { return ''; }
}
function taskOutput(taskId: string, status: TaskOutput['status'], traceId = '', progress: number | null = null): TaskOutput {
  return { taskId, status, progress, models: [], traceId, costAmount: null, costCurrency: '' };
}
async function post(route: '/generations' | '/tasks', body: object, apiKey: string) {
  const key = apiKey.trim();
  if (!key || /^Bearer\s/i.test(key)) throw new Error('Enter the application API key without the Bearer prefix.');
  let response: Response;
  try {
    response = await fetch(base + route, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(35000) });
  } catch {
    throw new Error('Could not confirm the Tripo request. Check the original application request before retrying.');
  }
  if (!response.ok) throw new Error(`Ace Data Cloud HTTP ${response.status}. Check application access and the original request.`);
  let data: unknown;
  try { data = await response.json(); } catch { throw new Error('Ace Data Cloud returned invalid JSON.'); }
  const value = object(data);
  if (!value) throw new Error('Ace Data Cloud returned an unexpected Tripo response.');
  return { value, traceId: response.headers.get('x-trace-id') ?? '' };
}

export async function generate(input: { prompt: string; confirmed: boolean }, apiKey: string): Promise<TaskOutput> {
  const prompt = input.prompt.trim();
  if (!prompt || prompt.length > 1024) throw new Error('Enter a prompt of 1–1024 characters.');
  if (!input.confirmed) throw new Error('Confirm the billable generation before submitting a task.');
  const { value, traceId } = await post('/generations', { action: 'generate', model: 'v3.1-20260211', texture: 'standard', prompt, async: true }, apiKey);
  const id = text(value.task_id);
  if (value.success === false || !uuid.test(id)) throw new Error('Tripo did not return a usable task ID. Check the original request before retrying.');
  return taskOutput(id.toLowerCase(), 'submitted', text(value.trace_id) || traceId);
}

export async function retrieveTask(taskId: string, apiKey: string): Promise<TaskOutput> {
  const id = taskId.trim().toLowerCase();
  if (!uuid.test(id)) throw new Error('Enter the original Tripo task ID.');
  const { value, traceId } = await post('/tasks', { action: 'retrieve', id }, apiKey);
  if (!Object.keys(value).length) return taskOutput(id, 'not_found', traceId);
  const response = object(value.response);
  if (value.id !== id || value.type !== 'generations' || (response?.task_id !== undefined && response.task_id !== id)) {
    throw new Error('Tripo returned a different task ID or operation.');
  }
  const trace = text(response?.trace_id) || text(value.trace_id) || traceId;
  const progress = number(value.progress);
  if (number(value.finished_at) === null) return taskOutput(id, 'pending', trace, progress);
  if (response?.success === false) return taskOutput(id, 'failed', trace, progress);
  if (response?.success !== true || response.task_id !== id || !Array.isArray(response.data) || !response.data.length) {
    throw new Error('Tripo did not return a delivered model for the original task.');
  }
  const models: Model[] = response.data.map(item => {
    const model = object(item);
    const format = formats.find(name => name === model?.format);
    const modelUrl = https(model?.model_url);
    if (!model || !uuid.test(text(model.id)) || !format || !modelUrl) throw new Error('Tripo returned an invalid delivered model.');
    return { id: text(model.id), format, modelUrl, previewUrl: https(model.image_url), container: model.container === 'ZIP' ? 'ZIP' : '' };
  });
  const cost = object(response.cost);
  return { ...taskOutput(id, 'succeeded', trace, progress), models, costAmount: number(cost?.amount), costCurrency: text(cost?.currency) };
}
