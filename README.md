# Hotel Booking Platform API

Node.js and Express API for hotel owners and customers. It uses PostgreSQL for storage, JWT for authentication, bcrypt for password hashing, and Zod for request validation.

## Requirements

- Node.js 24 or a compatible supported Node.js release
- PostgreSQL
- npm

## Setup

```sh
npm install
```

Create a `.env` file in the project root. The server currently requires all three variables at startup:

```env
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
SECRET_KEY=replace-with-a-long-random-secret
```

Keep `.env` and database credentials out of source control. Use a unique, high-entropy `SECRET_KEY` in each deployed environment. The database must be reachable before API requests that access data can succeed.

## Database setup

The application does not currently include migrations. Create the tables before starting the server. The API omits IDs in its `INSERT` statements, so every table's ID column needs a database-generated default. This PostgreSQL schema uses `gen_random_uuid()` and text IDs:

```sql
CREATE TABLE users (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('customer', 'owner')),
    phone VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE hotels (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    owner_id TEXT NOT NULL REFERENCES users(id),
    name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
    rating DECIMAL(2,1) NOT NULL DEFAULT 0.0,
    total_reviews INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE rooms (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
    room_number VARCHAR(50) NOT NULL,
    room_type VARCHAR(100) NOT NULL,
    price_per_night DECIMAL(10,2) NOT NULL CHECK (price_per_night > 0),
    max_occupancy INTEGER NOT NULL CHECK (max_occupancy > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (hotel_id, room_number)
);

CREATE TABLE bookings (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT NOT NULL REFERENCES users(id),
    room_id TEXT NOT NULL REFERENCES rooms(id),
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    guests INTEGER NOT NULL CHECK (guests > 0),
    total_price DECIMAL(10,2) NOT NULL CHECK (total_price >= 0),
    status VARCHAR(50) NOT NULL DEFAULT 'confirmed',
    booking_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    cancelled_at TIMESTAMPTZ,
    CHECK (check_out_date > check_in_date)
);

CREATE TABLE reviews (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT NOT NULL REFERENCES users(id),
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX bookings_user_id_idx ON bookings(user_id);
CREATE INDEX bookings_room_dates_idx ON bookings(room_id, check_in_date, check_out_date);
CREATE INDEX rooms_hotel_id_idx ON rooms(hotel_id);
```

The booking endpoint serializes booking attempts by locking the room row and checks for overlapping confirmed bookings. Back up the database and apply schema changes through a migration process before deploying schema updates.

## Run locally

```sh
node index.js
```

The service listens on `PORT`. `GET /health` is a simple process health endpoint; it does not check database connectivity.

## API routes

| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | No | Process health |
| `POST` | `/api/auth/signup` | No | Create an account |
| `POST` | `/api/auth/login` | No | Sign in and receive a JWT |
| `POST` | `/api/hotels` | Owner | Create a hotel |
| `GET` | `/api/hotels` | No | Search hotels |
| `GET` | `/api/hotels/:hotelId` | Yes | Get a hotel and its rooms |
| `POST` | `/api/hotels/:hotelId/rooms` | Owner | Add a room to an owned hotel |
| `POST` | `/api/bookings` | Yes | Book a room |
| `GET` | `/api/bookings` | Yes | List the signed-in user's bookings |
| `PUT` | `/api/bookings/:bookingId/cancel` | Yes | Cancel an owned booking |
| `POST` | `/api/reviews` | Yes | Review an eligible completed booking |

Authenticated routes accept `Authorization: Bearer <JWT_TOKEN>`. Signup accepts `name`, `email`, `password`, optional `role` (`customer` or `owner`), and optional `phone`. Hotel search supports `city`, `country`, and `minRating`. The current `minPrice` and `maxPrice` filters are not production ready: the hotels table has no `price` column, so those filters need to query room prices before use.

Successful responses use `{ "success": true, "data": ..., "error": null }`. Errors use `{ "success": false, "data": null, "error": "ERROR_CODE" }`.

## Docker

Build and run with the same port configured in `PORT`:

```sh
docker build -t hotel-booking-api .
docker run --rm -p 3000:3000 \
  -e PORT=3000 \
  -e DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/DATABASE' \
  -e SECRET_KEY='replace-with-a-long-random-secret' \
  hotel-booking-api
```

The current Dockerfile declares `EXPOSE 80`; update that declaration to match the chosen `PORT` when changing the image configuration. Supply secrets through your deployment platform rather than baking them into the image.

