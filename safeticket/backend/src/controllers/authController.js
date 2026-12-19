const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { pool } = require('../config/db');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { hashToken } = require('../utils/hashUtil');
const { createNotification } = require('../utils/notificationHelper');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(password) {
  // Matches SE-WT Project Report EP/BVA specification: 8-20 characters
  if (typeof password !== 'string' || password.length < 8 || password.length > 20) {
    return 'Password must be between 8 and 20 characters long.';
  }
  return null;
}

function signUserToken(user) {
  return jwt.sign(
    { userId: user.user_id, role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

exports.register = async (req, res, next) => {
  try {
    const { full_name, email, password, phone, role } = req.body;

    if (!full_name || !full_name.trim()) {
      return res.status(400).json({ success: false, message: 'Full name is required.' });
    }
    if (!email || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    const pwError = validatePassword(password);
    if (pwError) {
      return res.status(400).json({ success: false, message: pwError });
    }

    // Security: Prevent public self-registration as admin
    const safeRole = role === 'seller' ? 'seller' : 'buyer';
    const cleanEmail = email.trim().toLowerCase();

    const [existing] = await pool.execute('SELECT user_id FROM Users WHERE email = ?', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await pool.execute(
      `INSERT INTO Users (full_name, email, password_hash, phone, role)
       VALUES (?, ?, ?, ?, ?)`,
      [full_name.trim(), cleanEmail, passwordHash, phone ? phone.trim() : null, safeRole]
    );

    const userId = result.insertId;

    await createNotification({
      userId,
      title: 'Welcome to SafeTicket!',
      message: `Your ${safeRole} account has been created successfully. Enjoy secure, verified ticket resales at 20% off.`,
      type: 'registration'
    });

    const user = {
      user_id: userId,
      full_name: full_name.trim(),
      email: cleanEmail,
      phone: phone ? phone.trim() : null,
      role: safeRole
    };

    const token = signUserToken(user);

    res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token,
      user
    });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const [rows] = await pool.execute(
      'SELECT user_id, full_name, email, phone, password_hash, role, is_active FROM Users WHERE email = ?',
      [email.trim().toLowerCase()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account is suspended. Contact SafeTicket support.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = signUserToken(user);

    res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.logout = async (req, res) => {
  // Stateless JWT logout; client removes stored token
  res.json({ success: true, message: 'Logged out successfully.' });
};

exports.getProfile = async (req, res) => {
  res.json({ success: true, user: req.user });
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { full_name, phone, current_password, new_password } = req.body;
    const updates = [];
    const params = [];

    if (full_name && full_name.trim()) {
      updates.push('full_name = ?');
      params.push(full_name.trim());
    }
    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(phone ? phone.trim() : null);
    }

    if (new_password) {
      const pwError = validatePassword(new_password);
      if (pwError) {
        return res.status(400).json({ success: false, message: pwError });
      }
      if (!current_password) {
        return res.status(400).json({ success: false, message: 'Current password is required to set a new password.' });
      }
      const [rows] = await pool.execute('SELECT password_hash FROM Users WHERE user_id = ?', [req.user.user_id]);
      const valid = await bcrypt.compare(current_password, rows[0].password_hash);
      if (!valid) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
      }
      const newHash = await bcrypt.hash(new_password, 10);
      updates.push('password_hash = ?');
      params.push(newHash);
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid profile fields provided for update.' });
    }

    params.push(req.user.user_id);
    await pool.execute(`UPDATE Users SET ${updates.join(', ')} WHERE user_id = ?`, params);

    const [updatedRows] = await pool.execute(
      'SELECT user_id, full_name, email, phone, role, is_active FROM Users WHERE user_id = ?',
      [req.user.user_id]
    );

    res.json({
      success: true,
      message: 'Profile updated successfully.',
      user: updatedRows[0]
    });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }

    const [rows] = await pool.execute('SELECT user_id, email FROM Users WHERE email = ?', [email.trim().toLowerCase()]);
    if (rows.length === 0) {
      // Do not leak user existence in production
      return res.json({
        success: true,
        message: 'If an account matches that email, password reset instructions have been issued.'
      });
    }

    const rawToken = crypto.randomBytes(20).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await pool.execute(
      'UPDATE Users SET reset_token_hash = ?, reset_token_expires = ? WHERE user_id = ?',
      [tokenHash, expiresAt, rows[0].user_id]
    );

    res.json({
      success: true,
      message: 'Password reset token generated (valid for 15 minutes).',
      // Returned in development/demo mode so students can test forgot-password without SMTP setup
      ...(process.env.NODE_ENV !== 'production' ? { demo_reset_token: rawToken } : {})
    });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { email, reset_token, new_password } = req.body;
    if (!email || !reset_token || !new_password) {
      return res.status(400).json({ success: false, message: 'Email, reset token, and new password are required.' });
    }

    const pwError = validatePassword(new_password);
    if (pwError) {
      return res.status(400).json({ success: false, message: pwError });
    }

    const tokenHash = hashToken(reset_token.trim());
    const [rows] = await pool.execute(
      `SELECT user_id FROM Users
       WHERE email = ? AND reset_token_hash = ? AND reset_token_expires > NOW()`,
      [email.trim().toLowerCase(), tokenHash]
    );

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid or expired reset token.' });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await pool.execute(
      'UPDATE Users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL WHERE user_id = ?',
      [newHash, rows[0].user_id]
    );

    res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
};
