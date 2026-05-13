# Hotel Booking Platform Backend

A backend API for a **Hotel Booking Platform** built using **Node.js**, **Express.js**, **PostgreSQL**, **JWT**, **bcrypt**, and **Zod**.

This platform allows:

- **Hotel Owners** to list hotels and manage rooms
- **Customers** to search hotels, book rooms, cancel bookings, and leave reviews

---

## 🚀 Tech Stack

- Node.js  
- Express.js  
- PostgreSQL  
- JWT Authentication  
- bcrypt  
- Zod Validation  

---

## 📌 Features

### Authentication
- User Signup  
- User Login  
- JWT-based Authentication  
- Role-based authorization (`customer`, `owner`)  

### Hotel Management
- Owners can create hotels  
- Owners can add rooms  
- View all hotels  
- View hotel details with available rooms  

### Booking System
- Customers can book rooms  
- Prevents double booking  
- Only future bookings allowed  
- Owners cannot book their own hotels  
- Booking cancellation support  

### Reviews
- Customers can review hotels after completed stays  
- Prevent duplicate reviews  
- Auto update hotel ratings  

---

## 👥 User Roles

| Role | Description |
|------|-------------|
| `customer` | Can search hotels and book rooms |
| `owner` | Can create hotels and manage rooms |

---

## 📋 Business Rules

1. One hotel can have multiple rooms  
2. Owners cannot book rooms in their own hotels  
3. Bookings are allowed only for future dates  
4. No double booking for overlapping dates  
5. Customers can cancel bookings only up to 24 hours before check-in  
6. JWT required for all routes except signup/login  

---

# Database Schema

## Users Table

```sql
CREATE TABLE users (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('customer', 'owner')),
    phone VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## Hotels Table

```sql
CREATE TABLE hotels (
    id VARCHAR(255) PRIMARY KEY,
    owner_id VARCHAR(255) REFERENCES users(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    city VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    amenities JSONB DEFAULT '[]',
    rating DECIMAL(2,1) DEFAULT 0.0,
    total_reviews INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## Rooms Table

```sql
CREATE TABLE rooms (
    id VARCHAR(255) PRIMARY KEY,
    hotel_id VARCHAR(255) REFERENCES hotels(id) ON DELETE CASCADE,
    room_number VARCHAR(50) NOT NULL,
    room_type VARCHAR(100) NOT NULL,
    price_per_night DECIMAL(10,2) NOT NULL,
    max_occupancy INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(hotel_id, room_number)
);
```

## Bookings Table

```sql
CREATE TABLE bookings (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id),
    room_id VARCHAR(255) REFERENCES rooms(id),
    hotel_id VARCHAR(255) REFERENCES hotels(id),
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    guests INTEGER NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) DEFAULT 'confirmed',
    booking_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    cancelled_at TIMESTAMP
);
```

## Reviews Table

```sql
CREATE TABLE reviews (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id),
    hotel_id VARCHAR(255) REFERENCES hotels(id),
    booking_id VARCHAR(255) REFERENCES bookings(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

# API Endpoints

## Auth APIs
- `POST /api/auth/signup`
- `POST /api/auth/login`

## Hotel APIs
- `POST /api/hotels`
- `GET /api/hotels`
- `GET /api/hotels/:hotelId`

## Room APIs
- `POST /api/hotels/:hotelId/rooms`

## Booking APIs
- `POST /api/bookings`
- `GET /api/bookings`
- `PUT /api/bookings/:bookingId/cancel`

## Review APIs
- `POST /api/reviews`

---

# Installation

```bash
git clone https://github.com/your-username/hotel-booking-platform.git
cd hotel-booking-platform
npm install
```

---

# Environment Variables

Create a `.env` file:

```env
PORT=3000
DATABASE_URL=your_postgresql_connection_string
SECRET_KEY=your_jwt_secret
```

---

# Run Project

```bash
npm run dev
```

---

# Run Tests

```bash
bun test
```

---

# Authentication Header

```http
Authorization: Bearer <JWT_TOKEN>
```

---

# API Response Format

## Success Response

```json
{
  "success": true,
  "data": {},
  "error": null
}
```

## Error Response

```json
{
  "success": false,
  "data": null,
  "error": "ERROR_CODE"
}
```

---


