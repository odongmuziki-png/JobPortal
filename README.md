# ⚡ JobPortal — Full-Stack Job Board Application

A modern, full-stack job board web application with three role-based portals — **Job Seekers**, **Employers**, and **Admin** — built with Node.js, Express, and EJS. Features real authentication, email notifications, application tracking, and a polished dark-themed UI.

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.18-000000?logo=express&logoColor=white)

---

## ✨ Features

### 🎯 Job Seekers
- Browse and filter jobs by keyword, location, type, category, and remote-only
- View detailed job listings with company info
- Apply with a cover letter (one-click application)
- Save/bookmark jobs for later
- Track all applications and their status (pending, interview, accepted, rejected)
- Manage a complete profile (skills, experience, education, bio, resume link)
- Receive email + in-app notifications when application status changes

### 🏢 Employers
- Set up a company profile (industry, size, website, description, location)
- Post, edit, and delete job listings
- Review applications per job with candidate details and cover letters
- Update application status (pending → interview → accepted/rejected)
- Automatic email notification to candidates on every status change
- Dashboard with stats: total jobs, active jobs, applications, pending reviews

### 🛡️ Admin
- Full dashboard with platform-wide stats
- Approve or reject job postings before they go live
- Manage all users (seekers + employers): suspend, activate, or delete
- Verify/unverify companies
- View all applications across the platform
- Create additional admin accounts

### 📧 Email & Notifications
- Welcome email on registration
- Email to employer when a candidate applies
- Email to candidate when application status changes
- In-app notification center for both seekers and employers
- Uses **Ethereal** (fake SMTP) automatically in development — no setup needed
- Drop in real SMTP credentials (Gmail, SendGrid, etc.) via `.env` for production

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js + Express |
| Templating | EJS |
| Database | `sql.js` (pure JavaScript SQLite — **no native build tools required**) |
| Auth | bcryptjs (password hashing) + express-session |
| Email | nodemailer + Ethereal (dev) / SMTP (prod) |
| Flash messages | connect-flash |
| Styling | Hand-written modern CSS (dark theme, CSS variables, responsive) |

> **Why sql.js instead of `sqlite3`/`better-sqlite3`?** Those packages require native binary compilation which frequently fails depending on your OS/Node version. `sql.js` is pure JavaScript (compiled to WASM) and works everywhere out of the box — no `node-gyp`, no build tools, no headaches.

---

## 🚀 Getting Started (VS Code / Local Machine)

### 1. Prerequisites
- [Node.js](https://nodejs.org/) v18 or higher installed
- A code editor like VS Code

### 2. Install dependencies
Open the project folder in VS Code, open a terminal (`` Ctrl+` ``), and run:

```bash
npm install
```

### 3. Configure environment (optional)
A `.env` file is already included with sensible defaults. To customize, edit `.env`:

```env
PORT=3000
SESSION_SECRET=change-this-to-a-random-secret-string-in-production
SITE_URL=http://localhost:3000
SITE_NAME=JobPortal
NODE_ENV=development
```

**You don't need to configure email to test the app.** In development, the app automatically creates a free Ethereal test inbox and prints a preview link in your terminal every time an email is sent.

### 4. Run the app

```bash
npm start
```

You should see:

```
✅ Admin seeded: admin@jobportal.com / admin123
✅ Sample data seeded
   Employer: employer@techcorp.com / password123
   Seeker:   seeker@example.com / password123

🚀 JobPortal running at http://localhost:3000
```

### 5. Open in your browser

Go to **http://localhost:3000**

For auto-restart during development, use:
```bash
npm run dev
```
(requires `nodemon`, already included in devDependencies)

---

## 🔑 Demo Accounts

The app auto-seeds these accounts on first run (database is created at `data/jobportal.db`):

| Role | Email | Password |
|---|---|---|
| 🛡️ Admin | `admin@jobportal.com` | `admin123` |
| 🏢 Employer | `employer@techcorp.com` | `password123` |
| 🎯 Seeker | `seeker@example.com` | `password123` |

5 sample jobs are also pre-loaded so you can explore immediately.

To start with a completely clean database, just delete the `data/` folder and restart the server.

---

## 📧 Setting Up Real Email (Production)

By default, emails are sent to a free **Ethereal** test inbox (nothing real is delivered — perfect for development). To send real emails:

1. Open `.env`
2. Uncomment and fill in SMTP credentials, for example with **Gmail**:

```env
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-16-character-app-password
```

> For Gmail you need an **App Password** (not your regular password): enable 2-Factor Authentication, then generate one at https://myaccount.google.com/apppasswords

Or with **SendGrid**:
```env
EMAIL_HOST=smtp.sendgrid.net
EMAIL_PORT=587
EMAIL_USER=apikey
EMAIL_PASS=your-sendgrid-api-key
```

Restart the server after editing `.env`.

---

## 📁 Project Structure

```
jobportal/
├── server.js              # App entry point, seeding, routing setup
├── package.json
├── .env                    # Environment config (already filled with defaults)
├── config/
│   ├── database.js         # sql.js database layer (schema + query helpers)
│   └── email.js             # Nodemailer setup + HTML email templates
├── middleware/
│   └── auth.js              # requireAuth, requireRole, redirectIfAuth
├── routes/
│   ├── auth.js               # Login, register, logout
│   ├── seeker.js              # Seeker dashboard, jobs, applications, profile
│   ├── employer.js            # Employer dashboard, jobs, applications, company
│   └── admin.js                # Admin dashboard, user/job/company management
├── views/
│   ├── home.ejs               # Public landing page
│   ├── error.ejs
│   ├── auth/                   # Login & register pages
│   ├── seeker/                  # All seeker-facing pages
│   ├── employer/                 # All employer-facing pages
│   ├── admin/                     # All admin-facing pages
│   └── partials/                   # Shared header, footer, sidebars, flash messages
├── public/
│   ├── css/style.css                # Full design system (dark theme)
│   └── js/main.js                    # Small client-side enhancements
├── uploads/                           # Reserved for future file uploads (resumes, logos)
└── data/                               # SQLite database file (auto-created, gitignored)
```

---

## 🗄️ Database Schema

The app uses 7 tables, auto-created on first run:

- **users** — all accounts (seeker/employer/admin), with role & status (active/suspended)
- **companies** — one per employer, with verification flag
- **seeker_profiles** — extended profile info for job seekers
- **jobs** — job postings with approval workflow (pending → active/rejected)
- **applications** — links seekers to jobs, with status & employer notes
- **notifications** — in-app notification feed per user
- **saved_jobs** — bookmarked jobs per seeker

---

## 🔄 Core Workflows

1. **Registration** → Welcome email sent → Profile/Company record auto-created
2. **Employer posts a job** → Status = `pending` → Awaits admin approval
3. **Admin approves job** → Status = `active` → Job appears in seeker search + employer notified
4. **Seeker applies** → Application created → Employer emailed + notified in-app
5. **Employer updates application status** → Seeker emailed + notified in-app instantly

---

## 🧩 Customization Tips

- **Change the color theme**: edit the CSS variables at the top of `public/css/style.css` (`:root { --primary: ...; }`)
- **Add more job categories**: edit the category array in `views/employer/job-form.ejs`
- **Add resume file uploads**: `express-fileupload` is already installed; wire it into `routes/seeker.js` profile route and save to `/uploads`
- **Switch to a different database**: the entire DB layer is isolated in `config/database.js` — swap it for PostgreSQL/MySQL without touching route files (just keep the same `query()`/`run()` function signatures)

---

## ⚠️ Troubleshooting

**"Cannot find module..." errors** → Run `npm install` again, make sure you're in the project root.

**Port 3000 already in use** → Change `PORT` in `.env`, or stop the other process.

**Emails aren't arriving** → In dev mode, no real email is sent — check your terminal for a `📧 Email preview:` link, or just check the in-app notification bell instead. For real email, see the "Setting Up Real Email" section above.

**Database seems stuck/corrupted** → Stop the server, delete the `data/` folder, and restart — it will reseed automatically.

---

## 📜 License

This project was built as a custom deliverable. Feel free to use, modify, and extend it for your own purposes.

---

**Enjoy your new Job Portal! 🚀**
