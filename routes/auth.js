const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query, run } = require('../config/database');
const { sendEmail, welcomeEmail } = require('../config/email');
const { redirectIfAuth } = require('../middleware/auth');

// GET /auth/login
router.get('/login', redirectIfAuth, (req, res) => {
  res.render('auth/login', {
    title: 'Sign In',
    user: null,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// POST /auth/login
router.post('/login', redirectIfAuth, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    req.flash('error', 'Email and password are required.');
    return res.redirect('/auth/login');
  }

  const users = query('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
  const user = users[0];

  if (!user || !bcrypt.compareSync(password, user.password)) {
    req.flash('error', 'Invalid email or password.');
    return res.redirect('/auth/login');
  }

  if (user.status === 'suspended') {
    req.flash('error', 'Your account has been suspended. Contact support.');
    return res.redirect('/auth/login');
  }

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar
  };

  const returnTo = req.session.returnTo || null;
  delete req.session.returnTo;

  if (returnTo) return res.redirect(returnTo);

  if (user.role === 'admin') return res.redirect('/admin/dashboard');
  if (user.role === 'employer') return res.redirect('/employer/dashboard');
  return res.redirect('/seeker/dashboard');
});

// GET /auth/register
router.get('/register', redirectIfAuth, (req, res) => {
  res.render('auth/register', {
    title: 'Create Account',
    user: null,
    messages: { error: req.flash('error'), success: req.flash('success') }
  });
});

// POST /auth/register
router.post('/register', redirectIfAuth, async (req, res) => {
  const { name, email, password, confirmPassword, role } = req.body;

  if (!name || !email || !password || !role) {
    req.flash('error', 'All fields are required.');
    return res.redirect('/auth/register');
  }

  if (password !== confirmPassword) {
    req.flash('error', 'Passwords do not match.');
    return res.redirect('/auth/register');
  }

  if (password.length < 6) {
    req.flash('error', 'Password must be at least 6 characters.');
    return res.redirect('/auth/register');
  }

  if (!['seeker', 'employer'].includes(role)) {
    req.flash('error', 'Invalid role selected.');
    return res.redirect('/auth/register');
  }

  const existing = query('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
  if (existing.length > 0) {
    req.flash('error', 'An account with this email already exists.');
    return res.redirect('/auth/register');
  }

  const hashedPassword = bcrypt.hashSync(password, 10);

  try {
    const result = run(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email.toLowerCase(), hashedPassword, role]
    );

    const userId = result.lastID;

    // Create profile records
    if (role === 'employer') {
      run('INSERT INTO companies (user_id, company_name) VALUES (?, ?)', [userId, name + "'s Company"]);
    } else {
      run('INSERT INTO seeker_profiles (user_id) VALUES (?)', [userId]);
    }

    // Send welcome email
   // Send welcome email (WRAPPED PROPERLY)
try {
  const emailTemplate = welcomeEmail(name, role);

  await sendEmail({
    to: email.toLowerCase(),
    subject: emailTemplate.subject,
    html: emailTemplate.html
  });
} catch (err) {
  console.log("Email failed but user was created:", err.message);
}

    // Create welcome notification
    run('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)', [
      userId,
      'Welcome to JobPortal!',
      `Your ${role} account has been created. Complete your profile to get started.`,
      'success'
    ]);

    req.flash('success', 'Account created! Please log in.');
    res.redirect('/auth/login');
  } catch (err) {
    req.flash('error', 'Registration failed. Please try again.');
    res.redirect('/auth/register');
  }
});

// GET /auth/logout
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

module.exports = router;
