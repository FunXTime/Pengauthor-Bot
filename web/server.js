import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../lib/utils.js';

const app = express();
const port = process.env.PORT || 10000;
const pagePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'page.html'
);

app.get('/', (req, res) => {
  res.sendFile(pagePath, (error) => {
    if (error) {
      logger.error(`Failed to send webpage: ${error.message}`);
      if (!res.headersSent) res.status(500).send('Something went wrong!');
    }
  });
});

export function startServer() {
  app.listen(port, '0.0.0.0', () => {
    logger.info(`Started auxiliary web server (port ${port})`);
  });
}
