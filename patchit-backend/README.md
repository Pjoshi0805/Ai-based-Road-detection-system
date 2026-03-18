# 🚧 PatchIt — Backend API

Node.js + Express + MongoDB backend for the PatchIt pothole reporting portal.

---

## 🗂️ Project Structure

```
patchit-backend/
├── config/
│   ├── db.js              # MongoDB connection
│   └── cloudinary.js      # Cloudinary + Multer setup
├── controllers/
│   ├── reportController.js  # All report logic
│   └── adminController.js   # Admin auth & management
├── middleware/
│   ├── auth.js            # JWT protect & role guard
│   ├── errorHandler.js    # Global error handler
│   └── rateLimiter.js     # Rate limiting rules
├── models/
│   ├── Report.js          # Pothole report schema
│   └── Admin.js           # Admin user schema
├── routes/
│   ├── reports.js         # Public report routes
│   └── admin.js           # Protected admin routes
├── utils/
│   └── notifications.js   # Email (Nodemailer) + SMS (Twilio)
├── .env.example
├── server.js              # Entry point
└── package.json
```

---

## ⚡ Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env
# Edit .env with your values

# 3. Run in development
npm run dev

# 4. Run in production
npm start
```

---

## 🌐 API Reference

### Public Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/api/reports` | Submit new pothole report |
| `GET` | `/api/reports` | List reports (with filters) |
| `GET` | `/api/reports/:id` | Get single report (by ID or PTH-XXXX) |
| `POST` | `/api/reports/:id/upvote` | Upvote a report |

#### POST /api/reports — Form Data Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `image` | File | ✅ | Pothole photo (JPG/PNG/WEBP, max 10MB) |
| `severity` | String | ✅ | `low` / `medium` / `high` |
| `locationSource` | String | ✅ | `gps` or `manual` |
| `lat` | Number | GPS only | Latitude |
| `lng` | Number | GPS only | Longitude |
| `street` | String | Manual only | Street/area |
| `city` | String | Manual only | City |
| `pinCode` | String | — | PIN code |
| `description` | String | — | Optional description |
| `reporterName` | String | — | Reporter name |
| `reporterContact` | String | — | Email or phone |

#### GET /api/reports — Query Params

| Param | Description |
|-------|-------------|
| `page` | Page number (default: 1) |
| `limit` | Results per page (default: 20) |
| `severity` | Filter: `low` / `medium` / `high` |
| `status` | Filter by status |
| `lat` + `lng` | Find reports near location |
| `radius` | Radius in meters (default: 5000) |
| `sortBy` | Field to sort by |
| `order` | `asc` or `desc` |

---

### Admin Endpoints (JWT Required)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/admin/login` | Login and get JWT token |
| `GET` | `/api/admin/me` | Get current admin info |
| `GET` | `/api/admin/reports` | List all reports (admin view) |
| `GET` | `/api/admin/reports/stats` | Dashboard statistics |
| `PATCH` | `/api/admin/reports/:id/status` | Update report status |
| `DELETE` | `/api/admin/reports/:id` | Delete report (superadmin) |
| `POST` | `/api/admin/create` | Create admin (superadmin) |
| `GET` | `/api/admin/list` | List all admins (superadmin) |

#### PATCH /api/admin/reports/:id/status — Body

```json
{
  "status": "assigned",
  "assignedTo": "PWD Team 4",
  "resolvedNotes": "Scheduled for repair on Monday"
}
```

**Valid statuses:** `pending` → `under_review` → `assigned` → `in_progress` → `resolved` / `rejected`

---

## 🔑 Authentication

```
POST /api/admin/login
→ Returns: { token: "Bearer eyJ..." }

# Use in all admin requests:
Authorization: Bearer <token>
```

---

## 🔔 Notifications

- **Reporter email** — confirmation on submission + status update emails
- **Reporter SMS** — if phone number provided (via Twilio)
- **Admin email alert** — on every new report submission

---

## 🛡️ Security Features

- Helmet.js security headers
- CORS configured per environment
- Rate limiting: 10 reports per 15min, 10 logins per hour
- JWT-based admin auth
- Password hashing with bcryptjs (12 rounds)
- File type + size validation on uploads

---

## ☁️ Image Storage

Images are uploaded to **Cloudinary** (not stored locally). Each image:
- Gets auto-optimized (width: 1200px, quality: auto, format: auto)
- Stored in `patchit/reports/` folder
- Deleted from Cloudinary when report is deleted
