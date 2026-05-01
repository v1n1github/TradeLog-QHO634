# TradeLog — Trading Risk Journal

A fully functional web-based trading journal for retail traders to record, review, and analyse trades with a focus on risk management and psychological discipline.

**Project:** QHO634 Dissertation Project — Southampton Solent University  
**Stack:** Next.js · Express.js · Prisma ORM · SQLite · Chart.js · Tailwind CSS · JWT Auth

---

## Features

- **JWT Authentication** — Secure login, session persistence, auto-logout on expiry
- **Two roles: Admin & User** — Admin monitors all participants; Users manage their own trades
- **Trade Entry Form** — Full risk parameters with auto-calculated R:R ratio
- **Post-Trade Reflections** — Emotional state tracking, lessons learned
- **Live Dashboard** — Win rate, net P&L, profit factor, risk consistency, rule adherence + charts
- **Admin Panel** — User management (create/edit/activate/deactivate/delete), all-trades monitor, evaluations
- **Usability Evaluation** — Built-in Likert-scale survey for research participants

---

## Prerequisites

| Tool    | Version |
| ------- | ------- |
| Node.js | ≥ 18.x  |
| npm     | ≥ 9.x   |

> No external database server required — SQLite is file-based.

---

## Quick Start (Single Command)

```bash
# Run everything with one command:
# - installs root/backend/frontend node modules
# - runs DB migration + seed
# - starts backend and frontend together
npm run launch
```

If this is your first time running the project, make sure your environment files exist:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

**Frontend:** http://localhost:3000  
**Backend API:** http://localhost:8000

---

## Demo Login Credentials

| Role         | Username      | Password    |
| ------------ | ------------- | ----------- |
| **Admin**    | `admin`       | `admin123`  |
| **Trader 1** | `trader_alex` | `user123`   |
| **Trader 2** | `trader_sam`  | `trader456` |

Trader accounts are created via the signup page at `/signup`.

---

## Environment Variables

### `backend/.env`

```env
DATABASE_URL="file:./dev.db"
PORT=8000
FRONTEND_URL="http://localhost:3000"
JWT_SECRET="change_this_to_a_long_random_secret_in_production"
```

### `frontend/.env.local`

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## Project Structure

```
trading-journal/
├── package.json                  ← Root: single-command startup (concurrently)
├── README.md
├── USER_GUIDE.md
│
├── backend/
│   ├── server.js                 ← Express entry point
│   ├── prisma/
│   │   ├── schema.prisma         ← User, Trade, Reflection, EvaluationResponse models
│   │   ├── seed.js               ← Seeds admin account only
│   │   └── migrations/
│   └── src/
│       ├── middleware/
│       │   └── auth.js           ← JWT authenticate, requireAdmin, requireOwnerOrAdmin
│       ├── routes/
│       │   ├── auth.js           ← /api/auth/login, /me, /register, /change-password
│       │   ├── trades.js         ← Full CRUD, scoped to logged-in user
│       │   ├── dashboard.js      ← Aggregated stats for current user
│       │   ├── evaluation.js     ← Usability survey endpoints
│       │   └── admin.js          ← User management + platform-wide stats (admin only)
│       └── validators/           ← Zod schemas for all inputs
│
└── frontend/
    └── src/
        ├── context/
        │   └── AuthContext.js    ← Global auth state, login/logout, authFetch helper
        ├── lib/
        │   └── api.js            ← All API calls (pass authFetch from useAuth())
        ├── components/
        │   ├── Layout.js         ← Nav with user menu, role-aware links, logout
        │   ├── TradeForm.js      ← Add/Edit trade (auto RR calc)
        │   ├── ReflectionForm.js ← Emotional state picker + text fields
        │   ├── Modal.js          ← Reusable modal
        │   ├── StatCard.js       ← Dashboard metric card
        │   ├── LoadingSpinner.js ← Spinner + skeleton loaders
        │   └── charts/Charts.js  ← WinLoss pie, Risk trend, Risk-by-outcome bar
        └── pages/
            ├── login.js          ← Login page (no layout wrapper)
            ├── index.js          ← User dashboard
            ├── evaluation.js     ← Usability survey
            ├── trades/
            │   ├── add.js        ← Add trade form
            │   ├── index.js      ← Trade log (sortable, searchable, edit/delete)
            │   └── [id]/reflection.js
            └── admin/
                ├── index.js      ← Admin overview + platform stats
                ├── users.js      ← User management (CRUD, activate, role)
                ├── trades.js     ← All trades monitor (filterable)
                └── evals.js      ← All evaluation responses + aggregate scores
```

---

## Role Permissions

| Action                         | User | Admin |
| ------------------------------ | ---- | ----- |
| View own trades                | ✓    | ✓     |
| Add / edit / delete own trades | ✓    | ✓     |
| View own dashboard             | ✓    | ✓     |
| Add reflections to own trades  | ✓    | ✓     |
| Submit evaluation              | ✓    | ✓     |
| View **all** users' trades     | ✗    | ✓     |
| View platform-wide stats       | ✗    | ✓     |
| Create / manage user accounts  | ✗    | ✓     |
| Activate / deactivate users    | ✗    | ✓     |
| View all evaluation responses  | ✗    | ✓     |

---

## API Reference

### Auth

| Method | Endpoint                    | Auth                 |
| ------ | --------------------------- | -------------------- |
| `POST` | `/api/auth/login`           | Public               |
| `GET`  | `/api/auth/me`              | Any                  |
| `POST` | `/api/auth/register`        | Public (trader only) |
| `POST` | `/api/auth/change-password` | Any                  |

### Trades (own data only for users)

| Method           | Endpoint                      |
| ---------------- | ----------------------------- |
| `GET/POST`       | `/api/trades`                 |
| `GET/PUT/DELETE` | `/api/trades/:id`             |
| `GET/POST`       | `/api/trades/:id/reflections` |
| `GET`            | `/api/dashboard`              |
| `GET/POST`       | `/api/evaluation`             |

### Admin (admin role required)

| Method           | Endpoint                 |
| ---------------- | ------------------------ |
| `GET`            | `/api/admin/dashboard`   |
| `GET/POST`       | `/api/admin/users`       |
| `GET/PUT/DELETE` | `/api/admin/users/:id`   |
| `GET`            | `/api/admin/trades`      |
| `GET`            | `/api/admin/evaluations` |

---

## Useful Commands

```bash
# Reset DB and re-seed
npm run db:reset

# Open Prisma Studio (visual DB browser)
cd backend && npx prisma studio

# Production build
npm run build && npm start
```

---

## Ethical Notes

- All data stored locally — no external services
- Passwords hashed with bcrypt (12 rounds)
- JWT tokens expire after 7 days
- No PII required beyond a username and email
- Ethical approval obtained from Southampton Solent University for QHO634
