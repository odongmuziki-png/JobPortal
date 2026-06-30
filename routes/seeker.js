const express = require('express');
const router = express.Router();
const { query, run } = require('../config/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const seekerAuth = [requireAuth, requireRole('seeker')];

// Dashboard
router.get('/dashboard', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  const profile = query('SELECT * FROM seeker_profiles WHERE user_id = ?', [userId])[0];
  const applications = query(`
    SELECT a.*, j.title as job_title, j.location, j.type, c.company_name, c.logo
    FROM applications a
    JOIN jobs j ON a.job_id = j.id
    JOIN companies c ON j.company_id = c.id
    WHERE a.seeker_id = ?
    ORDER BY a.created_at DESC LIMIT 5
  `, [userId]);

  const saved = query(`
    SELECT COUNT(*) as count FROM saved_jobs WHERE user_id = ?
  `, [userId])[0];

  const stats = {
    applications: query('SELECT COUNT(*) as c FROM applications WHERE seeker_id = ?', [userId])[0]?.c || 0,
    pending: query("SELECT COUNT(*) as c FROM applications WHERE seeker_id = ? AND status='pending'", [userId])[0]?.c || 0,
    interviews: query("SELECT COUNT(*) as c FROM applications WHERE seeker_id = ? AND status='interview'", [userId])[0]?.c || 0,
    saved: saved?.count || 0
  };

  const recentJobs = query(`
    SELECT j.*, c.company_name, c.logo, c.location as company_location
    FROM jobs j JOIN companies c ON j.company_id = c.id
    WHERE j.status = 'active'
    ORDER BY j.created_at DESC LIMIT 6
  `);

  const notifications = query(`
    SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5
  `, [userId]);

  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0", [userId])[0]?.c || 0;

  res.render('seeker/dashboard', {
    title: 'My Dashboard',
    user: req.session.user,
    profile, applications, stats, recentJobs, notifications, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Profile
router.get('/profile', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  const profile = query('SELECT * FROM seeker_profiles WHERE user_id = ?', [userId])[0] || {};
  const user = query('SELECT * FROM users WHERE id = ?', [userId])[0];
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0", [userId])[0]?.c || 0;

  res.render('seeker/profile', {
    title: 'My Profile',
    user: req.session.user,
    profile, userInfo: user, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/profile', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  const { title, bio, skills, experience, education, location, phone, portfolio, availability } = req.body;

  run(`
    UPDATE seeker_profiles 
    SET title=?, bio=?, skills=?, experience=?, education=?, location=?, phone=?, portfolio=?, availability=?
    WHERE user_id=?
  `, [title, bio, skills, experience, education, location, phone, portfolio, availability, userId]);

  if (req.body.name) {
    run('UPDATE users SET name=? WHERE id=?', [req.body.name, userId]);
    req.session.user.name = req.body.name;
  }

  req.flash('success', 'Profile updated successfully!');
  res.redirect('/seeker/profile');
});

// Browse Jobs
router.get('/jobs', seekerAuth, (req, res) => {
  const { search, location, type, category, remote } = req.query;
  let sql = `
    SELECT j.*, c.company_name, c.logo, c.location as company_location
    FROM jobs j JOIN companies c ON j.company_id = c.id
    WHERE j.status = 'active'
  `;
  const params = [];

  if (search) { sql += ' AND (j.title LIKE ? OR j.description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  if (location) { sql += ' AND (j.location LIKE ? OR c.location LIKE ?)'; params.push(`%${location}%`, `%${location}%`); }
  if (type) { sql += ' AND j.type = ?'; params.push(type); }
  if (category) { sql += ' AND j.category = ?'; params.push(category); }
  if (remote === '1') { sql += ' AND j.remote = 1'; }

  sql += ' ORDER BY j.created_at DESC';

  const jobs = query(sql, params);
  const userId = req.session.user.id;
  const savedJobIds = query('SELECT job_id FROM saved_jobs WHERE user_id = ?', [userId]).map(r => r.job_id);
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0", [userId])[0]?.c || 0;
  const categories = query("SELECT DISTINCT category FROM jobs WHERE status='active' AND category IS NOT NULL");

  res.render('seeker/jobs', {
    title: 'Browse Jobs',
    user: req.session.user,
    jobs, savedJobIds, unreadCount, categories,
    filters: { search, location, type, category, remote },
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// View Job
router.get('/jobs/:id', seekerAuth, (req, res) => {
  const job = query(`
    SELECT j.*, c.company_name, c.logo, c.website, c.description as company_desc, c.location as company_location, c.industry, c.company_size
    FROM jobs j JOIN companies c ON j.company_id = c.id
    WHERE j.id = ? AND j.status = 'active'
  `, [req.params.id])[0];

  if (!job) { req.flash('error', 'Job not found.'); return res.redirect('/seeker/jobs'); }

  run('UPDATE jobs SET views = views + 1 WHERE id = ?', [req.params.id]);

  const userId = req.session.user.id;
  const applied = query('SELECT id FROM applications WHERE job_id=? AND seeker_id=?', [req.params.id, userId])[0];
  const saved = query('SELECT id FROM saved_jobs WHERE job_id=? AND user_id=?', [req.params.id, userId])[0];
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0", [userId])[0]?.c || 0;
  const similar = query(`
    SELECT j.*, c.company_name FROM jobs j JOIN companies c ON j.company_id = c.id
    WHERE j.status='active' AND j.id != ? AND (j.category = ? OR j.type = ?) LIMIT 4
  `, [req.params.id, job.category, job.type]);

  res.render('seeker/job-detail', {
    title: job.title,
    user: req.session.user,
    job, applied, saved, unreadCount, similar,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Apply
router.post('/apply/:jobId', seekerAuth, (req, res) => {
  const { jobId } = req.params;
  const { cover_letter } = req.body;
  const userId = req.session.user.id;

  const existing = query('SELECT id FROM applications WHERE job_id=? AND seeker_id=?', [jobId, userId])[0];
  if (existing) { req.flash('error', 'Already applied.'); return res.redirect('/seeker/jobs/' + jobId); }

  const job = query('SELECT j.*, c.company_name, u.email as employer_email, u.name as employer_name FROM jobs j JOIN companies c ON j.company_id=c.id JOIN users u ON j.user_id=u.id WHERE j.id=?', [jobId])[0];
  if (!job) { req.flash('error', 'Job not found.'); return res.redirect('/seeker/jobs'); }

  const profile = query('SELECT * FROM seeker_profiles WHERE user_id=?', [userId])[0];

  run('INSERT INTO applications (job_id, seeker_id, cover_letter, resume) VALUES (?,?,?,?)',
    [jobId, userId, cover_letter, profile?.resume || '']);

  const seeker = req.session.user;

  // Notify employer
  const { sendEmail, applicationReceivedEmail } = require('../config/email');
  const emailTpl = applicationReceivedEmail(job.employer_name, job.title, seeker.name);
  sendEmail({ to: job.employer_email, ...emailTpl });

  run('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)', [
    job.user_id || userId,
    'New Application',
    `${seeker.name} applied for "${job.title}"`,
    'info',
    '/employer/applications'
  ]);

  run('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)', [
    userId,
    'Application Submitted',
    `You applied for "${job.title}" at ${job.company_name}`,
    'success',
    '/seeker/applications'
  ]);

  req.flash('success', 'Application submitted successfully!');
  res.redirect('/seeker/applications');
});

// Save/Unsave job
router.post('/save/:jobId', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  const { jobId } = req.params;
  const existing = query('SELECT id FROM saved_jobs WHERE user_id=? AND job_id=?', [userId, jobId])[0];
  if (existing) {
    run('DELETE FROM saved_jobs WHERE user_id=? AND job_id=?', [userId, jobId]);
  } else {
    run('INSERT INTO saved_jobs (user_id, job_id) VALUES (?,?)', [userId, jobId]);
  }
  res.redirect('back');
});

// Applications
router.get('/applications', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  const applications = query(`
    SELECT a.*, j.title as job_title, j.type, j.location, c.company_name, c.logo
    FROM applications a
    JOIN jobs j ON a.job_id = j.id
    JOIN companies c ON j.company_id = c.id
    WHERE a.seeker_id = ?
    ORDER BY a.created_at DESC
  `, [userId]);
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0", [userId])[0]?.c || 0;

  res.render('seeker/applications', {
    title: 'My Applications',
    user: req.session.user,
    applications, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Saved Jobs
router.get('/saved', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  const savedJobs = query(`
    SELECT j.*, c.company_name, c.logo, s.created_at as saved_at
    FROM saved_jobs s
    JOIN jobs j ON s.job_id = j.id
    JOIN companies c ON j.company_id = c.id
    WHERE s.user_id = ?
    ORDER BY s.created_at DESC
  `, [userId]);
  const unreadCount = query("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0", [userId])[0]?.c || 0;

  res.render('seeker/saved', {
    title: 'Saved Jobs',
    user: req.session.user,
    savedJobs, unreadCount,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Notifications
router.get('/notifications', seekerAuth, (req, res) => {
  const userId = req.session.user.id;
  run('UPDATE notifications SET read=1 WHERE user_id=?', [userId]);
  const notifications = query('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC', [userId]);
  res.render('seeker/notifications', {
    title: 'Notifications',
    user: req.session.user,
    notifications, unreadCount: 0,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

module.exports = router;
