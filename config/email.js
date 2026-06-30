const nodemailer = require('nodemailer');

// Configure with Ethereal for testing - replace with real SMTP in production
let transporter = null;

async function getTransporter() {
  if (transporter) return transporter;
  
  // For development: use Ethereal (fake SMTP)
  // For production: replace with Gmail/SendGrid/etc config from .env
  if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT || 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });
  } else {
    // Auto-create Ethereal test account
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });
    console.log('📧 Using Ethereal test email:', testAccount.user);
    console.log('📧 View sent emails at: https://ethereal.email');
  }
  
  return transporter;
}

async function sendEmail({ to, subject, html, text }) {
  try {
    const transport = await getTransporter();
    const info = await transport.sendMail({
      from: `"${process.env.SITE_NAME || 'JobPortal'}" <${process.env.EMAIL_USER || 'noreply@jobportal.com'}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]+>/g, '')
    });
    
    // For Ethereal, log preview URL
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log('📧 Email preview:', previewUrl);
    }
    
    return { success: true, messageId: info.messageId, previewUrl };
  } catch (err) {
    console.error('Email error:', err.message);
    return { success: false, error: err.message };
  }
}

// Email Templates
function applicationReceivedEmail(employerName, jobTitle, seekerName) {
  return {
    subject: `New Application for "${jobTitle}"`,
    html: `
      <div style="font-family: 'Inter', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 40px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px; font-weight: 700;">JobPortal</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0; font-size: 14px;">New Application Received</p>
        </div>
        <div style="padding: 40px;">
          <h2 style="color: #f1f5f9; font-size: 22px; margin: 0 0 16px;">Hello ${employerName},</h2>
          <p style="color: #94a3b8; line-height: 1.6; margin: 0 0 24px;">Great news! <strong style="color: #6366f1;">${seekerName}</strong> has applied for your job posting <strong style="color: #6366f1;">"${jobTitle}"</strong>.</p>
          <div style="background: #1e293b; border-radius: 8px; padding: 24px; margin: 24px 0; border-left: 4px solid #6366f1;">
            <p style="color: #94a3b8; margin: 0; font-size: 14px;">Log in to your employer dashboard to review the application, view their resume, and take action.</p>
          </div>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${process.env.SITE_URL || 'http://localhost:3000'}/employer/applications" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; display: inline-block;">View Application</a>
          </div>
        </div>
        <div style="background: #1e293b; padding: 24px; text-align: center;">
          <p style="color: #475569; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JobPortal. All rights reserved.</p>
        </div>
      </div>
    `
  };
}

function applicationStatusEmail(seekerName, jobTitle, companyName, status) {
  const statusColors = { accepted: '#10b981', rejected: '#ef4444', interview: '#f59e0b', pending: '#6366f1' };
  const statusMessages = {
    accepted: '🎉 Congratulations! Your application has been accepted.',
    rejected: 'Thank you for your interest. Unfortunately, your application was not selected at this time.',
    interview: '🎯 Exciting news! You have been shortlisted for an interview.',
    pending: 'Your application is currently under review.'
  };

  return {
    subject: `Application Update: ${jobTitle} at ${companyName}`,
    html: `
      <div style="font-family: 'Inter', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 40px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px; font-weight: 700;">JobPortal</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0; font-size: 14px;">Application Status Update</p>
        </div>
        <div style="padding: 40px;">
          <h2 style="color: #f1f5f9; font-size: 22px; margin: 0 0 16px;">Hello ${seekerName},</h2>
          <p style="color: #94a3b8; line-height: 1.6; margin: 0 0 24px;">${statusMessages[status] || 'Your application status has been updated.'}</p>
          <div style="background: #1e293b; border-radius: 8px; padding: 24px; margin: 24px 0; border-left: 4px solid ${statusColors[status] || '#6366f1'};">
            <div style="display: flex; align-items: center; gap: 12px;">
              <div>
                <p style="color: #94a3b8; margin: 0; font-size: 13px;">Position</p>
                <p style="color: #f1f5f9; margin: 4px 0 0; font-weight: 600;">${jobTitle}</p>
              </div>
            </div>
            <div style="margin-top: 16px;">
              <p style="color: #94a3b8; margin: 0; font-size: 13px;">Company</p>
              <p style="color: #f1f5f9; margin: 4px 0 0; font-weight: 600;">${companyName}</p>
            </div>
            <div style="margin-top: 16px;">
              <p style="color: #94a3b8; margin: 0; font-size: 13px;">Status</p>
              <span style="display: inline-block; background: ${statusColors[status] || '#6366f1'}22; color: ${statusColors[status] || '#6366f1'}; padding: 4px 12px; border-radius: 99px; font-size: 13px; font-weight: 600; margin-top: 4px; text-transform: capitalize;">${status}</span>
            </div>
          </div>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${process.env.SITE_URL || 'http://localhost:3000'}/seeker/applications" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; display: inline-block;">View My Applications</a>
          </div>
        </div>
        <div style="background: #1e293b; padding: 24px; text-align: center;">
          <p style="color: #475569; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JobPortal. All rights reserved.</p>
        </div>
      </div>
    `
  };
}

function welcomeEmail(name, role) {
  return {
    subject: `Welcome to JobPortal, ${name}!`,
    html: `
      <div style="font-family: 'Inter', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 40px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px; font-weight: 700;">JobPortal</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0; font-size: 14px;">Welcome aboard!</p>
        </div>
        <div style="padding: 40px;">
          <h2 style="color: #f1f5f9; font-size: 22px; margin: 0 0 16px;">Hi ${name}, welcome! 🎉</h2>
          <p style="color: #94a3b8; line-height: 1.6; margin: 0 0 24px;">Your account has been created as a <strong style="color: #6366f1;">${role}</strong>. ${role === 'seeker' ? 'Start browsing thousands of job opportunities.' : 'Start posting jobs and finding the best talent.'}</p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${process.env.SITE_URL || 'http://localhost:3000'}" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; display: inline-block;">Get Started</a>
          </div>
        </div>
        <div style="background: #1e293b; padding: 24px; text-align: center;">
          <p style="color: #475569; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JobPortal. All rights reserved.</p>
        </div>
      </div>
    `
  };
}

module.exports = { sendEmail, applicationReceivedEmail, applicationStatusEmail, welcomeEmail };
