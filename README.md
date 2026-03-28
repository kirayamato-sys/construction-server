# 🏗️ 공사현장 출근관리 — 백엔드 API 서버

Node.js + Express + PostgreSQL

---

## 📁 파일 구조

```
construction-server/
├── src/
│   ├── index.js                    # 서버 진입점
│   ├── routes/index.js             # 전체 API 라우팅
│   ├── controllers/
│   │   ├── authController.js       # 회원가입 / 로그인
│   │   ├── attendanceController.js # GPS/수동 출근
│   │   ├── workerController.js     # 근로자 CRUD
│   │   ├── workLogController.js    # 작업일보 + PDF
│   │   └── siteController.js       # 현장 / QR코드
│   ├── middleware/auth.js          # JWT 인증
│   ├── services/pushService.js     # Firebase 푸시 알림
│   └── models/
│       ├── initDB.js               # DB 테이블 생성
│       └── seedDB.js               # 샘플 데이터
└── config/db.js                    # PostgreSQL 연결
```

---

## 🚀 빠른 시작

### 1. PostgreSQL 설치 및 DB 생성
```bash
# macOS
brew install postgresql && brew services start postgresql

# Ubuntu
sudo apt install postgresql postgresql-contrib
sudo -u postgres psql -c "CREATE DATABASE construction_db;"
sudo -u postgres psql -c "CREATE USER myuser WITH PASSWORD 'mypassword';"
sudo -u postgres psql -c "GRANT ALL ON DATABASE construction_db TO myuser;"
```

### 2. 의존성 설치
```bash
npm install
```

### 3. 환경변수 설정
```bash
cp .env.example .env
# .env 파일 열어서 DB 정보 입력
```

### 4. DB 초기화
```bash
node src/models/initDB.js   # 테이블 생성
node src/models/seedDB.js   # 샘플 데이터
```

### 5. 서버 실행
```bash
npm run dev    # 개발 (자동 재시작)
npm start      # 운영
```

→ http://localhost:3000/health 로 확인

---

## 🔌 API 엔드포인트 전체 목록

### 인증 (공개)
| Method | URL | 설명 |
|--------|-----|------|
| GET | `/api/sites/qr/:code` | QR코드로 현장 정보 조회 |
| POST | `/api/auth/register` | 근로자 회원가입 |
| POST | `/api/auth/login` | 로그인 |

### 출근 관리 (로그인 필요)
| Method | URL | 권한 | 설명 |
|--------|-----|------|------|
| POST | `/api/attendance/checkin` | 전체 | GPS 자동 출근 |
| POST | `/api/attendance/checkout` | 전체 | 퇴근 |
| POST | `/api/attendance/manual` | 팀장+ | 수동 출근 등록 |
| GET | `/api/attendance/today/:siteCode` | 팀장+ | 오늘 출근 현황 |
| GET | `/api/attendance/count/:siteCode` | 팀장+ | 공종별 인원 집계 |
| GET | `/api/attendance/history/:workerId` | 전체 | 개인 출근 이력 |

### 근로자 관리
| Method | URL | 권한 | 설명 |
|--------|-----|------|------|
| GET | `/api/workers?siteCode=X` | 팀장+ | 근로자 목록 |
| POST | `/api/workers` | 팀장+ | 근로자 등록 |
| PUT | `/api/workers/:id` | 팀장+ | 근로자 수정 |
| DELETE | `/api/workers/:id` | 팀장+ | 근로자 삭제 |
| POST | `/api/workers/bulk` | 팀장+ | 엑셀 일괄 등록 |

### 작업일보
| Method | URL | 권한 | 설명 |
|--------|-----|------|------|
| POST | `/api/worklogs` | 팀장+ | 일보 저장 |
| GET | `/api/worklogs/:siteCode` | 전체 | 일보 조회 |
| GET | `/api/worklogs/:siteCode/building` | 전체 | 층/호실 현황 |
| PUT | `/api/worklogs/:siteCode/building` | 팀장+ | 층/호실 업데이트 |
| GET | `/api/worklogs/:siteCode/pdf` | 전체 | PDF 생성 다운로드 |

### 현장 관리
| Method | URL | 권한 | 설명 |
|--------|-----|------|------|
| GET | `/api/sites/:siteCode` | 전체 | 현장 정보 |
| PUT | `/api/sites/:siteCode/gps` | 소장 | GPS 반경 설정 |
| POST | `/api/sites/:siteCode/qr` | 소장 | QR코드 생성 |
| GET | `/api/sites/:siteCode/live` | 소장 | 실시간 현황 |

---

## 🌐 배포 (Render.com — 무료)

```bash
# 1. https://render.com 가입
# 2. New → Web Service
# 3. GitHub 연결 후 이 폴더 선택
# 4. 환경변수 설정 (DB_HOST 등)
# 5. Build Command: npm install
# 6. Start Command: npm start
```

### PostgreSQL도 Render에서 무료 제공
```
New → PostgreSQL → Free tier
→ Connection string을 DB_* 환경변수에 입력
```

---

## 🔒 권한 체계

| 역할 | role 값 | 권한 |
|------|---------|------|
| 근로자 | `worker` | 자기 출근/기록만 |
| 팀장 | `leader` | 근로자 관리 + 출근 등록 + 일보 |
| 현장소장 | `manager` | 전체 + GPS/QR 설정 |
