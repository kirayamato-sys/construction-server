// src/controllers/workLogController.js
const db     = require('../../config/db');
const PDFDoc = require('pdfkit');
const dayjs  = require('dayjs');
require('dayjs/locale/ko');
dayjs.locale('ko');

// 작업일보 저장
async function save(req, res) {
  const { siteCode, workType, date, zone, workerCount,
          weather, tempMin, tempMax, workItems, memo, buildingProgress } = req.body;
  const submittedBy = req.worker.id;

  try {
    const workDate = date || dayjs().format('YYYY-MM-DD');

    // 일보 upsert
    const { rows } = await db.query(
      `INSERT INTO work_logs
         (site_code, work_type, work_date, zone, worker_count,
          weather, temp_min, temp_max, work_items, memo,
          submitted_by, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
       ON CONFLICT (site_code, work_type, work_date)
       DO UPDATE SET
         zone=$4, worker_count=$5, weather=$6, temp_min=$7, temp_max=$8,
         work_items=$9, memo=$10, submitted_by=$11, submitted_at=NOW(),
         updated_at=NOW()
       RETURNING *`,
      [siteCode, workType, workDate, zone, workerCount,
       weather, tempMin, tempMax,
       JSON.stringify(workItems || []), memo, submittedBy]
    );

    // 층/호실 진행현황 저장 (있을 경우)
    if (buildingProgress?.length) {
      for (const p of buildingProgress) {
        await db.query(
          `INSERT INTO building_progress
             (site_code, dong, work_type, floor, unit, status, memo, updated_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (site_code, dong, work_type, floor, unit)
           DO UPDATE SET status=$6, memo=$7, updated_by=$8, updated_at=NOW()`,
          [siteCode, p.dong, workType, p.floor, p.unit, p.status, p.memo||'', submittedBy]
        );
      }
    }

    res.status(201).json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 작업일보 조회
async function get(req, res) {
  const { siteCode } = req.params;
  const date = req.query.date || dayjs().format('YYYY-MM-DD');
  try {
    const { rows } = await db.query(
      `SELECT wl.*, w.name AS submitted_by_name
       FROM work_logs wl
       LEFT JOIN workers w ON w.id=wl.submitted_by
       WHERE wl.site_code=$1 AND wl.work_date=$2
       ORDER BY wl.work_type`,
      [siteCode, date]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 층/호실 진행현황 조회
async function getBuildingProgress(req, res) {
  const { siteCode } = req.params;
  const { dong, workType } = req.query;
  try {
    const { rows } = await db.query(
      `SELECT dong, work_type, floor, unit, status, memo, updated_at
       FROM building_progress
       WHERE site_code=$1
         AND ($2='' OR dong=$2)
         AND ($3='' OR work_type=$3)
       ORDER BY dong, floor DESC, unit`,
      [siteCode, dong||'', workType||'']
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 층/호실 상태 단건 업데이트
async function updateBuildingUnit(req, res) {
  const { siteCode } = req.params;
  const { dong, workType, floor, unit, status, memo } = req.body;
  try {
    await db.query(
      `INSERT INTO building_progress
         (site_code, dong, work_type, floor, unit, status, memo, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (site_code, dong, work_type, floor, unit)
       DO UPDATE SET status=$6, memo=$7, updated_by=$8, updated_at=NOW()`,
      [siteCode, dong, workType, floor, unit, status, memo||'', req.worker.id]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// PDF 생성
async function generatePdf(req, res) {
  const { siteCode } = req.params;
  const date = req.query.date || dayjs().format('YYYY-MM-DD');

  try {
    // 데이터 조회
    const [logsResult, attendResult, siteResult] = await Promise.all([
      db.query(
        `SELECT wl.*, w.name AS submitter
         FROM work_logs wl LEFT JOIN workers w ON w.id=wl.submitted_by
         WHERE wl.site_code=$1 AND wl.work_date=$2`,
        [siteCode, date]
      ),
      db.query(
        `SELECT w.work_type,
                COUNT(a.id) AS checked_in,
                COUNT(w.id) AS total
         FROM workers w
         LEFT JOIN attendances a ON a.worker_id=w.id AND a.work_date=$2
         WHERE w.site_code=$1 AND w.is_active=true
         GROUP BY w.work_type ORDER BY w.work_type`,
        [siteCode, date]
      ),
      db.query('SELECT name, address FROM sites WHERE site_code=$1', [siteCode]),
    ]);

    const logs    = logsResult.rows;
    const attends = attendResult.rows;
    const site    = siteResult.rows[0];
    const dateStr = dayjs(date).format('YYYY년 MM월 DD일 (ddd)');

    // PDF 생성
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=worklogs_${date}.pdf`);

    const doc = new PDFDoc({ size: 'A4', margin: 40, bufferPages: true });
    doc.pipe(res);

    // 폰트 설정 (한글 지원)
    const fontPath = './assets/NanumGothic.ttf';
    try { doc.font(fontPath); } catch { doc.font('Helvetica'); }

    // ── 헤더 ──
    doc.rect(40, 40, 515, 50).fill('#1F3864');
    doc.fillColor('white').fontSize(18).font(fontPath)
       .text('공 사 일 보', 40, 56, { width: 515, align: 'center' });

    doc.fillColor('black').fontSize(10).moveDown(2);

    // 현장 정보
    doc.text(`현장명: ${site?.name || siteCode}`, 40, 105);
    doc.text(`날  짜: ${dateStr}`, 300, 105);
    doc.text(`주  소: ${site?.address || ''}`, 40, 120);

    doc.moveTo(40, 138).lineTo(555, 138).stroke();

    // ── 공종별 인원 현황 ──
    let y = 148;
    doc.fontSize(11).text('[ 공종별 인원 현황 ]', 40, y);
    y += 18;

    const colW = [200, 80, 80, 80];
    const headers = ['공종', '등록인원', '출근인원', '미출근'];
    doc.fontSize(9);
    headers.forEach((h, i) => {
      doc.rect(40 + colW.slice(0,i).reduce((a,b)=>a+b,0), y, colW[i], 18).fill('#E8ECF2');
      doc.fillColor('black')
         .text(h, 40 + colW.slice(0,i).reduce((a,b)=>a+b,0) + 4, y + 4, { width: colW[i]-8, align: 'center' });
    });
    y += 18;

    let totalCheckin = 0, totalWorkers = 0;
    for (const att of attends) {
      const absent = parseInt(att.total) - parseInt(att.checked_in);
      const rowData = [att.work_type, att.total, att.checked_in, absent];
      rowData.forEach((d, i) => {
        doc.rect(40 + colW.slice(0,i).reduce((a,b)=>a+b,0), y, colW[i], 16).stroke();
        doc.fillColor('black')
           .text(String(d), 40 + colW.slice(0,i).reduce((a,b)=>a+b,0)+4, y+3, { width: colW[i]-8, align: 'center' });
      });
      totalCheckin  += parseInt(att.checked_in);
      totalWorkers  += parseInt(att.total);
      y += 16;
    }

    // 합계 행
    const sumData = ['합계', totalWorkers, totalCheckin, totalWorkers - totalCheckin];
    doc.fontSize(9).font(fontPath);
    sumData.forEach((d, i) => {
      doc.rect(40 + colW.slice(0,i).reduce((a,b)=>a+b,0), y, colW[i], 18).fill('#F5F5F0');
      doc.fillColor('black')
         .text(String(d), 40 + colW.slice(0,i).reduce((a,b)=>a+b,0)+4, y+4, { width: colW[i]-8, align: 'center' });
    });
    y += 30;

    // ── 작업 내용 ──
    doc.fontSize(11).text('[ 금일 작업 내용 ]', 40, y);
    y += 18;

    for (const log of logs) {
      doc.fontSize(10).text(`▶ ${log.work_type}  (${log.zone || ''} / ${log.worker_count}명 투입 / ${log.weather || ''})`, 40, y);
      y += 14;
      const items = Array.isArray(log.work_items) ? log.work_items : JSON.parse(log.work_items || '[]');
      for (const item of items) {
        doc.fontSize(9).text(`  · ${item.text || item}`, 50, y);
        y += 13;
      }
      if (log.memo) {
        doc.fontSize(9).fillColor('#555555').text(`  ※ ${log.memo}`, 50, y);
        doc.fillColor('black');
        y += 13;
      }
      y += 4;
      if (y > 750) { doc.addPage(); y = 40; }
    }

    // ── 서명란 ──
    if (y > 680) { doc.addPage(); y = 40; }
    y = Math.max(y, 660);
    doc.moveTo(40, y).lineTo(555, y).stroke();
    y += 10;
    doc.fontSize(9)
       .text('작성자:', 40, y).text('(인)', 160, y)
       .text('팀  장:', 210, y).text('(인)', 330, y)
       .text('현장소장:', 380, y).text('(인)', 515, y);

    doc.end();
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

module.exports = { save, get, getBuildingProgress, updateBuildingUnit, generatePdf };
