const express = require('express');
const jobsRoutes = require('./jobs');
const jdRoutes = require('./jd');
const resumeRoutes = require('./resume');
const pdfRoutes = require('./pdf');
const applyRoutes = require('./apply');
const coverLetterRoutes = require('./coverLetter');
const pipelineRoutes = require('./pipeline');
const trackingRoutes = require('./tracking');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'autoapply-orchestrator'
  });
});

// n8n can only wake the scheduler. The due time and owner come from PostgreSQL.
router.post('/scheduler/tick',async(req,res,next)=>{
  const secret=process.env.SCHEDULER_SECRET;
  if(!secret || process.env.SCHEDULER_DRIVER!=='n8n' || req.get('x-scheduler-secret')!==secret)return res.sendStatus(403);
  try{
    await require('../../../../packages/portal/src/worker').tick();
    res.json({ok:true});
  }catch(err){next(err)}
});
router.use((req,res,next)=>{
  const secret=process.env.INTERNAL_TOKEN;
  if (!secret || req.get('x-internal-token')!==secret) return res.status(401).json({error:'Internal access required.'});
  next();
});
router.use('/workspace', require('../../../../packages/portal/src/router'));
router.use((req,res,next)=>{
  if (process.env.DEMO_MODE==='true' && req.method!=='GET') return res.status(403).json({error:'Legacy actions disabled in demo mode.'});
  next();
});
router.use('/jobs', jobsRoutes);
router.use('/jd', jdRoutes);
router.use('/resume', resumeRoutes);
router.use('/pdf', pdfRoutes);
router.use('/apply', applyRoutes);
router.use('/cover-letter', coverLetterRoutes);
router.use('/pipeline', pipelineRoutes);
router.use('/tracking', trackingRoutes);

module.exports = router;
