// src/controllers/attendanceController.js
const db      = require('../../config/db');
const dayjs   = require('dayjs');
const { sendPush } = require('../services/pushService');

// GPS 자동 출근
async function checkIn(req, res) {
  const { workerId, siteCode, checkInAt, method, status, lat, lng } = req.body;
  try {
    const today = dayjs(checkInAt).format('YYYY-MM-DD');

    // 중복 출근 방지
    const { rows: dup } = await db.query(
      'SELECT id FROM attendances WHERE worker_id=$1 AND work_date=$2',
      [workerId, today]
    );
    if (dup[0]) return res.status(409).json({ error: '오늘 이미 출근 처리되었습니다.' });

    const { rows } = await db.query(
      `INSERT INTO attendances
         (worker_id, site_code, work_date, check_in_at, method, status, lat, lng)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [workerId, siteCode, today, checkInAt, method || 'gps_auto', status || 'on_time', lat, lng]
    );

    // 팀장에게 알림 (비동기)
    notifyLeader(siteCode, workerId, checkInAt).catch(() => {});

    res.status(201).json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 퇴근
async function checkOut(req, res) {
  const { workerId, checkOutAt } = req.body;
  try {
    const today = dayjs().format('YYYY-MM-DD');
    const { rows } = await db.query(
      `UPDATE attendances
       SET check_out_at=$1
       WHERE worker_id=$2 AND work_date=$3
       RETURNING *`,
      [checkOutAt || new Date(), workerId, today]
    );
    if (!rows[0]) return res.status(404).json({ error: '출근 기록이 없습니다.' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 수동 출근 등록 (팀장/소장)
async function manualCheckIn(req, res) {
  const { workerId, date, time, reason, note } = req.body;
  const registeredBy = req.worker.id;
  try {
    const checkInAt = new Date(`${date}T${time}:00`);

    // upsert: 이미 있으면 수정, 없으면 삽입
    const { rows } = await db.query(
      `INSERT INTO attendances
         (worker_id, site_code, work_date, check_in_at,
          method, status, manual_reason, manual_note, registered_by)
       VALUES ($1,$2,$3,$4,'manual','manual',$5,$6,$7)
       ON CONFLICT (worker_id, work_date)
       DO UPDATE SET
         check_in_at=EXCLUDED.check_in_at,
         method='manual', status='manual',
         manual_reason=EXCLUDED.manual_reason,
         manual_note=EXCLUDED.manual_note,
         registered_by=EXCLUDED.registered_by
       RETURNING *`,
      [workerId, req.worker.site_code, date, checkInAt, reason, note || '', registeredBy]
    );

    // 수동 등록 알림 기록
    await db.query(
      `INSERT INTO notifications (worker_id, site_code, type, title, body)
       VALUES ($1,$2,'manual_checkin','수동 출근 등록',$3)`,
      [workerId, req.worker.site_code,
       `${date} ${time} 수동 출근 등록됨 (사유: ${reason})`]
    );

    res.status(201).json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 오늘 출근 현황 (현장 전체)
async function getTodayStatus(req, res) {
  const { siteCode } = req.params;
  const today = dayjs().format('YYYY-MM-DD');
  try {
    const { rows } = await db.query(
      `SELECT
         w.id, w.name, w.phone, w.work_type, w.role,
         a.check_in_at, a.check_out_at, a.method, a.status,
         a.manual_reason,
         CASE WHEN a.id IS NOT NULL THEN true ELSE false END AS checked_in
       FROM workers w
       LEFT JOIN attendances a
         ON a.worker_id=w.id AND a.work_date=$2
       WHERE w.site_code=$1 AND w.is_active=true
       ORDER BY w.work_type, w.name`,
      [siteCode, today]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 공종별 인원 집계
async function getCountByWorkType(req, res) {
  const { siteCode } = req.params;
  const date = req.query.date || dayjs().format('YYYY-MM-DD');
  try {
    const { rows } = await db.query(
      `SELECT
         w.work_type,
         COUNT(w.id)                                          AS total,
         COUNT(a.id)                                          AS checked_in,
         COUNT(CASE WHEN a.method='manual' THEN 1 END)        AS manual,
         COUNT(CASE WHEN a.id IS NULL THEN 1 END)             AS absent
       FROM workers w
       LEFT JOIN attendances a ON a.worker_id=w.id AND a.work_date=$2
       WHERE w.site_code=$1 AND w.is_active=true
       GROUP BY w.work_type
       ORDER BY w.work_type`,
      [siteCode, date]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 근로자 개인 출근 이력
async function getMyHistory(req, res) {
  const { workerId } = req.params;
  const { year, month } = req.query;
  try {
    const { rows } = await db.query(
      `SELECT work_date, check_in_at, check_out_at, method, status, manual_reason
       FROM attendances
       WHERE worker_id=$1
         AND EXTRACT(YEAR  FROM work_date)=$2
         AND EXTRACT(MONTH FROM work_date)=$3
       ORDER BY work_date DESC`,
      [workerId, year, month]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 팀장에게 출근 알림 전송
async function notifyLeader(siteCode, workerId, checkInAt) {
  const { rows } = await db.query(
    `SELECT w.name, w.work_type,
            l.fcm_token
     FROM workers w
     JOIN workers l ON l.site_code=w.site_code AND l.role='leader'
       AND l.work_type=w.work_type
     WHERE w.id=$1`,
    [workerId]
  );
  if (!rows[0]?.fcm_token) return;
  const time = dayjs(checkInAt).format('HH:mm');
  await sendPush(rows[0].fcm_token, {
    title: '출근 알림',
    body:  `${rows[0].name}(${rows[0].work_type}) ${time} 출근 처리됨`,
  });
}

module.exports = { checkIn, checkOut, manualCheckIn, getTodayStatus, getCountByWorkType, getMyHistory };
