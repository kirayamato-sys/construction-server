// src/models/initDB.js
// 실행: node src/models/initDB.js
const db = require('../../config/db');

async function initDB() {
  console.log('DB 테이블 생성 시작...');

  await db.query(`
    -- 확장
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

    -- ────────────────────────────────────────────
    -- 현장 테이블
    -- ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS sites (
      id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      site_code    VARCHAR(30) UNIQUE NOT NULL,
      name         VARCHAR(200) NOT NULL,
      address      VARCHAR(300),
      lat          DECIMAL(10,7) NOT NULL,
      lng          DECIMAL(10,7) NOT NULL,
      radius       INTEGER DEFAULT 150,
      checkin_start_hour  INTEGER DEFAULT 5,
      checkin_start_min   INTEGER DEFAULT 0,
      checkin_end_hour    INTEGER DEFAULT 8,
      checkin_end_min     INTEGER DEFAULT 0,
      allow_late   BOOLEAN DEFAULT true,
      allow_manual BOOLEAN DEFAULT true,
      qr_code      TEXT,
      qr_expires_at TIMESTAMP,
      created_at   TIMESTAMP DEFAULT NOW(),
      updated_at   TIMESTAMP DEFAULT NOW()
    );

    -- ────────────────────────────────────────────
    -- 근로자 테이블
    -- ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS workers (
      id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      site_code       VARCHAR(30) NOT NULL REFERENCES sites(site_code),
      name            VARCHAR(50) NOT NULL,
      phone           VARCHAR(20) UNIQUE NOT NULL,
      address         VARCHAR(300),
      work_type       VARCHAR(50) NOT NULL,
      role            VARCHAR(20) DEFAULT 'worker',
      password_hash   VARCHAR(100),
      gps_enabled     BOOLEAN DEFAULT true,
      consent_privacy BOOLEAN DEFAULT false,
      consent_gps     BOOLEAN DEFAULT false,
      fcm_token       TEXT,
      is_active       BOOLEAN DEFAULT true,
      created_at      TIMESTAMP DEFAULT NOW(),
      updated_at      TIMESTAMP DEFAULT NOW()
    );

    -- ────────────────────────────────────────────
    -- 출근 기록 테이블
    -- ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS attendances (
      id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      worker_id       UUID NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
      site_code       VARCHAR(30) NOT NULL REFERENCES sites(site_code),
      work_date       DATE NOT NULL DEFAULT CURRENT_DATE,
      check_in_at     TIMESTAMP,
      check_out_at    TIMESTAMP,
      method          VARCHAR(20) DEFAULT 'gps_auto',
      status          VARCHAR(20) DEFAULT 'on_time',
      lat             DECIMAL(10,7),
      lng             DECIMAL(10,7),
      manual_reason   VARCHAR(100),
      manual_note     VARCHAR(300),
      registered_by   UUID REFERENCES workers(id),
      created_at      TIMESTAMP DEFAULT NOW(),
      UNIQUE(worker_id, work_date)
    );

    -- ────────────────────────────────────────────
    -- 작업일보 테이블
    -- ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS work_logs (
      id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      site_code     VARCHAR(30) NOT NULL REFERENCES sites(site_code),
      work_type     VARCHAR(50) NOT NULL,
      work_date     DATE NOT NULL DEFAULT CURRENT_DATE,
      zone          VARCHAR(100),
      worker_count  INTEGER DEFAULT 0,
      weather       VARCHAR(20),
      temp_min      DECIMAL(4,1),
      temp_max      DECIMAL(4,1),
      work_items    JSONB DEFAULT '[]',
      memo          TEXT,
      submitted_by  UUID REFERENCES workers(id),
      submitted_at  TIMESTAMP,
      created_at    TIMESTAMP DEFAULT NOW(),
      updated_at    TIMESTAMP DEFAULT NOW(),
      UNIQUE(site_code, work_type, work_date)
    );

    -- ────────────────────────────────────────────
    -- 층/호실 진행현황 테이블
    -- ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS building_progress (
      id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      site_code   VARCHAR(30) NOT NULL REFERENCES sites(site_code),
      dong        VARCHAR(10) NOT NULL,
      work_type   VARCHAR(50) NOT NULL,
      floor       INTEGER NOT NULL,
      unit        INTEGER NOT NULL,
      status      VARCHAR(20) DEFAULT '',
      memo        VARCHAR(200),
      updated_by  UUID REFERENCES workers(id),
      updated_at  TIMESTAMP DEFAULT NOW(),
      UNIQUE(site_code, dong, work_type, floor, unit)
    );

    -- ────────────────────────────────────────────
    -- 알림 로그 테이블
    -- ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS notifications (
      id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      worker_id   UUID REFERENCES workers(id) ON DELETE CASCADE,
      site_code   VARCHAR(30),
      type        VARCHAR(50),
      title       VARCHAR(100),
      body        TEXT,
      is_read     BOOLEAN DEFAULT false,
      created_at  TIMESTAMP DEFAULT NOW()
    );

    -- 인덱스
    CREATE INDEX IF NOT EXISTS idx_attendances_worker_date ON attendances(worker_id, work_date);
    CREATE INDEX IF NOT EXISTS idx_attendances_site_date   ON attendances(site_code, work_date);
    CREATE INDEX IF NOT EXISTS idx_work_logs_site_date     ON work_logs(site_code, work_date);
    CREATE INDEX IF NOT EXISTS idx_building_site_dong      ON building_progress(site_code, dong, work_type);
    CREATE INDEX IF NOT EXISTS idx_workers_site            ON workers(site_code);
    CREATE INDEX IF NOT EXISTS idx_workers_phone           ON workers(phone);
  `);

  console.log('✅ DB 테이블 생성 완료');
  process.exit(0);
}

initDB().catch(e => { console.error(e); process.exit(1); });
