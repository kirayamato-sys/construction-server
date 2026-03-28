// src/controllers/authController.js
const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const db     = require('../../config/db');

function makeToken(workerId) {
  return jwt.sign({ workerId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '30d',
  });
}

// QR 코드로 현장 정보 조회
async function getSiteByQR(req, res) {
  try {
    const { code } = req.params;
    const { rows } = await db.query(
      `SELECT site_code, name, address, lat, lng, radius,
              checkin_start_hour, checkin_end_hour
       FROM sites
       WHERE site_code=$1
         AND (qr_expires_at IS NULL OR qr_expires_at > NOW())`,
      [code]
    );
    if (!rows[0]) return res.status(404).json({ error: '유효하지 않은 QR코드입니다.' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 근로자 회원가입
async function register(req, res) {
  const { name, phone, address, workType, siteCode,
          consentPrivacy, consentGps, password } = req.body;
  try {
    // 현장 존재 확인
    const { rows: siteRows } = await db.query(
      'SELECT site_code FROM sites WHERE site_code=$1', [siteCode]
    );
    if (!siteRows[0]) return res.status(400).json({ error: '존재하지 않는 현장코드입니다.' });

    // 중복 확인
    const { rows: dup } = await db.query(
      'SELECT id FROM workers WHERE phone=$1', [phone]
    );
    if (dup[0]) return res.status(409).json({ error: '이미 등록된 연락처입니다.' });

    const passwordHash = password ? await bcrypt.hash(password, 10) : null;

    const { rows } = await db.query(
      `INSERT INTO workers
         (name, phone, address, work_type, site_code,
          consent_privacy, consent_gps, password_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, name, phone, work_type, role, site_code`,
      [name, phone, address, workType, siteCode,
       consentPrivacy, consentGps, passwordHash]
    );
    const worker = rows[0];
    res.status(201).json({ token: makeToken(worker.id), worker });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 로그인 (전화번호 + 현장코드)
async function login(req, res) {
  const { phone, siteCode, password } = req.body;
  try {
    const { rows } = await db.query(
      `SELECT id, name, phone, work_type, role, site_code,
              password_hash, is_active
       FROM workers
       WHERE phone=$1 AND site_code=$2`,
      [phone, siteCode]
    );
    const worker = rows[0];
    if (!worker)         return res.status(401).json({ error: '등록되지 않은 근로자입니다.' });
    if (!worker.is_active) return res.status(401).json({ error: '비활성화된 계정입니다.' });

    // 비밀번호가 있으면 검증
    if (worker.password_hash && password) {
      const ok = await bcrypt.compare(password, worker.password_hash);
      if (!ok) return res.status(401).json({ error: '비밀번호가 틀렸습니다.' });
    }

    const { password_hash, ...safeWorker } = worker;
    res.json({ token: makeToken(worker.id), worker: safeWorker });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// FCM 토큰 업데이트
async function updateFcmToken(req, res) {
  try {
    await db.query(
      'UPDATE workers SET fcm_token=$1, updated_at=NOW() WHERE id=$2',
      [req.body.fcmToken, req.worker.id]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

module.exports = { getSiteByQR, register, login, updateFcmToken };
