// src/index.js — 서버 진입점
require('dotenv').config();
const express     = require('express');
const cors        = require('cors');
const helmet      = require('helmet');
const morgan      = require('morgan');
const rateLimit   = require('express-rate-limit');
const routes      = require('./routes');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── 보안 미들웨어 ─────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: [process.env.CLIENT_URL || 'http://localhost:8081', /localhost/],
  credentials: true,
}));

// API 속도 제한 (1분당 100회)
app.use('/api/', rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' },
}));

// ── 파싱 미들웨어 ─────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// ── 라우터 ────────────────────────────────────────────
app.use('/api', routes);

// 헬스 체크
app.get('/health', (req, res) =>
  res.json({ status: 'ok', time: new Date().toISOString() })
);

// ── 에러 핸들러 ───────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production'
      ? '서버 오류가 발생했습니다.'
      : err.message,
  });
});

app.use((req, res) => res.status(404).json({ error: '존재하지 않는 API입니다.' }));

// ── 시작 ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
  ┌─────────────────────────────────────┐
  │  🏗️  공사현장 출근관리 API 서버       │
  │  포트: ${PORT}                          │
  │  환경: ${(process.env.NODE_ENV||'development').padEnd(12)}            │
  └─────────────────────────────────────┘
  `);
});

module.exports = app;
