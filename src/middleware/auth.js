// src/middleware/auth.js
const jwt = require('jsonwebtoken');
const db  = require('../../config/db');

// JWT 토큰 검증
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: '인증 토큰이 없습니다.' });
    }
    const token   = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const { rows } = await db.query(
      'SELECT id, name, phone, work_type, role, site_code, is_active FROM workers WHERE id=$1',
      [decoded.workerId]
    );
    if (!rows[0] || !rows[0].is_active) {
      return res.status(401).json({ error: '유효하지 않은 계정입니다.' });
    }
    req.worker = rows[0];
    next();
  } catch (e) {
    res.status(401).json({ error: '토큰이 만료되었거나 유효하지 않습니다.' });
  }
}

// 역할 권한 체크
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.worker.role)) {
      return res.status(403).json({ error: '권한이 없습니다.' });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
