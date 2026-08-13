# MediCab — Modified Version
## Emergency Ambulance Booking & Hospital Management System

### Changes in this version:
- ✅ ICU rooms REMOVED — patients cannot see or book ICU rooms
- ✅ Phone calls DISABLED — chat is the only communication
- ✅ Receptionists BLOCKED from adding ICU room type

---

## How to Run (3 Terminals)

### Terminal 1 — Start MongoDB
```
cd "C:\Program Files\MongoDB\Server\8.2\bin"
.\mongod --dbpath "C:\data\db"
```

### Terminal 2 — Start Backend
```
cd medicab-v3\backend
npm install
npm run dev
```

### Terminal 3 — Start Frontend
```
cd medicab-v3\frontend
npm install
npm start
```

### Open Browser
```
http://localhost:3000
```

---

## Environment Setup
Create `backend/.env` file with:
```
MONGO_URI=mongodb://localhost:27017/ambocab
JWT_SECRET=ambocab_v3_super_secret_2024
PORT=5000
```
