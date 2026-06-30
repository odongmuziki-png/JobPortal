const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query, run } = require('../config/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const adminAuth = [requireAuth, requireRole('admin')];

// Dashboard
router.get('/dashboard', adminAuth, (req, res) => {
  const stats = {
    users: query("SELECT COUNT(*) as c FROM users WHERE role != 'admin'")[0]?.c || 0,
    seekers: query("SELECT COUNT(*) as c FROM users WHERE role='seeker'")[0]?.c || 0,
    employers: query("SELECT COUNT(*) as c FROM users WHERE role='employer'")[0]?.c || 0,
    jobs: query("SELECT COUNT(*) as c FROM jobs")[0]?.c || 0,
    activeJobs: query("SELECT COUNT(*) as c FROM jobs WHERE status='active'")[0]?.c || 0,
    pendingJobs: query("SELECT COUNT(*) as c FROM jobs WHERE status='pending'")[0]?.c || 0,
    applications: query("SELECT COUNT(*) as c FROM applications")[0]?.c || 0,
    companies: query("SELECT COUNT(*) as c FROM companies")[0]?.c || 0
  };

  const recentUsers = query("SELECT * FROM users WHERE role != 'admin' ORDER BY created_at DESC LIMIT 8");
  const pendingJobs = query(`
    SELECT j.*, c.company_name, u.name as employer_name
    FROM jobs j JOIN companies c ON j.company_id=c.id JOIN users u ON j.user_id=u.id
    WHERE j.status='pending' ORDER BY j.created_at DESC LIMIT 5
  `);
  const recentApps = query(`
    SELECT a.*, j.title as job_title, u.name as seeker_name, c.company_name
    FROM applications a JOIN jobs j ON a.job_id=j.id JOIN users u ON a.seeker_id=u.id JOIN companies c ON j.company_id=c.id
    ORDER BY a.created_at DESC LIMIT 5
  `);

  res.render('admin/dashboard', {
    title: 'Admin Dashboard',
    user: req.session.user,
    stats, recentUsers, pendingJobs, recentApps,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Users Management
router.get('/users', adminAuth, (req, res) => {
  const { role, status, search } = req.query;
  let sql = "SELECT u.*, c.company_name FROM users u LEFT JOIN companies c ON c.user_id=u.id WHERE 1=1";
  const params = [];
  if (role) { sql += " AND u.role=?"; params.push(role); }
  if (status) { sql += " AND u.status=?"; params.push(status); }
  if (search) { sql += " AND (u.name LIKE ? OR u.email LIKE ?)"; params.push(`%${search}%`, `%${search}%`); }
  sql += " ORDER BY u.created_at DESC";
  const users = query(sql, params);
  res.render('admin/users', {
    title: 'Manage Users',
    user: req.session.user,
    users, filters: { role, status, search },
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/users/:id/status', adminAuth, (req, res) => {
  const { status } = req.body;
  run('UPDATE users SET status=? WHERE id=?', [status, req.params.id]);
  req.flash('success', 'User status updated.');
  res.redirect('/admin/users');
});

router.post('/users/:id/delete', adminAuth, (req, res) => {
  run('DELETE FROM users WHERE id=?', [req.params.id]);
  req.flash('success', 'User deleted.');
  res.redirect('/admin/users');
});

// Jobs Management
router.get('/jobs', adminAuth, (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT j.*, c.company_name, u.name as employer_name, COUNT(a.id) as app_count
    FROM jobs j JOIN companies c ON j.company_id=c.id JOIN users u ON j.user_id=u.id
    LEFT JOIN applications a ON j.id=a.job_id
    WHERE 1=1
  `;
  const params = [];
  if (status) { sql += " AND j.status=?"; params.push(status); }
  sql += " GROUP BY j.id ORDER BY j.created_at DESC";
  const jobs = query(sql, params);
  res.render('admin/jobs', {
    title: 'Manage Jobs',
    user: req.session.user,
    jobs, filters: { status },
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/jobs/:id/status', adminAuth, (req, res) => {
  const { status } = req.body;
  const job = query('SELECT j.*, u.name as employer_name, u.email as employer_email FROM jobs j JOIN users u ON j.user_id=u.id WHERE j.id=?', [req.params.id])[0];
  if (job) {
    run('UPDATE jobs SET status=? WHERE id=?', [status, req.params.id]);
    run('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)', [
      job.user_id,
      `Job ${status === 'active' ? 'Approved' : 'Status Updated'}`,
      `Your job "${job.title}" has been ${status === 'active' ? 'approved and is now live!' : 'set to ' + status}`,
      status === 'active' ? 'success' : 'info',
      '/employer/jobs'
    ]);
  }
  req.flash('success', 'Job status updated.');
  res.redirect('/admin/jobs');
});

router.post('/jobs/:id/delete', adminAuth, (req, res) => {
  run('DELETE FROM jobs WHERE id=?', [req.params.id]);
  req.flash('success', 'Job deleted.');
  res.redirect('/admin/jobs');
});

// Companies
router.get('/companies', adminAuth, (req, res) => {
  const companies = query(`
    SELECT c.*, u.name as owner_name, u.email as owner_email, COUNT(j.id) as job_count
    FROM companies c JOIN users u ON c.user_id=u.id
    LEFT JOIN jobs j ON j.company_id=c.id
    GROUP BY c.id ORDER BY c.created_at DESC
  `);
  res.render('admin/companies', {
    title: 'Manage Companies',
    user: req.session.user,
    companies,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/companies/:id/verify', adminAuth, (req, res) => {
  const { verified } = req.body;
  run('UPDATE companies SET verified=? WHERE id=?', [verified === '1' ? 1 : 0, req.params.id]);
  req.flash('success', 'Company verification updated.');
  res.redirect('/admin/companies');
});

// Applications overview
router.get('/applications', adminAuth, (req, res) => {
  const applications = query(`
    SELECT a.*, j.title as job_title, c.company_name, u.name as seeker_name
    FROM applications a JOIN jobs j ON a.job_id=j.id JOIN companies c ON j.company_id=c.id JOIN users u ON a.seeker_id=u.id
    ORDER BY a.created_at DESC
  `);
  res.render('admin/applications', {
    title: 'All Applications',
    user: req.session.user,
    applications,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// Settings / Create admin
router.get('/settings', adminAuth, (req, res) => {
  res.render('admin/settings', {
    title: 'Settings',
    user: req.session.user,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

router.post('/settings/create-admin', adminAuth, (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) { req.flash('error', 'All fields required.'); return res.redirect('/admin/settings'); }
  const existing = query('SELECT id FROM users WHERE email=?', [email])[0];
  if (existing) { req.flash('error', 'Email already in use.'); return res.redirect('/admin/settings'); }
  const hashed = bcrypt.hashSync(password, 10);
  run('INSERT INTO users (name, email, password, role) VALUES (?,?,?,?)', [name, email, hashed, 'admin']);
  req.flash('success', 'Admin account created.');
  res.redirect('/admin/settings');
});

module.exports = router;
