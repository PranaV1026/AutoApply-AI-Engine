'use strict';
const path = require('path');
const dotenv = require('dotenv');
for (const file of ['.env.portal', '.env'])
  dotenv.config({ path: path.resolve(__dirname, '../../..', file), quiet: true });
module.exports = { demo: process.env.DEMO_MODE === 'true' };
