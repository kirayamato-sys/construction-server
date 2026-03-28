// src/controllers/workerController.js
const db   = require('../../config/db');
const XLSX = require('xlsx');

// 근로자 목록
async function getList(req, res) {
  const { siteCode } = req.query;
  const workType = req.query.workType || '';
  try {
    const { rows } = await db.query(
      `SELECT
         w.id, w.name, w.phone, w.address, w.work_type, w.role,
         w.gps_enabled, w.is_active, w.created_at,
         a.check_in_at,
         CASE WHEN a.id IS NOT NULL THEN a.method ELSE NULL END AS today_status
       FROM workers w
       LEFT JOIN attendances a
         ON a.worker_id=w.id AND a.work_date=CURRENT_DATE
       WHERE w.site_code=$1
         AND w.is_active=true
         AND ($2='' OR w.work_type=$2)
       ORDER BY w.work_type, w.name`,
      [siteCode, workType]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 근로자 단건 조회
async function getOne(req, res) {
  try {
    const { rows } = await db.query(
      'SELECT id,name,phone,address,work_type,role,gps_enabled,is_active,created_at FROM workers WHERE id=$1',
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: '없는 근로자입니다.' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 근로자 등록
async function create(req, res) {
  const { name, phone, address, workType, role, siteCode, gpsEnabled,
          consentPrivacy, consentGps } = req.body;
  try {
    const { rows: dup } = await db.query('SELECT id FROM workers WHERE phone=$1', [phone]);
    if (dup[0]) return res.status(409).json({ error: '이미 등록된 연락처입니다.' });

    const { rows } = await db.query(
      `INSERT INTO workers
         (name,phone,address,work_type,role,site_code,
          gps_enabled,consent_privacy,consent_gps)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id,name,phone,work_type,role,site_code,gps_enabled`,
      [name, phone, address||'', workType, role||'worker', siteCode,
       gpsEnabled!==false, consentPrivacy||false, consentGps||false]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 근로자 수정
async function update(req, res) {
  const { name, phone, address, workType, role, gpsEnabled } = req.body;
  try {
    const { rows } = await db.query(
      `UPDATE workers
       SET name=$1, phone=$2, address=$3, work_type=$4,
           role=$5, gps_enabled=$6, updated_at=NOW()
       WHERE id=$7
       RETURNING id,name,phone,work_type,role,gps_enabled`,
      [name, phone, address, workType, role, gpsEnabled, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: '없는 근로자입니다.' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 근로자 삭제 (소프트)
async function remove(req, res) {
  try {
    await db.query(
      'UPDATE workers SET is_active=false, updated_at=NOW() WHERE id=$1',
      [req.params.id]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 엑셀 일괄 등록
async function bulkCreate(req, res) {
  if (!req.file) return res.status(400).json({ error: '파일이 없습니다.' });
  const { siteCode } = req.body;

  try {
    const wb    = XLSX.read(req.file.buffer, { type: 'buffer' });
    const ws    = wb.Sheets[wb.SheetNames[0]];
    const data  = XLSX.utils.sheet_to_json(ws);

    const results = { success: 0, failed: 0, errors: [] };

    for (const row of data) {
      const name     = row['이름']?.toString().trim();
      const phone    = row['연락처']?.toString().replace(/[^0-9]/g,'')
                         .replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
      const workType = row['작업공종']?.toString().trim();
      const address  = row['주소']?.toString().trim() || '';
      const role     = row['직책']?.toString().trim() || 'worker';

      if (!name || !phone || !workType) {
        results.failed++;
        results.errors.push(`행 오류: 이름=${name}, 연락처=${phone}`);
        continue;
      }
      try {
        await db.query(
          `INSERT INTO workers (name,phone,address,work_type,role,site_code,consent_privacy,consent_gps)
           VALUES ($1,$2,$3,$4,$5,$6,true,true)
           ON CONFLICT (phone) DO NOTHING`,
          [name, phone, address, workType, role, siteCode]
        );
        results.success++;
      } catch {
        results.failed++;
      }
    }
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

module.exports = { getList, getOne, create, update, remove, bulkCreate };
