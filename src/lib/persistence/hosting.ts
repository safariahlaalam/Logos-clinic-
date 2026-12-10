// Serverless hosting (Vercel / AWS Lambda): the app folder is read-only, so
// state that a clinic PC keeps in data/ files must live in cloud documents.
export function isHostedReadOnly(): boolean {
  return Boolean(process.env.VERCEL || process.env.LAMBDA_TASK_ROOT) || process.cwd().startsWith('/var/task');
}
