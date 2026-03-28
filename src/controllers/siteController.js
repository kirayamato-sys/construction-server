// src/controllers/siteController.js
const db     = require('../../config/db');
const QRCode = require('qrcode');
const dayjs  = require('dayjs');

// 현장 정보 조회
async function getInfo(req, res) {
  try {
    const { rows } = await db.query(
      'SELECT * FROM sites WHERE site_code=$1', [req.params.siteCode]
    );
    if (!rows[0]) return res.status(404).json({ error: '없는 현장입니다.' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// GPS 반경 설정 저장
async function updateGpsSettings(req, res) {
  const { lat, lng, radius, checkinStartHour, checkinStartMin,
          checkinEndHour, checkinEndMin, allowLate, allowManual } = req.body;
  try {
    const { rows } = await db.query(
      `UPDATE sites SET
         lat=$1, lng=$2, radius=$3,
         checkin_start_hour=$4, checkin_start_min=$5,
         checkin_end_hour=$6, checkin_end_min=$7,
         allow_late=$8, allow_manual=$9, updated_at=NOW()
       WHERE site_code=$10 RETURNING *`,
      [lat, lng, radius||150,
       checkinStartHour||5, checkinStartMin||0,
       checkinEndHour||8,   checkinEndMin||0,
       allowLate!==false, allowManual!==false,
       req.params.siteCode]
    );
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// QR 코드 생성
async function generateQR(req, res) {
  const { siteCode } = req.params;
  const { expireDays } = req.body;
  try {
    const { rows: siteRows } = await db.query(
      'SELECT * FROM sites WHERE site_code=$1', [siteCode]
    );
    if (!siteRows[0]) return res.status(404).json({ error: '없는 현장입니다.' });

    const site       = siteRows[0];
    const url        = `https://your-app.com/join?code=${siteCode}&gps=${site.lat},${site.lng}`;
    const expiresAt  = expireDays ? dayjs().add(expireDays, 'day').toDate() : null;

    // QR 이미지 (base64)
    const qrDataUrl = await QRCode.toDataURL(url, {
      width: 300,
      margin: 2,
      color: { dark: '#1F3864', light: '#FFFFFF' },
    });

    // DB에 저장
    await db.query(
      'UPDATE sites SET qr_code=$1, qr_expires_at=$2, updated_at=NOW() WHERE site_code=$3',
      [url, expiresAt, siteCode]
    );

    res.json({
      url,
      qrImage: qrDataUrl,
      expiresAt,
      siteCode,
      siteName: site.name,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 실시간 현장 현황 (대시보드용)
async function getLiveStatus(req, res) {
  const { siteCode } = req.params;
  const today = dayjs().format('YYYY-MM-DD');
  try {
    const [countResult, recentResult, alertResult] = await Promise.all([
      db.query(
        `SELECT
           COUNT(DISTINCT w.id)                             AS total_workers,
           COUNT(DISTINCT a.worker_id)                     AS checked_in,
           COUNT(DISTINCT CASE WHEN a.method='manual' THEN a.worker_id END) AS manual,
           COUNT(DISTINCT wl.id)                           AS logs_submitted,
           (SELECT COUNT(*) FROM work_logs
            WHERE site_code=$1 AND work_date=$2)           AS total_logs
         FROM workers w
         LEFT JOIN attendances a ON a.worker_id=w.id AND a.work_date=$2
         LEFT JOIN work_logs wl  ON wl.site_code=w.site_code AND wl.work_date=$2
         WHERE w.site_code=$1 AND w.is_active=true`,
        [siteCode, today]
      ),
      db.query(
        `SELECT w.name, w.work_type, a.check_in_at, a.method
         FROM attendances a
         JOIN workers w ON w.id=a.worker_id
         WHERE a.site_code=$1 AND a.work_date=$2
         ORDER BY a.check_in_at DESC LIMIT 10`,
        [siteCode, today]
      ),
      db.query(
        `SELECT type, title, body, created_at
         FROM notifications
         WHERE site_code=$1 AND created_at > NOW() - INTERVAL '24 hours'
         ORDER BY created_at DESC LIMIT 20`,
        [siteCode]
      ),
    ]);

    res.json({
      summary: countResult.rows[0],
      recentCheckins: recentResult.rows,
      alerts: alertResult.rows,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

module.exports = { getInfo, updateGpsSettings, generateQR, getLiveStatus };
