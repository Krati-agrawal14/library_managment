# 📚 LibraryOS — Library Management System

A full-stack, premium Library Management System built with Node.js, Express, MySQL, and a modern vanilla JS frontend.

---

## 🖥️ Screenshots

- **Login**: Clean dark login with animated background  
- **Dashboard**: Stats cards + overdue overview  
- **Admin Panel**: Full Maintenance + Reports + Transactions  
- **User Panel**: Reports + Transactions only  

---

## ⚙️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3 (CSS Variables), Vanilla JS |
| Backend | Node.js + Express.js |
| Database | MySQL 8.x |
| Auth | JWT (JSON Web Tokens) |
| Password | bcryptjs |

---

## 🚀 Setup Instructions

### Prerequisites
- Node.js 16+
- MySQL 8.x
- npm

### Step 1 — Database Setup

```bash
mysql -u root -p < database/schema.sql
```

This creates the `library_db` database and populates it with sample data.

### Step 2 — Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your MySQL credentials
```

### Step 3 — Configure .env

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=library_db
JWT_SECRET=change_this_to_a_long_random_string
FINE_PER_DAY=5
```

### Step 4 — Run the App

```bash
cd backend
npm run dev        # Development (with nodemon)
# OR
npm start          # Production
```

Open your browser: **http://localhost:5000**

---

## 🔑 Default Credentials

| Role | Username | Password |
|------|---------|----------|
| Admin | `adm` | `password` |
| User | `user` | `password` |

> **Note:** Change these passwords immediately in production!

---

## 📁 Project Structure

```
library-management-system/
├── backend/
│   ├── config/
│   │   └── db.js              # MySQL pool connection
│   ├── controllers/
│   │   ├── authController.js  # Login, JWT
│   │   ├── itemsController.js # Books & Movies CRUD
│   │   ├── membershipsController.js
│   │   ├── transactionsController.js
│   │   └── usersController.js # Users + Dashboard stats
│   ├── middleware/
│   │   └── auth.js            # JWT + admin middleware
│   ├── routes/
│   │   ├── auth.js
│   │   ├── items.js
│   │   ├── memberships.js
│   │   ├── transactions.js
│   │   └── users.js
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── index.html             # Single-page app shell
│   ├── styles.css             # Premium UI styles
│   └── app.js                 # All JS logic
├── database/
│   └── schema.sql             # Tables + sample data
└── README.md
```

---

## 📡 API Documentation

### Auth
| Method | Endpoint | Description |
|--------|---------|-------------|
| POST | `/api/auth/login` | Login — returns JWT |
| GET | `/api/auth/me` | Get current user |

### Items (Books & Movies)
| Method | Endpoint | Description |
|--------|---------|-------------|
| GET | `/api/items` | List items (search, type, category, status filters) |
| GET | `/api/items/:id` | Get single item |
| POST | `/api/items` | Add item (Admin only) |
| PUT | `/api/items/:id` | Update item (Admin only) |
| DELETE | `/api/items/:id` | Delete item (Admin only) |

### Memberships
| Method | Endpoint | Description |
|--------|---------|-------------|
| GET | `/api/memberships` | List memberships |
| GET | `/api/memberships/:id` | Get one membership |
| POST | `/api/memberships` | Add membership (Admin only) |
| PUT | `/api/memberships/:id` | Update/extend/cancel (Admin only) |

### Transactions
| Method | Endpoint | Description |
|--------|---------|-------------|
| GET | `/api/transactions` | All transactions |
| GET | `/api/transactions/check-availability` | Search available items |
| GET | `/api/transactions/active-issues` | Currently issued items |
| GET | `/api/transactions/overdue` | Overdue items with fine calc |
| GET | `/api/transactions/requests` | Issue requests |
| POST | `/api/transactions/issue` | Issue book to member |
| POST | `/api/transactions/return` | Return book |
| POST | `/api/transactions/pay-fine` | Pay fine + complete return |
| POST | `/api/transactions/request` | Place issue request |

### Users
| Method | Endpoint | Description |
|--------|---------|-------------|
| GET | `/api/users/dashboard` | Dashboard statistics |
| GET | `/api/users` | List users (Admin only) |
| POST | `/api/users` | Create user (Admin only) |
| PUT | `/api/users/:id` | Update user (Admin only) |

---

## 📋 Feature Checklist (from Excel Spec)

### From Specification
- ✅ Admin Login + User Login (separate roles)
- ✅ Admin: Maintenance + Reports + Transactions
- ✅ User: Reports + Transactions only (no Maintenance)
- ✅ Book Availability search (name + author dropdowns)
- ✅ Search results with radio button selection
- ✅ Issue Book form (issue date, return date = today+15, auto-filled author)
- ✅ Return Date auto-populated to 15 days ahead, editable ≤15 days max
- ✅ Return Book with serial number (mandatory), auto-filled fields
- ✅ Pay Fine page (all fields auto-filled, Fine Paid checkbox required)
- ✅ Reports: Master Books, Master Movies, Memberships, Active Issues, Overdue Returns, Issue Requests
- ✅ Maintenance: Add/Update Membership (6mo/1yr/2yr radio buttons)
- ✅ Add/Update Book/Movie (Book or Movie radio button, all fields required)
- ✅ User Management (New/Existing radio, Active + Admin checkboxes)
- ✅ Transaction Confirmed/Cancelled screens
- ✅ Password hidden on login pages

### Enhancements
- ✅ JWT authentication
- ✅ Fine calculation (₹5/day overdue, configurable via env)
- ✅ Dashboard with real-time statistics
- ✅ Responsive design (mobile + desktop)
- ✅ Category-based serial number system (SC, EC, FC, CH, PD)
- ✅ Book categories: Science, Economics, Fiction, Children, Personal Development
- ✅ Sample data included

---

## 🎨 Book Serial Number System

| Prefix | Category |
|--------|---------|
| `SC(B/M)000001` | Science |
| `EC(B/M)000001` | Economics |
| `FC(B/M)000001` | Fiction |
| `CH(B/M)000001` | Children |
| `PD(B/M)000001` | Personal Development |

B = Book, M = Movie

---

## 📝 Notes

- Fine rate is configurable via `FINE_PER_DAY` in `.env` (default: ₹5/day)
- Return date is auto-set to issue date + 15 days and cannot exceed 15 days
- Admin can access everything; regular users cannot access Maintenance
- All passwords are bcrypt hashed
