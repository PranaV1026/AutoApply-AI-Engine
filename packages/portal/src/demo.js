'use strict';
const { match, fingerprint } = require('./matching');
const { event, one } = require('./db');
const profile = {
  name: 'Pranav Desai',
  email: 'pranav@example.test',
  phone: '+91 00000 00000',
  location: 'Pune, India',
  summary: 'Software engineer focused on dependable APIs and accessible web applications.',
  skills: 'TypeScript, React, Node.js, JavaScript, SQL, PostgreSQL, AWS, Docker, Git, REST, Python, CSS',
  experience:
    'Software Engineer at Northline Studio\nBuilt a dashboard for tracking shipments and improved API response times through caching.',
  projects: 'Created a job search organizer with React and PostgreSQL.',
  years: '4',
  education: 'Bachelor of Technology in Computer Science',
  certifications: '',
  linkedin: '',
  github: '',
  portfolio: '',
};
const titles = [
  'Backend Developer',
  'Full Stack Engineer',
  'Software Developer',
  'Node.js Developer',
  'Cloud Engineer',
  'Frontend Engineer',
  'Platform Developer',
  'Product Engineer',
  'Data Engineer',
  'DevOps Engineer',
  'React Developer',
  'API Engineer',
  'Product Designer',
  'Data Analyst',
  'QA Engineer',
  'Mobile Developer',
];
const companies = [
  'Orbitly',
  'Forma Labs',
  'Stacklane',
  'Northgrid',
  'Cloudmint',
  'Pennant',
  'Daylight AI',
  'Hexfield',
  'Archwave',
  'Spruce Labs',
  'Cove Systems',
  'Liftline',
  'Kitepath',
  'Riveroak',
  'Bluestock Studio',
  'Campfire Data',
  'Quartzbase',
  'Maple Circuit',
  'Fernlight',
  'Waveloop',
  'Cobalt Hill',
  'Parcelwise',
  'Tandem Oak',
  'Prism Harbor',
];
const needs = [
  'Node.js,PostgreSQL,REST,Redis',
  'React,TypeScript,Node.js,SQL',
  'JavaScript,Python,Git,Docker',
  'Node.js,GraphQL,AWS,SQL',
  'AWS,Docker,Kubernetes,Azure',
  'React,CSS,TypeScript,Next.js',
  'Go,PostgreSQL,Redis',
  'React,Node.js,Figma',
  'Python,SQL,Tableau',
  'Docker,AWS,Kubernetes',
  'React,JavaScript,CSS',
  'REST,Node.js,AWS',
  'Figma,Research,Product design',
  'Excel,Tableau,SQL',
  'Python,Git,Java',
  'React,TypeScript,Java',
];
function sample(i) {
  const n = i % titles.length,
    company = companies[(i + Math.floor(i / titles.length) * 3) % companies.length];
  const title = titles[n],
    skills = needs[n].split(','),
    mode = ['Remote', 'Hybrid', 'Onsite'][i % 3];
  const location = ['Bengaluru', 'Pune', 'Hyderabad', 'Mumbai', 'Chennai'][i % 5] + ', India';
  const salary = 10 + ((i * 7) % 23),
    years = (i % 5) + 1;
  return {
    title,
    company,
    location,
    mode,
    skills,
    years,
    salary,
    currency: 'INR',
    source: 'Demo',
    type: i % 11 === 7 ? 'Contract' : 'Full-time',
    description: `Join ${company} as a ${title} on our ${['payments', 'developer tools', 'collaboration', 'reporting', 'infrastructure'][i % 5]} team. Own features from initial design to release, test changes with teammates and improve existing systems.\n\nWhat you’ll bring\n${years}+ years of relevant experience, working knowledge of ${skills.join(', ')} and clear written communication.\n\nHow we work\n${mode} · ${location}. Flexible hours, mentoring and a learning budget.`,
  };
}
async function seed(c, id, full = false) {
  const u = await one(c, 'SELECT * FROM portal.users WHERE id=$1 AND demo=true FOR UPDATE', [id]);
  if (!u || (await one(c, 'SELECT 1 FROM portal.user_jobs WHERE owner=$1 LIMIT 1', [id]))) return;
  const prefs = {
    titles: 'Backend Developer, Full Stack Engineer',
    locations: 'Pune, Bengaluru',
    mode: 'Remote',
    threshold: '75',
    daily: '10',
    tone: 'Professional',
    template: 'Classic ATS',
  };
  if (full)
    await c.query('UPDATE portal.users SET profile=$1,preferences=$2,step=6 WHERE id=$3', [
      profile,
      prefs,
      id,
    ]);
  const batch =
    full &&
    (await one(
      c,
      'INSERT INTO portal.batches(owner,request_key) VALUES ($1,gen_random_uuid()) RETURNING id',
      [id],
    ));
  for (let i = 0; i < (full ? 72 : 40); i++) {
    const data = sample(i);
    const analysis = match(full ? profile : u.profile, prefs, data);
    analysis.score = [96, 93, 91, 87, 82][i] || Math.max(42, 81 - ((i * 7) % 40));
    analysis.example = true;
    const j = await one(
      c,
      `INSERT INTO portal.user_jobs(owner,fingerprint,data,saved,analysis,created_at)
       VALUES($1,$2,$3,$4,$5,now()-$6*interval '1 hour') RETURNING id`,
      [id, fingerprint(data), data, full && [1, 5, 10, 17].includes(i), analysis, i * 4 + 1],
    );
    if (full && i >= 40) {
      const status = [
        'Interview',
        'Submitted',
        'Under Review',
        'Submitted',
        'Submitted',
        'Rejected',
        'Submitted',
        'Offer',
      ][i % 8];
      const item = await one(
        c,
        `INSERT INTO portal.items(owner,job,batch,status,stage,method,created_at,submitted_at,updated_at,receipt)
        VALUES ($1,$2,$3,$4,'done','Demo',now()-$5*interval '1 hour',now()-$5*interval '1 hour',now()-$5*interval '1 hour',gen_random_uuid()::text) RETURNING id`,
        [id, j.id, batch.id, status, 2 + (i - 40) * 17],
      );
      if (i < 44) await event(c, id, status, data.company + ' · ' + data.title, item.id);
      if (status === 'Interview')
        await c.query(
          `INSERT INTO portal.interviews(owner,job,starts_at,data) VALUES ($1,$2,date_trunc('day',now())+($3*interval '1 day')+interval '10 hours',$4)`,
          [
            id,
            j.id,
            1 + (i - 40) / 4,
            {
              company: data.company,
              title: data.title,
              round: 'Technical interview',
              format: 'Video call',
              zone: 'Asia/Kolkata',
            },
          ],
        );
    }
  }
  if (full) {
    await c.query(
      `INSERT INTO portal.documents(owner,kind,title,body) VALUES ($1,'resume','Master résumé',$2),($1,'letter','Engineering introduction',$3)`,
      [
        id,
        [
          profile.name,
          profile.email,
          profile.summary,
          'Skills',
          profile.skills,
          'Experience',
          profile.experience,
          'Projects',
          profile.projects,
          'Education',
          profile.education,
        ].join('\n\n'),
        'Dear hiring team,\n\nI build dependable APIs and accessible dashboards with React and PostgreSQL. I would welcome the opportunity to discuss your engineering team.\n\nBest,\nPranav',
      ],
    );
    await event(c, id, 'Discovery', 'Five new job matches are ready to review.');
  }
}
module.exports = { seed, profile, sample };
