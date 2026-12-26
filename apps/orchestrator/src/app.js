require('../../../packages/portal/src/env');
const express = require('express');
const { requestLogger } = require('./middleware/logger');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const apiRoutes = require('./routes');

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));
app.use(requestLogger);

app.get('/', (req, res) => {
  res.status(200).json({
    service: 'autoapply-orchestrator',
    status: 'ok',
    health: '/api/health',
    apiBase: '/api'
  });
});

if (process.env.DEMO_MODE === 'true') {
  app.get('/api/demo/jobs', require('./demoFeed').demoJobs);
}
app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = {
  app
};
