# Ace Data Cloud Tripo 3D for FastGPT

![Tripo 3D](logo.png)

Create a Tripo model from text and retrieve the original task. This release uses `v3.1-20260211` with standard texture. It returns delivered model URLs and their file formats. [Tripo API](https://docs.acedata.cloud/openapi/tripo.json)

## Quick start

1. Install the plugin. Configure an [Ace Data Cloud application key](https://platform.acedata.cloud/console/applications) that can submit and retrieve Tripo generation tasks.
2. Add **Generate 3D model**, enter one prompt and enable **Confirm billable generation**. Save the original task ID from the output.
3. Pass the original ID to **Retrieve Tripo task**. A pending result can be checked later with the same ID. The tool exposes HTTPS model URLs only once the task has delivered its files.

If submission is uncertain, check the original application request before retrying. Use Node.js 22+ and pnpm 10. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run type-check`, `pnpm run build`, `pnpm run check`, and `pnpm run pack`. The tests use fixtures.

[Privacy](PRIVACY.md) · [Apache 2.0 license](LICENSE)
