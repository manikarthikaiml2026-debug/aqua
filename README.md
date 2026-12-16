# AquaPrice — Aquaculture Price & Buyer Connect Platform

A React Native (Expo) mobile application and React JS website with a Node.js + Express + MongoDB backend supporting both **Farmers** (open browse for Karnataka, count-wise shrimp/prawn rates, Bar & Line analytics defaulting to 10 days with lazy-loaded 1W/1M/1Y/Custom ranges, 3 regional languages — English, Telugu, Kannada — calculator, rate-card screenshot sharing, and direct Call/WhatsApp buyer connect) and **Admin** (hidden single-login access, daily Karnataka price updates, dynamic menu categories, buyer directory, Resend email integration, and server-side paginated analytics).

## Quick Start

### 1. Backend (`backend/`)
1. Copy `backend/.env.example` to `backend/.env` and configure:
   - `MONGO_URI` (local MongoDB or MongoDB Atlas URI)
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD` (your hidden admin credentials)
   - `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (for password reset OTP and account-deletion emails)
   - `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
2. Install & seed:
   ```powershell
   cd backend
   npm install
   npm run seed
   npm run dev
   ```
3. Run tests (including MongoDB `IXSCAN` index verification):
   ```powershell
   npm test
   ```

### 2. Mobile App (`mobile/`)
1. Optionally copy `mobile/.env.example` to `mobile/.env` if targeting a remote backend URL.
2. Start Expo:
   ```powershell
   cd mobile
   npm install
   npx expo start
   ```
### 3. Website (`website/`)
1. `website/.env` is pre-configured with `VITE_API_URL=http://localhost:5000/api/v1` (see `website/.env.example`).
2. Start the React JS website:
   ```powershell
   cd website
   npm.cmd install
   npm.cmd run dev
   ```
3. Open `http://localhost:5173` in your browser. Logging in with your configured `ADMIN_EMAIL` and `ADMIN_PASSWORD` opens the Admin Workspace (with Sidebar Analytics, Bar & Line graphs, Karnataka Price Editor, Buyers, and Settings).

### 4. Deploying on Vercel (Backend + Website)
- **Backend project** (Root Directory: `backend`, configured with [backend/vercel.json](backend/vercel.json) and [backend/api/index.ts](backend/api/index.ts)):
  - Add Environment Variables in Vercel: `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CORS_ORIGIN=*`.
  - In **MongoDB Atlas -> Network Access**, allow `0.0.0.0/0` so Vercel serverless functions can connect.
- **Website project** (Root Directory: `website`, configured with [website/vercel.json](website/vercel.json)):
  - Add Environment Variable in Vercel: `VITE_API_URL=https://<your-backend-vercel-domain>/api/v1`.
