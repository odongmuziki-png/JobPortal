const express = require('express');
const router = express.Router();
const { query, run } = require('../config/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sendEmail, applicationStatusEmail } = require('../config/email');

const empAuth = [requireAuth, requireRole('employer')];

// Dashboard
router.get('/dashboard', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0];
  if (!company) { req.flash('error', 'Please set up your company profile first.'); return res.redirect('/employer/company'); }

  const stats = {
    jobs: query('SELECT COUNT(*) as c FROM jobs WHERE company_id=?', [company.id])[0]?.c || 0,
    activeJobs: query("SELECT COUNT(*) as c FROM jobs WHERE company_id=? AND status='active'", [company.id])[0]?.c || 0,
    applications: query('SELECT COUNT(*) as c FROM applications a JOIN jobs j ON a.job_id=j.id WHERE j.company_id=?', [company.id])[0]?.c || 0,
    pending: query("SELECT COUNT(*) as c FROM applications a JOIN jobs j ON a.job_id=j.id WHERE j.company_id=? AND a.status='pending'", [company.id])[0]?.c || 0
  };

  const recentApps = query(`
    SELECT a.*, j.title as job_title, u.name as seeker_name, u.email as seeker_email, sp.title as seeker_title
    FROM applications a
    JOIN jobs j ON a.job_id=j.id
    JOIN users u ON a.seeker_id=u.id
    LEFT JOIN seeker_profiles sp ON sp.user_id=u.id
    WHERE j.company_id=?
    ORDER BY a.created_at DESC LIMIT 8
  `, [company.id]);

  const activeJobs = query(`
    SELECT j.*, COUNT(a.id) as app_count 
    FROM jobs j LEFT JOIN applications a ON j.id=a.job_id
    WHERE j.company_id=? AND j.status='active'
    GROUP BY j.id ORDER BY j.created_at DESC LIMIT 5
  `, [company.id]);

  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND read=0", [userId])[0]?.c || 0;
  const notifications = query('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 5', [userId]);

  res.render('employer/dashboard', {
    title: 'Employer Dashboard',
    user: req.session.user,
    company, stats, recentApps, activeJobs, unreadCount, notifications,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Company Profile
router.get('/company', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0] || {};
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND read=0", [userId])[0]?.c || 0;
  res.render('employer/company', {
    title: 'Company Profile',
    user: req.session.user,
    company, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/company', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const { company_name, industry, company_size, website, description, location } = req.body;
  const existing = query('SELECT id FROM companies WHERE user_id=?', [userId])[0];
  if (existing) {
    run('UPDATE companies SET company_name=?,industry=?,company_size=?,website=?,description=?,location=? WHERE user_id=?',
      [company_name, industry, company_size, website, description, location, userId]);
  } else {
    run('INSERT INTO companies (user_id,company_name,industry,company_size,website,description,location) VALUES (?,?,?,?,?,?,?)',
      [userId, company_name, industry, company_size, website, description, location]);
  }
  req.flash('success', 'Company profile updated!');
  res.redirect('/employer/company');
});

// Post Job
router.get('/jobs/new', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0];
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND read=0", [userId])[0]?.c || 0;
  res.render('employer/job-form', {
    title: 'Post a Job',
    user: req.session.user,
    company, job: null, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/jobs', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0];
  if (!company) { req.flash('error', 'Set up your company profile first.'); return res.redirect('/employer/company'); }

  const { title, description, requirements, benefits, type, category, location, salary_min, salary_max, currency, remote } = req.body;

  run(`INSERT INTO jobs (company_id, user_id, title, description, requirements, benefits, type, category, location, salary_min, salary_max, currency, remote)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [company.id, userId, title, description, requirements, benefits, type, category, location,
     salary_min || null, salary_max || null, currency || 'USD', remote === '1' ? 1 : 0]);

  run('INSERT INTO notifications (user_id, title, message, type) VALUES (?,?,?,?)', [
    userId, 'Job Posted', `Your job "${title}" has been submitted for review.`, 'info'
  ]);

  req.flash('success', 'Job posted! It will go live after admin approval.');
  res.redirect('/employer/jobs');
});

// My Jobs
router.get('/jobs', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0];
  const jobs = company ? query(`
    SELECT j.*, COUNT(a.id) as app_count
    FROM jobs j LEFT JOIN applications a ON j.id=a.job_id
    WHERE j.company_id=? GROUP BY j.id ORDER BY j.created_at DESC
  `, [company.id]) : [];
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND read=0", [userId])[0]?.c || 0;
  res.render('employer/jobs', {
    title: 'My Jobs',
    user: req.session.user,
    jobs, company, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Edit Job
router.get('/jobs/:id/edit', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0];
  const job = query('SELECT * FROM jobs WHERE id=? AND company_id=?', [req.params.id, company?.id])[0];
  if (!job) { req.flash('error', 'Job not found.'); return res.redirect('/employer/jobs'); }
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND read=0", [userId])[0]?.c || 0;
  res.render('employer/job-form', {
    title: 'Edit Job',
    user: req.session.user,
    company, job, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/jobs/:id', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT id FROM companies WHERE user_id=?', [userId])[0];
  const { title, description, requirements, benefits, type, category, location, salary_min, salary_max, currency, remote } = req.body;

  run(`UPDATE jobs SET title=?,description=?,requirements=?,benefits=?,type=?,category=?,location=?,salary_min=?,salary_max=?,currency=?,remote=?,status='pending'
    WHERE id=? AND company_id=?`,
    [title, description, requirements, benefits, type, category, location,
     salary_min || null, salary_max || null, currency || 'USD', remote === '1' ? 1 : 0, req.params.id, company?.id]);

  req.flash('success', 'Job updated and resubmitted for review.');
  res.redirect('/employer/jobs');
});

// Delete job
router.post('/jobs/:id/delete', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT id FROM companies WHERE user_id=?', [userId])[0];
  run('DELETE FROM jobs WHERE id=? AND company_id=?', [req.params.id, company?.id]);
  req.flash('success', 'Job deleted.');
  res.redirect('/employer/jobs');
});

// Applications
router.get('/applications', empAuth, (req, res) => {
  const userId = req.session.user.id;
  const company = query('SELECT * FROM companies WHERE user_id=?', [userId])[0];
  const { job_id, status } = req.query;
  let sql = `
    SELECT a.*, j.title as job_title, u.name as seeker_name, u.email as seeker_email,
           sp.title as seeker_title, sp.skills, sp.location as seeker_location, sp.resume
    FROM applications a
    JOIN jobs j ON a.job_id=j.id
    JOIN users u ON a.seeker_id=u.id
    LEFT JOIN seeker_profiles sp ON sp.user_id=u.id
    WHERE j.company_id=?
  `;
  const params = [company?.id];
  if (job_id) { sql += ' AND a.job_id=?'; params.push(job_id); }
  if (status) { sql += ' AND a.status=?'; params.push(status); }
  sql += ' ORDER BY a.created_at DESC';

  const applications = query(sql, params);
  const myJobs = company ? query("SELECT id, title FROM jobs WHERE company_id=?", [company.id]) : [];
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND read=0", [userId])[0]?.c || 0;

  res.render('employer/applications', {
    title: 'Applications',
    user: req.session.user,
    applications, myJobs, company, unreadCount,
    filters: { job_id, status },
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Update application status
router.post('/applications/:id/status', empAuth, (req, res) => {
  const { status, employer_notes } = req.body;
  const app = query(`
    SELECT a.*, j.title as job_title, c.company_name, u.email as seeker_email, u.name as seeker_name, u.id as seeker_id
    FROM applications a JOIN jobs j ON a.job_id=j.id JOIN companies c ON j.company_id=c.id JOIN users u ON a.seeker_id=u.id
    WHERE a.id=?
  `, [req.params.id])[0];

  if (!app) { req.flash('error', 'Application not found.'); return res.redirect('/employer/applications'); }

  run('UPDATE applications SET status=?, employer_notes=?, viewed=1 WHERE id=?', [status, employer_notes, req.params.id]);

  // Email seeker
  const emailTpl = applicationStatusEmail(app.seeker_name, app.job_title, app.company_name, status);
  sendEmail({ to: app.seeker_email, ...emailTpl });

  // Notify seeker
  run('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)', [
    app.seeker_id,
    'Application Update',
    `Your application for "${app.job_title}" is now: ${status}`,
    status === 'accepted' || status === 'interview' ? 'success' : status === 'rejected' ? 'error' : 'info',
    '/seeker/applications'
  ]);

  req.flash('success', 'Application status updated and candidate notified.');
  res.redirect('/employer/applications');
});

// Notifications
router.get('/notifications', empAuth, (req, res) => {
  const userId = req.session.user.id;
  run('UPDATE notifications SET read=1 WHERE user_id=?', [userId]);
  const notifications = query('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC', [userId]);
  res.render('employer/notifications', {
    title: 'Notifications',
    user: req.session.user,
    notifications, unreadCount: 0,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

module.exports = router;
