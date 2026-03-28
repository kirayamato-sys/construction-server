// C:\construction-server\src\routes\sites.js 파일에 아래 라우트를 추가하세요
// router.get('/') 또는 router.get('/:siteCode') 아래에 붙여넣기

// 현장 정보 수정 (소장 전용)
router.patch('/:siteCode', async (req, res) => {
  try {
    const { siteCode } = req.params;
    const { name, address, radius, checkinStartHour, checkinEndHour } = req.body;
    await db.query(
      `UPDATE sites SET
        name = COALESCE($1, name),
        address = COALESCE($2, address),
        radius = COALESCE($3, radius),
        checkin_start_hour = COALESCE($4, checkin_start_hour),
        checkin_end_hour = COALESCE($5, checkin_end_hour),
        updated_at = NOW()
       WHERE site_code = $6`,
      [name, address, radius, checkinStartHour, checkinEndHour, siteCode]
    );
    const result = await db.query('SELECT * FROM sites WHERE site_code = $1', [siteCode]);
    res.json(result.rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// workers 권한 변경 (소장 전용)
// C:\construction-server\src\routes\workers.js 에도 아래 추가
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    await db.query(
      'UPDATE workers SET role = $1 WHERE id = $2',
      [role, id]
    );
    const result = await db.query('SELECT * FROM workers WHERE id = $1', [id]);
    res.json(result.rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
