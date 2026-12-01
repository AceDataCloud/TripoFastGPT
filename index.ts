import { createToolHandler, defineToolSet, type InputSchemaMetaType, type OutputSchemaMetaType, type SecretSchemaMetaType } from '@fastgpt-plugin/sdk-factory';
import z from 'zod';
import { formats, generate, retrieveTask, states } from './src/client.ts';

const secretSchema = z.object({
  apiKey: z.string().min(1).meta({ title: 'Ace Data Cloud API key', description: 'Application key without Bearer.', isSecret: true } satisfies SecretSchemaMetaType)
});
const outputSchema = z.object({
  taskId: z.string().meta({ title: 'Original task ID' } satisfies OutputSchemaMetaType),
  status: z.enum(states).meta({ title: 'Task status' } satisfies OutputSchemaMetaType),
  progress: z.number().nullable().meta({ title: 'Task progress' } satisfies OutputSchemaMetaType),
  models: z.array(z.object({ id: z.string(), modelUrl: z.string(), previewUrl: z.string(), format: z.enum(formats), container: z.enum(['', 'ZIP']) })).meta({ title: 'Delivered models' } satisfies OutputSchemaMetaType),
  traceId: z.string().meta({ title: 'Trace ID' } satisfies OutputSchemaMetaType),
  costAmount: z.number().nullable().meta({ title: 'Reported cost' } satisfies OutputSchemaMetaType),
  costCurrency: z.string().meta({ title: 'Reported cost unit' } satisfies OutputSchemaMetaType)
});
const submit = createToolHandler({
  secretSchema, outputSchema,
  inputSchema: z.object({
    prompt: z.string().trim().min(1).max(1024).meta({ title: '3D model prompt', isToolParam: true } satisfies InputSchemaMetaType),
    confirmed: z.boolean().default(false).meta({ title: 'Confirm billable generation', description: 'Enable before submitting one Tripo task.' } satisfies InputSchemaMetaType)
  }),
  handler: async (input, ctx) => generate(input, ctx.secrets?.apiKey ?? '')
});
const retrieve = createToolHandler({
  secretSchema, outputSchema,
  inputSchema: z.object({ taskId: z.string().trim().uuid().meta({ title: 'Original Tripo task ID', isToolParam: true } satisfies InputSchemaMetaType) }),
  handler: async (input, ctx) => retrieveTask(input.taskId, ctx.secrets?.apiKey ?? '')
});

export default defineToolSet({
  manifest: {
    pluginId: 'acedataTripo',
    version: '0.1.1',
    name: { en: 'Ace Data Cloud Tripo 3D', 'zh-CN': 'Ace Data Cloud Tripo 3D' },
    description: { en: 'Create a Tripo 3D model from text and retrieve the original task.', 'zh-CN': '根据文本生成 Tripo 3D 模型并查询原任务。' },
    versionDescription: { en: 'Update bundled Zod to 4.6.6', 'zh-CN': '升级包内 Zod 至 4.6.6' },
    author: 'Ace Data Cloud',
    repoUrl: 'https://github.com/AceDataCloud/TripoFastGPT',
    tutorialUrl: 'https://github.com/AceDataCloud/TripoFastGPT#quick-start',
    tags: ['multimodal'],
    permission: []
  },
  secretSchema,
  children: [
    {
      id: 'generate', name: { en: 'Generate 3D model', 'zh-CN': '生成 3D 模型' },
      description: { en: 'Submit one confirmed text-to-3D job and return its task ID.', 'zh-CN': '确认后提交一次文本生成任务并返回原任务 ID。' },
      toolDescription: 'Submit once after confirmation. Use Retrieve task for progress and files.', handler: submit
    },
    {
      id: 'retrieveTask', name: { en: 'Retrieve Tripo task', 'zh-CN': '查询 Tripo 原任务' },
      description: { en: 'Read an existing generation task and the delivered models.', 'zh-CN': '查询已有生成任务，读取完成的模型文件。' },
      toolDescription: 'Poll an existing generation by its original ID. This does not start another generation.', handler: retrieve
    }
  ]
});
