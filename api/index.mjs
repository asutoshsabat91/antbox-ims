import { createRequestHandler } from "../server/index.mjs";

// Vercel Serverless Function entry point (handles all /api/* requests)
const handler = createRequestHandler({ serveStatic: false });

export default async function vercelHandler(req, res) {
  return handler(req, res);
}
