function requireAuth(req, res, next) {
  if (!req.session.user) {
    req.session.returnTo = req.originalUrl;
    req.flash('error', 'Please log in to continue.');
    return res.redirect('/auth/login');
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.redirect('/auth/login');
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).render('error', {
        user: req.session.user,
        title: 'Access Denied',
        message: 'You do not have permission to access this page.',
        code: 403
      });
    }
    next();
  };
}

function redirectIfAuth(req, res, next) {
  if (req.session.user) {
    const role = req.session.user.role;
    if (role === 'admin') return res.redirect('/admin/dashboard');
    if (role === 'employer') return res.redirect('/employer/dashboard');
    return res.redirect('/seeker/dashboard');
  }
  next();
}

module.exports = { requireAuth, requireRole, redirectIfAuth };
