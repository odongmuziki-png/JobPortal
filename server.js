require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const methodOverride = require('method-override');
const fileUpload = require('express-fileupload');
const path = require('path');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(fileUpload({ limits: { fileSize: 5 * 1024 * 1024 } }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'jobportal-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

app.use(flash());

// Local variables
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.flash = {
    success: req.flash('success'),
    error: req.flash('error')
  };
  next();
});

// Database init + seed admin
const { getDb, query, run } = require('./config/database');

async function init() {
  await getDb();
  
  // Seed admin if not exists
  const admin = query("SELECT id FROM users WHERE role='admin'");
  if (admin.length === 0) {
    const hashed = bcrypt.hashSync('admin123', 10);
    run("INSERT INTO users (name, email, password, role) VALUES (?,?,?,?)",
      ['Admin', 'admin@jobportal.com', hashed, 'admin']);
    console.log('✅ Admin seeded: admin@jobportal.com / admin123');
  }

  // Seed sample data if no jobs
  const jobs = query("SELECT id FROM jobs LIMIT 1");
  if (jobs.length === 0) {
    seedSampleData();
  }
}

function seedSampleData() {
  // Create sample employer
  const hashed = bcrypt.hashSync('password123', 10);
  const empResult = run("INSERT INTO users (name, email, password, role) VALUES (?,?,?,?)",
    ['TechCorp HR', 'employer@techcorp.com', hashed, 'employer']);
  const empId = empResult.lastID;

  const compResult = run("INSERT INTO companies (user_id, company_name, industry, company_size, website, description, location, verified) VALUES (?,?,?,?,?,?,?,?)",
    [empId, 'TechCorp Inc.', 'Technology', '50-200', 'https://techcorp.com',
     'TechCorp is a leading software company building next-gen solutions.', 'San Francisco, CA', 1]);
  const compId = compResult.lastID;

  // Sample jobs
  const sampleJobs = [
    ['Senior React Developer', 'We are looking for an experienced React developer to join our growing team. You will build scalable web applications and lead frontend development efforts.', 'React, TypeScript, Node.js, 3+ years experience', 'Health insurance, 401k, Remote work', 'full-time', 'Technology', 'San Francisco, CA', 120000, 160000, 1],
    ['UI/UX Designer', 'Join our design team to create beautiful, user-centric digital experiences for millions of users worldwide.', 'Figma, Adobe XD, 2+ years experience, Portfolio required', 'Health insurance, Stock options', 'full-time', 'Design', 'New York, NY', 90000, 120000, 0],
    ['DevOps Engineer', 'Manage cloud infrastructure, CI/CD pipelines, and ensure high availability of our platform.', 'AWS/GCP, Kubernetes, Docker, Terraform', 'Full benefits, Remote option', 'full-time', 'Engineering', 'Austin, TX', 110000, 150000, 1],
    ['Product Manager', 'Lead product strategy and roadmap for our core platform products working with cross-functional teams.', '3+ years PM experience, Agile methodology, Data-driven mindset', 'Equity, Health, PTO', 'full-time', 'Product', 'San Francisco, CA', 130000, 180000, 0],
    ['Part-time Content Writer', 'Write engaging technical blog posts, documentation, and marketing content.', 'Excellent writing skills, Tech background preferred', 'Flexible hours, Remote', 'part-time', 'Marketing', 'Remote', 25, 40, 1],
  ];

  for (const [title, description, requirements, benefits, type, category, location, salary_min, salary_max, remote] of sampleJobs) {
    run(`INSERT INTO jobs (company_id, user_id, title, description, requirements, benefits, type, category, location, salary_min, salary_max, currency, remote, status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [compId, empId, title, description, requirements, benefits, type, category, location, salary_min, salary_max, 'USD', remote, 'active']);
  }

  // Create sample seeker
  const seekerResult = run("INSERT INTO users (name, email, password, role) VALUES (?,?,?,?)",
    ['Alex Johnson', 'seeker@example.com', hashed, 'seeker']);
  const seekerId = seekerResult.lastID;

  run("INSERT INTO seeker_profiles (user_id, title, bio, skills, experience, education, location, availability) VALUES (?,?,?,?,?,?,?,?)",
    [seekerId, 'Full Stack Developer', 'Passionate developer with 4 years of experience building web applications.',
     'React, Node.js, Python, PostgreSQL, Docker', '4 years at startup, 2 years freelance',
     'BSc Computer Science, State University 2020', 'San Francisco, CA', 'immediate']);

  console.log('✅ Sample data seeded');
  console.log('   Employer: employer@techcorp.com / password123');
  console.log('   Seeker:   seeker@example.com / password123');
}

// Routes
app.use('/auth', require('./routes/auth'));
app.use('/seeker', require('./routes/seeker'));
app.use('/employer', require('./routes/employer'));
app.use('/admin', require('./routes/admin'));

// Home
app.get('/', (req, res) => {
  const featuredJobs = query(`
    SELECT j.*, c.company_name, c.logo, c.location as company_location
    FROM jobs j JOIN companies c ON j.company_id=c.id
    WHERE j.status='active' ORDER BY j.created_at DESC LIMIT 8
  `);
  const stats = {
    jobs: query("SELECT COUNT(*) as c FROM jobs WHERE status='active'")[0]?.c || 0,
    companies: query("SELECT COUNT(*) as c FROM companies")[0]?.c || 0,
    seekers: query("SELECT COUNT(*) as c FROM users WHERE role='seeker'")[0]?.c || 0
  };
  const categories = query("SELECT category, COUNT(*) as count FROM jobs WHERE status='active' GROUP BY category ORDER BY count DESC LIMIT 8");
  res.render('home', { title: 'JobPortal - Find Your Dream Job', featuredJobs, stats, categories, user: req.session.user });
});

// Error handler
app.use((req, res) => {
  res.status(404).render('error', { title: '404 Not Found', message: 'Page not found.', code: 404, user: req.session.user });
});

init().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🚀 JobPortal running at http://localhost:${PORT}`);
    console.log(`📧 Admin login: admin@jobportal.com / admin123`);
  });
});
