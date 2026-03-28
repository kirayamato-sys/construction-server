// src/models/seedDB.js — 샘플 데이터 입력
// 실행: node src/models/seedDB.js
const db = require('../../config/db');

async function seed() {
  console.log('샘플 데이터 입력 중...');

  // 현장 등록
  await db.query(`
    INSERT INTO sites (site_code, name, address, lat, lng, radius)
    VALUES
      ('SITE-2025-0042', '삼성 래미안 아파트 신축공사 3공구',
       '서울시 강남구 일원동 123', 37.5642, 126.9758, 150),
      ('SITE-2025-0031', '래미안 아파트 2공구',
       '서울시 강남구 수서동 456', 37.4863, 127.1198, 200)
    ON CONFLICT (site_code) DO NOTHING
  `);

  // 현장소장 등록
  await db.query(`
    INSERT INTO workers (name, phone, work_type, role, site_code, consent_privacy, consent_gps)
    VALUES ('김현장', '010-9000-0001', '관리', 'manager', 'SITE-2025-0042', true, true)
    ON CONFLICT (phone) DO NOTHING
  `);

  // 팀장 등록
  const leaders = [
    ['홍길동', '010-8000-0001', '철근콘크리트', 'leader'],
    ['이팀장', '010-8000-0002', '형틀목수', 'leader'],
    ['박팀장', '010-8000-0003', '전기', 'leader'],
  ];
  for (const [name, phone, workType, role] of leaders) {
    await db.query(
      `INSERT INTO workers (name,phone,work_type,role,site_code,consent_privacy,consent_gps)
       VALUES ($1,$2,$3,$4,'SITE-2025-0042',true,true) ON CONFLICT (phone) DO NOTHING`,
      [name, phone, workType, role]
    );
  }

  // 근로자 등록
  const workers = [
    ['김민준','010-1111-0001','철근콘크리트'],
    ['박철수','010-1111-0002','철근콘크리트'],
    ['이영호','010-1111-0003','형틀목수'],
    ['최재원','010-1111-0004','형틀목수'],
    ['정수현','010-1111-0005','전기'],
    ['한지수','010-1111-0006','미장'],
    ['오민석','010-1111-0007','미장'],
    ['윤재호','010-1111-0008','철골'],
  ];
  for (const [name, phone, workType] of workers) {
    await db.query(
      `INSERT INTO workers (name,phone,work_type,role,site_code,consent_privacy,consent_gps)
       VALUES ($1,$2,$3,'worker','SITE-2025-0042',true,true) ON CONFLICT (phone) DO NOTHING`,
      [name, phone, workType]
    );
  }

  console.log('✅ 샘플 데이터 입력 완료');
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
