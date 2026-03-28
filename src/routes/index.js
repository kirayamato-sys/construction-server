// src/routes/index.js
const router = require('express').Router();
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const { authenticate, requireRole } = require('../middleware/auth');
const auth       = require('../controllers/authController');
const attendance = require('../controllers/attendanceController');
const worker     = require('../controllers/workerController');
const workLog    = require('../controllers/workLogController');
const site       = require('../controllers/siteController');

// ════════════════════════════════════════════════════════
// 인증 (공개)
// ════════════════════════════════════════════════════════
router.get ('/sites/qr/:code',   auth.getSiteByQR);
router.post('/auth/register',    auth.register);
router.post('/auth/login',       auth.login);

// ════════════════════════════════════════════════════════
// 인증 필요 (로그인 후)
// ════════════════════════════════════════════════════════
router.use(authenticate);

// FCM 토큰 업데이트
router.put('/auth/fcm-token', auth.updateFcmToken);

// ── 출근 ──────────────────────────────────────────────
router.post('/attendance/checkin',              attendance.checkIn);
router.post('/attendance/checkout',             attendance.checkOut);
router.post('/attendance/manual',
  requireRole('leader','manager'),              attendance.manualCheckIn);
router.get ('/attendance/today/:siteCode',
  requireRole('leader','manager'),              attendance.getTodayStatus);
router.get ('/attendance/count/:siteCode',
  requireRole('leader','manager'),              attendance.getCountByWorkType);
router.get ('/attendance/history/:workerId',    attendance.getMyHistory);

// ── 근로자 ────────────────────────────────────────────
router.get ('/workers',
  requireRole('leader','manager'),              worker.getList);
router.get ('/workers/:id',
  requireRole('leader','manager'),              worker.getOne);
router.post('/workers',
  requireRole('leader','manager'),              worker.create);
router.put ('/workers/:id',
  requireRole('leader','manager'),              worker.update);
router.delete('/workers/:id',
  requireRole('leader','manager'),              worker.remove);
router.post('/workers/bulk',
  requireRole('leader','manager'),
  upload.single('file'),                        worker.bulkCreate);

// ── 작업일보 ──────────────────────────────────────────
router.post('/worklogs',
  requireRole('leader','manager'),              workLog.save);
router.get ('/worklogs/:siteCode',              workLog.get);
router.get ('/worklogs/:siteCode/building',     workLog.getBuildingProgress);
router.put ('/worklogs/:siteCode/building',
  requireRole('leader','manager'),              workLog.updateBuildingUnit);
router.get ('/worklogs/:siteCode/pdf',          workLog.generatePdf);

// ── 현장 (소장 전용) ──────────────────────────────────
router.get ('/sites/:siteCode',                 site.getInfo);
router.put ('/sites/:siteCode/gps',
  requireRole('manager'),                       site.updateGpsSettings);
router.post('/sites/:siteCode/qr',
  requireRole('manager'),                       site.generateQR);
router.get ('/sites/:siteCode/live',
  requireRole('manager'),                       site.getLiveStatus);

module.exports = router;
