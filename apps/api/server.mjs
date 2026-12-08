/**
 * Vercel entrypoint. Vercel runs this file as a function and sends every request to the Express
 * app it exports. The API itself is the compiled NestJS build (dist/, from `nest build`), so Nest's
 * decorators and ES modules behave exactly as they do locally.
 */
import express from 'express';
import { createExpressApp } from './dist/serverless.js';

const app = express();
app.disable('x-powered-by');
app.use(await createExpressApp());

export default app;
