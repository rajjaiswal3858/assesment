import { existsSync } from 'node:fs';
import express from 'express';
import { MongoClient, ObjectId } from 'mongodb';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { estimate, rules } from './estimate.js';

export function createApp(scenarios) {
  const app = express();
  const publicDir = fileURLToPath(new URL('./public/', import.meta.url));
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8kb' }));
  app.use(express.static(publicDir));
  app.get('/health', (_req, res) => res.json({
    roll_no: process.env.ROLL_NO || 'local',
    problem: 2,
    commit: process.env.RENDER_GIT_COMMIT || 'local',
  }));
  app.get('/api/rules', (_req, res) => res.json({ rules, config }));
  app.post('/api/estimate', (req, res) => res.json(estimate(req.body)));
  app.post('/api/scenarios', async (req, res) => {
    const { workload } = estimate(req.body);
    const name = typeof req.body.name === 'string' ? req.body.name.trim() || 'Untitled scenario' : 'Untitled scenario';
    if (name.length > 80) throw new RangeError('Use a scenario name of 80 characters or fewer.');
    if (!scenarios) return res.status(503).json({ error: 'Scenario storage requires MongoDB.' });
    const result = await scenarios.insertOne({ workload, name, createdAt: new Date() });
    const id = result.insertedId.toHexString();
    res.status(201).json({ id, name, url: '/scenario/' + id });
  });
  app.get('/api/scenarios/:id', async (req, res) => {
    if (!/^[\da-f]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Enter a valid scenario ID.' });
    if (!scenarios) return res.status(503).json({ error: 'Scenario storage requires MongoDB.' });
    const scenario = await scenarios.findOne({ _id: new ObjectId(req.params.id) });
    if (!scenario) return res.status(404).json({ error: 'Scenario not found.' });
    res.json({ id: req.params.id, name: scenario.name, createdAt: scenario.createdAt, ...estimate(scenario.workload) });
  });
  app.get(['/', '/scenario/:id', '/compare', '/how-we-decide'], (_req, res) => res.sendFile(publicDir + 'index.html'));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));
  app.use((err, _req, res, _next) => {
    if (err instanceof RangeError) return res.status(400).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Send valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload is too large.' });
    console.error(err.name);
    res.status(503).json({ error: 'Service unavailable. Try again shortly.' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const uri = process.env.MONGODB_URI;
  if (process.env.RENDER && (!uri || !process.env.ROLL_NO)) throw new Error('Set MONGODB_URI and ROLL_NO on Render.');
  const client = uri ? new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 5000 }) : null;
  const scenarios = client?.db(process.env.MONGODB_DB || 'cloudwise').collection('scenarios');
  const port = Number(process.env.PORT || 3000);
  const server = createApp(scenarios).listen(port, '0.0.0.0', () => console.log('CloudWise listening on port ' + port));
  process.once('SIGTERM', () => server.close(() => void client?.close()));
}