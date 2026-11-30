# Pulse Chat

Full-stack private 1-to-1 chat application using:
- React + Vite
- Node.js + Express
- MongoDB + Mongoose
- JWT authentication
- bcrypt password hashing
- Socket.IO realtime messaging

## Requirements
- Node.js 20+ recommended
- MongoDB local or MongoDB Atlas

## Setup

### 1. Server
```bash
cd server
npm install
copy .env.example .env
```

Edit `.env` and set `MONGO_URI` and a strong `JWT_SECRET`.

Start:
```bash
npm run dev
```

### 2. Client
Open another terminal:
```bash
cd client
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173

## Test
Create two accounts in two browser tabs/windows. Search for the other user, start a private chat, and send messages.

Messages are persisted in MongoDB and delivered in realtime through Socket.IO.

## Production notes
Use HTTPS, strong secrets, secure HttpOnly refresh cookies, rate limiting, validation, pagination, and Redis adapter when horizontally scaling Socket.IO.
