<div align="center">

<h1>✂️ EditFlow OS</h1>
<p><strong>Enterprise-Grade Video Collaboration Platform for Studios &amp; Clients</strong></p>

<p>
  <img src="https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=next.js" alt="Next.js 14" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Prisma-5-2d3748?style=for-the-badge&logo=prisma" alt="Prisma" />
  <img src="https://img.shields.io/badge/MySQL-8-4479a1?style=for-the-badge&logo=mysql" alt="MySQL" />
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?style=for-the-badge&logo=socket.io" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License" />
</p>

<p>EditFlow OS is a full-stack SaaS video collaboration platform that connects video editing studios with their clients. It provides structured project management, a real-time video review and feedback system, order-based media delivery workflows, and live status synchronization — all built to enterprise standards.</p>

</div>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Core Features](#-core-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Database Schema](#-database-schema)
- [API Reference](#-api-reference)
- [Project Structure](#-project-structure)
- [Environment Variables](#-environment-variables)
- [Getting Started](#-getting-started)
- [Role & Permission Matrix](#-role--permission-matrix)
- [Real-Time Events](#-real-time-events-socketio)
- [Deployment](#-deployment)
- [License](#-license)

---

## 🎯 Overview

EditFlow OS solves a critical problem in the video production industry: **fragmented communication between studios and clients**. Raw files arrive via email, feedback is scattered across messages, revision requests have no audit trail, and deliverable approvals happen in separate threads.

EditFlow OS consolidates all of this into a single, structured platform:

- Studio owners manage projects, clients, and editors from a unified workspace
- Clients submit video orders, upload raw footage, and review deliverables in a purpose-built interface
- Editors receive scoped assignments, upload drafts, and track revision feedback in real time
- All state changes — order acceptance, revision requests, file approvals — propagate instantly via WebSocket events

---

## ✨ Core Features

### 1. 🏢 Studio Workspace Management
- Every account belongs to a **Studio** — the top-level organizational unit
- Studio owners manage all members, projects, and client relationships from a central dashboard
- Editors and clients are invite-only via **role-locked invite tokens** — email is pre-filled and the role is set server-side at registration, preventing role spoofing
- Per-studio branding through studio name association on all clients' interfaces

### 2. 📁 Project Management
- Full CRUD for video projects with deadline tracking and status lifecycle: `active → review → completed → archived`
- Project-level **revision limit** enforcement (configurable; unlimited with value `999`)
- Per-project member assignment: multiple editors and multiple clients per project via explicit junction table (`ProjectMember`)
- Project timeline progress indicator based on creation date vs. deadline
- Owner can remove editors and clients individually from within the project page

### 3. 📦 Order-Based Video Workflow
Video work is organized around **Orders**, not just files. Each order represents a discrete video deliverable unit.

**Order lifecycle** (8 states):

| Status | Who Sets It | Meaning |
|--------|-------------|---------|
| `pending` | Client (auto) | Order submitted, awaiting studio review |
| `accepted` | Studio Owner | Order confirmed, work will begin |
| `working` | Studio Owner | Editor actively working |
| `in_review` | Studio Owner | Draft ready for client inspection |
| `delivered` | Studio Owner | Final file delivered |
| `completed` | Studio Owner | Client confirmed delivery |
| `archived` | Studio Owner | Closed for historical record |
| `declined` | Studio Owner | Rejected with optional reason |

**Key behaviors:**
- Studio owner sees **Accept** and **Decline** action buttons on any `pending` order
- Decline supports an optional free-text **decline reason** visible to the client
- Owner can advance status with one-tap advancement buttons (no manual typing)
- Visual **progress stepper** on every order card showing current stage at a glance
- All status changes broadcast in real time via `order:accepted` and `order:status_updated` Socket.IO events

### 4. 📂 Structured Per-Order Media System
Files are no longer globally associated with a project — they are **scoped to a specific order**.

Each order card expands to reveal 4 distinct file sections:
- **External Drive Link** — Google Drive / Dropbox URL, validated on submission
- **Raw Files** — Client-uploaded source footage, tagged with `fileType: raw` and `orderId`
- **Drafts / Review Versions** — Editor-uploaded exports (`fileType: export | review`) awaiting client feedback
- **Approved Deliverables** — Files promoted to `fileType: final`, locked and confirmed

Upload within an order context automatically links the file to that `orderId` — no cross-order file mixing.

### 5. 🎬 Video Review Interface
- Full-page video review session at `/projects/:id/review`
- Timestamp-based commenting: comments are anchored to an exact video timecode
- **Draft comment mode**: clients compose feedback privately before submitting — marked with an amber badge
- **Batch revision submission**: "Submit Feedback & Request Revision" button publishes all draft comments at once and increments `revisionUsed`
- Editor/owner can mark individual comments as **Resolved** with a single click
- Video seek-to-timestamp on comment click for rapid feedback processing

### 6. ✅ Approve Deliverable Flow
- Client-facing **Approve Deliverable** button on any file with `fileType: review | export`
- Approval promotes the file to `fileType: final`, locking it
- Authorization is enforced server-side: the client must be a **verified project member** — not just the file uploader — to approve
- Confirmation modal prevents accidental approvals

### 7. 💬 Unified Collaboration Panel (Sidebar)
The right sidebar's "Collaboration" module merges what were previously two separate widgets:

- **Revision Counter** — `X / N` with animated progress bar (cyan → amber → red as limit approaches)
- **Comment Feed** — all project feedback in a compact, scrollable timeline with draft badges and resolve actions
- **Submit Revision CTA** — visible only to clients who have un-submitted draft comments
- **Open Review Session** link — available whenever final/review files exist

### 8. 💬 Real-Time Chat System (Socket.IO)
- Project-scoped floating chat panel (`ChatPanel`) anchored to every project page
- Messages persisted to the database (`ChatMessage` model) and delivered instantly via WebSocket
- **Unread message badge** counter on the chat toggle button
- **Online/offline presence** indicators for active users in the same project room
- Studio name and client name displayed in the chat header
- JWT-authenticated socket connections — unauthorized users cannot join project rooms

### 9. 📅 Meeting Scheduling System
- Studio owners can schedule **video review meetings** directly from the project page
- Supports **Zoom** and **Google Meet** platforms with auto-generated meeting link formats
- Meeting metadata (platform, scheduled time, link, notes) persisted to the `Meeting` model
- Meeting status lifecycle: `scheduled → completed → cancelled`
- Meeting list visible in the project sidebar for all project members

### 10. 🔐 Invite-Based Account Creation
- Studio owners send invites via email with a **secure one-time token**
- Invite link pre-populates the registration form: email is locked, role is hidden and enforced server-side
- `inviteToken` is validated on register — user is auto-assigned the correct role and `studioId`
- Prevents unauthorized role selection (no client can register as an editor by modifying the URL)

### 11. 💰 Payment Records
- Per-project payment records with `amount`, `status` (`pending | paid`), and optional `note`
- Payment status visible to clients and owners in the sidebar
- Foundation for future Stripe payment integration

### 12. 🔔 Notification System
- Server-side `Notification` model for system events (invites, updates, status changes)
- Notification badge on the header with unread count
- Persisted notifications queryable by user

---

## 🛠️ Tech Stack

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| **Next.js** | 14 (App Router) | React framework, routing, SSR |
| **TypeScript** | 5 | Type safety across entire application |
| **Tailwind CSS** | 3.4 | Utility-first styling, dark tema system |
| **Framer Motion** | 11 | Page transitions and micro-animations |
| **Socket.IO Client** | 4.8 | Real-time WebSocket communication |
| **Axios** | 1.6 | HTTP client with interceptors and JWT injection |
| **Radix UI** | Various | Accessible unstyled UI primitives |
| **Lucide React** | 0.344 | Consistent icon system |
| **date-fns** | 3.3 | Date formatting and manipulation |

### Backend
| Technology | Version | Purpose |
|---|---|---|
| **Node.js** | 18+ | JavaScript runtime |
| **Express** | 4.18 | HTTP server and routing |
| **TypeScript** | 5.3 | Full type coverage on API layer |
| **Prisma** | 5.10 | Type-safe ORM, migrations, schema management |
| **MySQL** | 8 | Relational database |
| **Socket.IO** | 4.8 | WebSocket server for real-time events |
| **JWT** | 9 | Stateless authentication tokens |
| **bcryptjs** | 2.4 | Secure password hashing |
| **Multer** | 1.4 | Multipart form data / file upload handling |
| **Nodemailer** | 8 | Transactional email (invites, notifications) |
| **uuid** | 9 | Unique ID generation for invite tokens |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT BROWSER                        │
│  Next.js 14 App Router  +  Socket.IO Client                  │
└──────────────┬──────────────────────────┬───────────────────┘
               │ HTTP (REST API)          │ WebSocket
               ▼                          ▼
┌─────────────────────────────────────────────────────────────┐
│                     BACKEND (Node/Express)                    │
│                                                              │
│  ┌──────────┐  ┌───────────┐  ┌───────────┐  ┌──────────┐  │
│  │  Auth    │  │ Projects  │  │  Files    │  │ Orders   │  │
│  │ Routes   │  │ Routes    │  │  Routes   │  │ Routes   │  │
│  └──────────┘  └───────────┘  └───────────┘  └──────────┘  │
│  ┌──────────┐  ┌───────────┐  ┌───────────┐  ┌──────────┐  │
│  │  Chat    │  │ Comments  │  │ Meetings  │  │ Studio   │  │
│  │ Routes   │  │ Routes    │  │  Routes   │  │ Routes   │  │
│  └──────────┘  └───────────┘  └───────────┘  └──────────┘  │
│                                                              │
│  ┌─────────────────────────────────────────────────────┐    │
│  │          Socket.IO Server  (project:* rooms)        │    │
│  │  Events: order:*, chat:message, revision:*, files   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                              │
│  ┌─────────────────────────────────────────────────────┐    │
│  │          Prisma ORM  →  MySQL 8                      │    │
│  └─────────────────────────────────────────────────────┘    │
│            │                                                  │
│  ┌─────────▼────────┐    ┌──────────────────────┐           │
│  │  /storage (local)│    │  Nodemailer (SMTP)    │           │
│  │  File uploads    │    │  Invite emails        │           │
│  └──────────────────┘    └──────────────────────┘           │
└─────────────────────────────────────────────────────────────┘
```

---

## 🗄️ Database Schema

### Core Models

```
User ─────── Studio (owner 1:1, members N:M)
  │
  ├── ProjectMember (N:M) ─── Project
  │                              ├── File (with orderId FK, optional)
  │                              ├── Comment (timestamp-based)
  │                              ├── ChatMessage
  │                              ├── Meeting
  │                              ├── Payment (1:1)
  │                              ├── Order ─── File[] (OrderFiles relation)
  │                              └── StudioInvite
  │
  └── Notification (per user)
```

### Key Enums
```prisma
enum Role               { owner | editor | client }
enum FileType           { raw | export | review | final }
enum ProjectStatus      { active | review | completed | archived }
enum PaymentStatus      { pending | paid }
enum SubscriptionPlan   { free | pro | agency }
```

### Order Status Values (string, validated server-side)
```
pending → accepted → working → in_review → delivered → completed → archived
                                                                  ↘ declined
```

---

## 📡 API Reference

All endpoints are prefixed with `/api`. JWT Bearer token required on all routes except `/api/auth/*`.

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/auth/register` | Register new user (supports invite token) |
| `POST` | `/auth/login` | Login, returns JWT |
| `GET` | `/auth/me` | Get current authenticated user |

### Projects
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/projects` | List all projects the user belongs to |
| `POST` | `/projects` | Create a new project (owner only) |
| `GET` | `/projects/:id` | Get project with members, files, comments |
| `PATCH` | `/projects/:id` | Update project settings |
| `DELETE` | `/projects/:id` | Delete project |
| `POST` | `/projects/:id/assign-editor` | Assign editor by email |
| `DELETE` | `/projects/:id/remove-editor/:userId` | Remove editor |
| `POST` | `/projects/:id/share-client` | Invite client by email |
| `DELETE` | `/projects/:id/remove-client/:userId` | Remove client |
| `POST` | `/projects/:id/submit-revision` | Batch publish draft comments, increment revision count |

### Files
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/files/:projectId/upload` | Upload a file (supports `orderId` for scoping) |
| `GET` | `/files/:projectId` | List all files in a project |
| `PATCH` | `/files/:fileId` | Update file metadata or promote `fileType` |
| `DELETE` | `/files/:fileId` | Delete file |
| `GET` | `/files/:fileId/stream` | Stream video file |

**File Type Promotion Rules:**
- `editor/owner`: `export → review` (submit for client review)
- `client/owner`: `review → final` OR `export → final` (approve deliverable)
- Clients can only promote files where they are a verified **project member**

### Orders
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/projects/:id/orders` | List all orders with scoped files |
| `POST` | `/projects/:id/orders` | Create order (client/owner) |
| `PATCH` | `/projects/:id/orders/:orderId` | Update order status/metadata |
| `POST` | `/projects/:id/orders/:orderId/accept` | Accept order — owner only |
| `POST` | `/projects/:id/orders/:orderId/decline` | Decline order with reason — owner only |

### Comments
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/comments/:projectId` | Get all project comments (drafts filtered by viewer) |
| `POST` | `/comments/:projectId` | Create a comment (supports `isDraft`) |
| `PATCH` | `/comments/:commentId/resolve` | Mark comment as resolved |
| `DELETE` | `/comments/:commentId` | Delete a comment |

### Chat
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/projects/:id/chat` | Fetch message history |
| `POST` | `/projects/:id/chat` | Send and persist a message |

### Meetings
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/projects/:id/meetings` | List scheduled meetings |
| `POST` | `/projects/:id/meetings` | Schedule a meeting |
| `PATCH` | `/projects/:id/meetings/:meetingId` | Update meeting status |

### Studio
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/studio/invite` | Send invite email with role-locked token |
| `GET` | `/studio/members` | List studio members |

---

## 📂 Project Structure

```
editflowOS/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Single source of truth for DB models
│   │   └── migrations/            # Versioned SQL migration history
│   ├── src/
│   │   ├── controllers/
│   │   │   ├── auth.controller.ts
│   │   │   ├── project.controller.ts
│   │   │   ├── file.controller.ts    # Upload, stream, update, promote fileType
│   │   │   ├── comment.controller.ts # Draft mode + batch revision submit
│   │   │   ├── order.controller.ts   # Accept, decline, status progression
│   │   │   ├── chat.controller.ts
│   │   │   ├── meeting.controller.ts
│   │   │   ├── payment.controller.ts
│   │   │   └── studio.controller.ts
│   │   ├── middleware/
│   │   │   └── auth.middleware.ts  # JWT verification + user injection
│   │   ├── routes/
│   │   │   └── *.routes.ts        # One file per domain
│   │   ├── lib/
│   │   │   └── prisma.ts          # Singleton Prisma client
│   │   ├── utils/
│   │   │   └── sendEmail.ts       # Nodemailer helper
│   │   ├── socket.ts              # Socket.IO server, rooms, JWT auth
│   │   └── index.ts               # Express app bootstrap
│   ├── storage/                   # Local file uploads (gitignored)
│   ├── .env                       # Environment variables (gitignored)
│   └── package.json
│
├── frontend/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── register/page.tsx  # Invite-token aware, locks email/role
│   │   ├── dashboard/page.tsx
│   │   ├── projects/
│   │   │   ├── page.tsx           # Project list
│   │   │   └── [id]/
│   │   │       ├── page.tsx       # Project detail + sidebar
│   │   │       └── review/page.tsx # Video review with timestamp comments
│   │   └── settings/page.tsx
│   ├── components/
│   │   ├── layout/
│   │   │   └── AppLayout.tsx      # Shell with ChatPanel integration
│   │   ├── ClientOrders.tsx       # Order cards with stepper, accept/decline, file upload
│   │   ├── CollaborationPanel.tsx # Merged revisions + comments sidebar module
│   │   ├── ChatPanel.tsx          # Floating real-time chat
│   │   └── ScheduleMeetingModal.tsx
│   ├── lib/
│   │   ├── api.ts                 # Axios instance with JWT interceptor
│   │   ├── auth-context.tsx       # React context for auth state
│   │   ├── types.ts               # Shared TypeScript interfaces
│   │   └── utils.ts               # Date, bytes, status color helpers
│   ├── .env.local                 # Frontend env (gitignored)
│   └── package.json
│
└── README.md
```

---

## 🔑 Environment Variables

### Backend — `backend/.env`

```env
# Database
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/editflow_os"

# Authentication
JWT_SECRET="your-256-bit-secret"
JWT_EXPIRES_IN="7d"

# Server
PORT=5000
FRONTEND_URL="http://localhost:3000"

# File Storage
STORAGE_PATH="./storage"

# Email (Nodemailer)
EMAIL_HOST="smtp.gmail.com"
EMAIL_PORT=587
EMAIL_USER="your@email.com"
EMAIL_PASS="your-app-password"

# (Future) Stripe
STRIPE_SECRET_KEY=""
```

### Frontend — `frontend/.env.local`

```env
NEXT_PUBLIC_API_URL="http://localhost:5000/api"
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** ≥ 18.0
- **MySQL** 8.0 running locally or via Docker
- **npm** ≥ 9.0

### 1. Clone
```bash
git clone https://github.com/kzmdsamir/editflowOS.git
cd editflowOS
```

### 2. Database Setup
```bash
# Create the database
mysql -u root -p -e "CREATE DATABASE editflow_os CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

### 3. Backend Setup
```bash
cd backend
npm install

# Create .env from the template above
# Then run migrations and generate Prisma client
npx prisma migrate dev
npx prisma generate

# Start dev server (hot-reload with ts-node-dev)
npm run dev
# → API available at http://localhost:5000
# → Socket.IO ready on same port
```

### 4. Frontend Setup
```bash
cd ../frontend
npm install

# Create .env.local with NEXT_PUBLIC_API_URL
npm run dev
# → App available at http://localhost:3000
```

### 5. First-Time Usage
1. Navigate to `http://localhost:3000/register` to create an **owner** account
2. Log in — a Studio is automatically created for your account
3. Create a **Project** from the dashboard
4. Go to **Studio → Invite** to send invite emails to editors and clients
5. Clients accept the invite link, register with the locked role, and can immediately create orders on the project

---

## 👥 Role & Permission Matrix

| Action | Owner | Editor | Client |
|--------|:-----:|:------:|:------:|
| Create project | ✅ | ❌ | ❌ |
| Invite editor / client | ✅ | ❌ | ❌ |
| Upload `export` file | ✅ | ✅ | ❌ |
| Upload `raw` file | ✅ | ❌ | ✅ |
| Promote file `export → review` | ✅ | ✅ | ❌ |
| Approve file (promote to `final`) | ✅ | ❌ | ✅ (project member) |
| Create order | ✅ | ❌ | ✅ |
| Accept / Decline order | ✅ | ❌ | ❌ |
| Advance order status | ✅ | ❌ | ❌ |
| Post comments | ✅ | ✅ | ✅ |
| Submit revision request | ✅ | ❌ | ✅ |
| Resolve comment | ✅ | ✅ | ❌ |
| Schedule meeting | ✅ | ❌ | ❌ |
| View payment | ✅ | ❌ | ✅ |
| Delete project | ✅ | ❌ | ❌ |

---

## ⚡ Real-Time Events (Socket.IO)

All events are scoped to a **project room**: `project:{projectId}`. Clients join their room on connection after JWT validation.

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `join:project` | `projectId: string` | Join a project's room |

### Server → Client (Broadcasts)
| Event | Payload | Description |
|-------|---------|-------------|
| `order:created` | `{ order }` | New order submitted by client |
| `order:accepted` | `{ order }` | Owner accepted a pending order |
| `order:status_updated` | `{ order }` | Any order status change |
| `chat:message` | `{ message }` | New chat message in the project |
| `user:online` | `{ userId }` | User joined the project room |
| `user:offline` | `{ userId }` | User disconnected from the project room |
| `revision:requested` | `{ projectId }` | Client submitted a revision batch |

---

## 🚢 Deployment

### Backend (Production)

```bash
cd backend
npm run build       # Compiles TypeScript → dist/
npm run start       # Runs compiled Node.js

# Recommended: PM2 for process management
pm2 start dist/index.js --name editflow-api
```

### Frontend (Production)

```bash
cd frontend
npm run build       # Next.js production build
npm run start       # Starts Next.js production server

# Or deploy to Vercel:
vercel --prod
```

### Environment Checklist for Production
- [ ] `DATABASE_URL` points to production MySQL
- [ ] `JWT_SECRET` is a cryptographically random 256-bit string
- [ ] `FRONTEND_URL` matches your production domain (CORS)
- [ ] `EMAIL_HOST/USER/PASS` configured for your SMTP provider
- [ ] `STORAGE_PATH` configured (or replace with S3/Cloudflare R2 for scale)
- [ ] Run `npx prisma migrate deploy` (not `migrate dev`) in production

---

## 🗺️ Roadmap

- [ ] **Stripe Integration** — Collect payment from clients directly in the platform
- [ ] **Zoom / Google Meet OAuth** — Generate valid meeting links via official APIs
- [ ] **S3 / Cloudflare R2** — Replace local `./storage` with cloud object storage
- [ ] **Email Notifications** — Meeting reminders, order status changes, revision alerts
- [ ] **Mobile Responsive** — Optimize review interface for tablet/mobile viewers
- [ ] **Version History** — Track all versions of a file with diff view
- [ ] **Editor Analytics** — Turnaround time, revision frequency, delivery stats dashboard

---

## 📝 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.

---

## 👤 Author

**kzmdsamir**
- GitHub: [@kzmdsamir](https://github.com/kzmdsamir)
- Project: [https://github.com/kzmdsamir/editflowOS](https://github.com/kzmdsamir/editflowOS)

---

<div align="center">
  <p>Built with ❤️ for video studios and their clients.</p>
</div>
