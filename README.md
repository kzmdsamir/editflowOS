# EditFlow OS

EditFlow OS is a specialized SaaS project management system designed specifically for video editors and their clients. It streamlines the video review process with timestamp-based commenting, automated folder management, and secure file handling.

![EditFlow OS Banner](https://via.placeholder.com/1200x400?text=EditFlow+OS+Project+Management)

## 🚀 Key Features

- **Studio Workspaces**: Every user belongs to a Studio. Owners can manage studio projects and members.
- **Many-to-Many Assignments**: Assign multiple Editors and Clients to a single project using explicit junction tables.
- **Project Management**: Create and manage video editing projects within a studio context.
- **Video Review Interface**: Leave precise, timestamp-based comments directly on video files.
- **Automated Workflows**: Automatic folder generation and file categorization (Raw, Export, Final).
- **Revision Control**: Enforce revision limits based on project settings.
- **User Roles & Security**: Role-based access control (Owner, Editor, Client) with enforced guards for project creation.
- **Secure File Handling**: Managed file uploads and downloads with payment status verification.

## 🛠️ Tech Stack

### Frontend
- **Framework**: [Next.js 14](https://nextjs.org/) (App Router)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **UI Components**: [shadcn/ui](https://ui.shadcn.com/) (Radix UI)
- **Animations**: [Framer Motion](https://www.framer.com/motion/)
- **State/Data**: Axios, Lucide React Icons

### Backend
- **Runtime**: [Node.js](https://nodejs.org/) & [Express](https://expressjs.com/)
- **ORM**: [Prisma](https://www.prisma.io/)
- **Database**: MySQL (supported via Prisma)
- **Authentication**: JWT & Bcryptjs
- **File Uploads**: Multer
- **Language**: [TypeScript](https://www.typescriptlang.org/)

## 📂 Project Structure

```bash
editflow-os/
├── backend/            # Express API Server
│   ├── prisma/         # Database schema & migrations
│   ├── src/            # Source code (routes, controllers, middleware, lib)
│   └── ...
├── frontend/           # Next.js Client
│   ├── app/            # Next.js App Router (pages & components)
│   ├── components/     # UI components
│   └── ...
└── dababase.sql       # Initial database export
```

## ⚙️ Setup & Installation

### Prerequisites
- Node.js (v18+)
- MySQL Database
- npm or yarn

### 1. Clone the Repository
```bash
git clone https://github.com/kzmdsamir/editflowOS.git
cd editflowOS
```

### 2. Backend Configuration
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Setup environment variables:
   Create a `.env` file based on `.env.example` and add your database URL:
   ```env
   DATABASE_URL="mysql://user:password@localhost:3306/editflow_os"
   JWT_SECRET="your_jwt_secret"
   ```
4. Run Prisma migrations:
   ```bash
   npm run prisma:migrate
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```

### 3. Frontend Configuration
1. Navigate to the frontend directory:
   ```bash
   cd ../frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Setup environment variables:
   Create a `.env.local` file:
   ```env
   NEXT_PUBLIC_API_URL="http://localhost:5000/api"
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## 📝 License

Distributed under the MIT License. See `LICENSE` for more information.

## 📧 Contact

Your Name - [kzmdsamir](https://github.com/kzmdsamir)

Project Link: [https://github.com/kzmdsamir/editflowOS](https://github.com/kzmdsamir/editflowOS)
