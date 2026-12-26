const { app } = require('./app');
const { env } = require('./config/env');

app.listen(env.port, process.env.BIND_HOST || '127.0.0.1', () => {
  console.log(`AutoApply orchestrator running on http://localhost:${env.port}`);
});
