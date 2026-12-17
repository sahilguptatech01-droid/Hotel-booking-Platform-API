const { SignupSchema, LoginSchema } = require("./schema/signupSchema");
const HotelSchema = require("./schema/createhotelSchema");


require('dotenv').config()
if (!process.env.DATABASE_URL || !process.env.SECRET_KEY || !process.env.PORT) {
    console.error('FATAL: Missing DATABASE_URL or SECRET_KEY  or PORT in .env');
    process.exit(1);
}

const express = require('express');
const app = express();

const z = require('zod');

const jwt = require('jsonwebtoken');

const { Pool } = require('pg');

const bcrypt = require('bcrypt');



const pool = new Pool({
    connectionString: process.env.DATABASE_URL
})

app.use(express.json());




app.get('/health', (req, res) => {
    res.status(200).json({
        message: "Server is running"
    })
})

const { authMiddleware } = require('./middleware')



app.post('/api/auth/signup', async (req, res) => {

    const paresedData = SignupSchema.safeParse(req.body);

    if (!paresedData.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"
        })
    }

    const data = paresedData.data;

    const hashedPassword = await bcrypt.hash(data.password, 10);


    const normalizedEmail = data.email.toLowerCase();

    const userExists = await pool.query(
        `SELECT email FROM users WHERE email = $1`,
        [normalizedEmail]
    );

    if (userExists.rows.length > 0) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "EMAIL_ALREADY_EXISTS"
        });
    }

    const response = await pool.query(
        `INSERT INTO users ( name, email, password, role, phone)
   VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [data.name, normalizedEmail, hashedPassword, data.role, data.phone]
    );



    if (response) {
        return res.status(201).json({
            "success": true,
            "data": {
                "id": response.rows[0].id,
                "name": response.rows[0].name,
                "email": response.rows[0].email,
                "role": response.rows[0].role,
                "phone": response.rows[0].phone
            },
            "error": null
        })
    }



})



app.post('/api/auth/login', async (req, res) => {

    const paresedData = LoginSchema.safeParse(req.body);

    // Validating Schema 


    if (!paresedData.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"

        });
    }

    const data = paresedData.data;


    //Checking user exist or not

    const result = await pool.query(`SELECT name, email, password,id,role FROM users WHERE email ILIKE $1 `, [data.email]);
    const user = result.rows[0];



    if (result.rows.length > 0) {

        const passwordMatch = await bcrypt.compare(data.password, user.password)

        if (passwordMatch) {


            const token = jwt.sign({
                "email": user.email,
                "role": user.role,
                "id": user.id



            }, process.env.SECRET_KEY, {
                expiresIn: '7d'
            });

            return res.json({
                "success": true,
                "data": {
                    "token": token,
                    "user": {
                        "id": user.id,
                        "name": user.name,
                        "email": user.email,
                        "role": user.role
                    }
                },
                "error": null
            })
        }
        else {
            return res.status(401).json({
                "success": false,
                "data": null,
                "error": "INVALID_CREDENTIALS"
            })
        }

    } else {
        return res.status(401).json({
            "success": false,
            "data": null,
            "error": "INVALID_CREDENTIALS"
        })
    }
}

    // creating token

)




// Create a new hotel

app.post('/api/hotels', authMiddleware, async (req, res) => {
    const role = req.role;
    const id = req.id


    const paresedData = HotelSchema.safeParse(req.body);

    if (!paresedData.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"

        })

    }

    const data = paresedData.data;

    if (role.toLowerCase() !== "owner") {
        return res.status(403).json({
            "success": false,
            "data": null,
            "error": "FORBIDDEN"
        })
    }

    else {
        const response = await pool.query(`INSERT INTO hotels (owner_id,name,description,city,country,amenities)
    VALUES ($1, $2, $3, $4, $5,$6 ) RETURNING *`,

            [id, data.name, data.description, data.city, data.country, JSON.stringify(data.amenities, 0),])
        const hotel = response.rows[0]

        return res.status(200).json({
            "success": true,
            "data": {
                id: hotel.id,
                name: hotel.name,
                description: hotel.description,
                city: hotel.city,
                country: hotel.country,
                amenities: hotel.amenities,
                rating: hotel.rating,
                totalReviews: hotel.total_reviews
            },
            "error": null
        })
    }

})



// Add a room to a hotel

const RoomSchema = z.object({
    roomNumber: z.string().trim().min(1),
    roomType: z.string().trim().min(1),
    pricePerNight: z.number().positive(),
    maxOccupancy: z.number().positive()

})

app.post('/api/hotels/:hotelId/rooms', authMiddleware, async (req, res) => {
    const role = req.role;
    const userId = req.id;



    const data = RoomSchema.safeParse(req.body);
    const hotelId = req.params.hotelId;

    if (!data.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"
        })
    }

    if (role?.toLowerCase() === "owner") {

        const hotelExists = await pool.query(`SELECT * FROM hotels WHERE id=$1`, [hotelId]);


        // check whether the hotel exists or not

        if (hotelExists.rows.length > 0) {

            // check whether the user is owner of that hotel or not

            if (hotelExists.rows[0].owner_id === userId) {

                // Check whether the room number already exists for that hotel or not

                const roomExists = await pool.query(`SELECT * FROM rooms WHERE hotel_id=$1 AND room_number=$2`, [hotelId, data.data.roomNumber]);

                if (roomExists.rows.length > 0) {
                    return res.status(400).json({
                        "success": false,
                        "data": null,
                        "error": "ROOM_ALREADY_EXISTS"
                    })
                }
                // if not then create a new room for that hotel
                else {
                    const response = await pool.query(`INSERT INTO rooms (hotel_id,room_number,room_type,price_per_night,max_occupancy) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [hotelId, data.data.roomNumber, data.data.roomType, data.data.pricePerNight, data.data.maxOccupancy]);

                    return res.status(201).json({
                        "success": true,
                        "data": response.rows[0],
                        "error": null
                    })
                }
            }
            else {
                return res.status(403).json({
                    "success": false,
                    "data": null,
                    "error": "FORBIDDEN"
                })
            }

        } else {
            return res.status(404).json({
                "success": false,
                "data": null,
                "error": "HOTEL_NOT_FOUND"
            })
        }
    } else {
        return res.status(403).json({
            "success": false,
            "data": null,
            "error": "FORBIDDEN"
        })
    }


})

// Search and filter hotels 

app.get('/api/hotels', async (req, res) => {
    const city = req.query.city?.trim().toLowerCase();
    const country = req.query.country?.trim().toLowerCase();
    const minPrice = req.query.minPrice;
    const maxPrice = req.query.maxPrice;
    const minRating = req.query.minRating;

    const conditions = [];
    const values = [];

    if (city) {
        values.push(city);
        conditions.push(`LOWER(city) = $${values.length}`);
    }

    if (country) {
        values.push(country);
        conditions.push(`LOWER(country) = $${values.length}`);
    }

    if (minPrice !== undefined && minPrice !== '') {
        values.push(Number(minPrice));
        conditions.push(`price >= $${values.length}`);
    }

    if (maxPrice !== undefined && maxPrice !== '') {
        values.push(Number(maxPrice));
        conditions.push(`price <= $${values.length}`);
    }

    if (minRating !== undefined && minRating !== '') {
        values.push(Number(minRating));
        conditions.push(`rating >= $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    

    try {
        const response = await pool.query(
            `SELECT id, name, city, country, total_reviews, rating, description FROM hotels ${whereClause}`,
            values
        );

        return res.json({
            success: true,
            data: response.rows,
            error: null,
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({
            success: false,
            data: null,
            error: 'Database query failed',
        });
    }
});



app.get('/api/hotels/:hotelId', async (req, res) => {
    const hotelId = req.params.hotelId;
    const result = await pool.query(
        `
    SELECT 
        h.id AS hotel_id,
        h.name,
        h.city,
        h.country,
        h.rating,
        h.amenities,
        h.total_reviews,
        r.id AS room_id,
        r.room_number,
        r.room_type,
        r.price_per_night,
        r.max_occupancy
    FROM hotels h
    JOIN rooms r 
    ON h.id = r.hotel_id
    WHERE h.id = $1
    `,
        [hotelId]
    );



    if (result.rows.length > 0) {
        const rooms = result.rows.map((u) => ({
            id: u.room_id,
            "roomNumber": u.room_number,
            "roomType": u.room_type,
            "pricePerNight": u.price_per_night,
            "maxOccupancy": u.max_occupancy,

        }))


        const formattedResponse = {
            "id": result.rows[0].hotel_id,
            "name": result.rows[0].name,
            "city": result.rows[0].city,
            "country": result.rows[0].country,
            "amenities": result.rows[0].amenities,
            "totalReviews": result.rows[0].total_reviews,
            "rating": result.rows[0].rating,
            "rooms": rooms
        }
        return res.status(201).json({
            "success": true,
            "data": formattedResponse,
            "error": null

        })
    } else {
        return res.status(404).json({
            "success": false,
            "data": null,
            "error": "HOTEL_NOT_FOUND"
        })
    }
})

const BookingSchema = z.object({
    roomId: z.string().trim().min(1),
    checkInDate: z.iso.date(),
    checkOutDate: z.iso.date(),
    guests: z.number().positive()

})

// Create a new booking 


app.post('/api/bookings', authMiddleware, async (req, res) => {

    const parsedData = BookingSchema.safeParse(req.body);

    if (!parsedData.success) {
        return res.status(400).json({
            success: false,
            data: null,
            error: "INVALID_REQUEST"
        });
    }

    const { roomId, checkInDate, checkOutDate, guests } = parsedData.data;
    const userId = req.id;

    // Validate dates
    const today = new Date().toISOString().split('T')[0];

    if (checkInDate <= today || checkOutDate <= checkInDate) {
        return res.status(400).json({
            success: false,
            data: null,
            error: "INVALID_DATES"
        });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Lock room
        const roomResult = await client.query(
            `SELECT id FROM rooms
             WHERE id = $1
             FOR UPDATE`,
            [roomId]
        );

        if (roomResult.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                data: null,
                error: "ROOM_NOT_FOUND"
            });
        }

        // 2. Refetch room details after locking
        const result = await client.query(
            `SELECT price_per_night, max_occupancy
             FROM rooms WHERE id = $1`,
            [roomId]
        );

        const room = result.rows[0];

        // 3. Check occupancy
        if (guests > room.max_occupancy) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                data: null,
                error: "INVALID_CAPACITY"
            });
        }

        // 4. Check hotel owner
        const hotelDetail = await client.query(
            `SELECT h.id AS hotel_id, h.owner_id
             FROM rooms r
             JOIN hotels h ON r.hotel_id = h.id
             WHERE r.id = $1`,
            [roomId]
        );

        if (hotelDetail.rows[0].owner_id === userId) {
            await client.query('ROLLBACK');

            return res.status(403).json({
                success: false,
                data: null,
                error: "FORBIDDEN"
            });
        }

        // 5. Check overlapping bookings
        const bookingExists = await client.query(
            `SELECT id FROM bookings
             WHERE room_id = $1
             AND status = 'confirmed'
             AND check_in_date < $3
             AND check_out_date > $2`,
            [roomId, checkInDate, checkOutDate]
        );

        if (bookingExists.rows.length > 0) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                data: null,
                error: "ROOM_NOT_AVAILABLE"
            });
        }

        // 6. Calculate price
        const nights =
            (new Date(checkOutDate) - new Date(checkInDate))
            / (1000 * 60 * 60 * 24);

        const totalPrice = nights * Number(room.price_per_night);

        // 7. Create booking
        const response = await client.query(
            `INSERT INTO bookings
             (room_id, user_id, hotel_id, check_in_date,
              check_out_date, guests, total_price)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
             RETURNING *`,
            [
                roomId,
                userId,
                hotelDetail.rows[0].hotel_id,
                checkInDate,
                checkOutDate,
                guests,
                totalPrice
            ]
        );

        await client.query('COMMIT');

        return res.status(201).json({
            success: true,
            data: response.rows[0],
            error: null
        });

    } catch (error) {

        await client.query('ROLLBACK');
        console.error(error);

        return res.status(500).json({
            success: false,
            data: null,
            error: "INTERNAL_SERVER_ERROR"
        });

    } finally {
        client.release();
    }

});


// Get all bookings for current user

app.get('/api/bookings', authMiddleware, async (req, res) => {

    const userId = req.id;

    const getBookings = await pool.query(`
        SELECT 
        b.id,
        b.room_id,
        b.hotel_id,
        h.name,
        r.room_number,
        r.room_type,
        b.check_in_date,
        b.check_out_date,
        b.guests,
        b.total_price,
        b.status,
        b.booking_date
    FROM bookings b
    JOIN rooms r ON b.room_id = r.id
    JOIN hotels h ON b.hotel_id = h.id
    WHERE b.user_id = $1`, [userId]);


    const formatted = getBookings.rows.map(row => ({
        id: row.id,
        roomId: row.room_id,
        hotelId: row.hotel_id,
        hotelName: row.name,
        roomNumber: row.room_number,
        roomType: row.room_type,
        checkInDate: row.check_in_date,
        checkOutDate: row.check_out_date,
        guests: row.guests,
        totalPrice: row.total_price,
        status: row.status,
        bookingDate: row.booking_date
    }));


    return res.status(201).json({
        "success": true,
        "data": formatted,
        "error": null
    })


})

// Cancel a booking

app.put('/api/bookings/:bookingId/cancel', authMiddleware, async (req, res) => {


    const currentUser = req.id;
    const bookingId = req.params.bookingId;


    // Check bookingExists or not

    const bookingExists = await pool.query(`SELECT * FROM bookings where  id = $1`, [bookingId])

    const bookingData = bookingExists.rows[0]


    if (bookingExists.rows.length > 0) {
        const userId = bookingExists.rows[0].user_id;

        // check booking to belong to user or not

        if (userId === currentUser) {


            const now = new Date();
            const checkIn = new Date(bookingExists.rows[0].check_in_date);

            const hoursUntilCheckIn = (checkIn - now) / (1000 * 60 * 60);

            // Less than 24 hours before check-in

            if (hoursUntilCheckIn < 24) {
                return res.status(400).json(
                    {
                        "success": false,
                        "data": null,
                        "error": "CANCELLATION_DEADLINE_PASSED"
                    }
                )
            }
            if (bookingData.status === 'cancelled') {
                return res.status(400).json(
                    {
                        "success": false,
                        "data": null,
                        "error": "ALREADY_CANCELLED"
                    }
                )
            }

            else {
                const cancelBooking = await pool.query(`UPDATE bookings set status='cancelled' where id=$1`, [bookingId])

                return res.status(201).json(
                    {
                        "success": true,
                        "data": {
                            "id": bookingId,
                            "status": "cancelled",
                            "cancelledAt": new Date()
                        },
                        "error": null
                    }
                )
            }




        } else {
            return res.status(403).json(
                {
                    "success": false,
                    "data": null,
                    "error": "FORBIDDEN"
                }
            )
        }
    }

    else {
        return res.status(404).json(
            {
                "success": false,
                "data": null,
                "error": "BOOKING_NOT_FOUND"
            }
        )
    }



})


const ReviewSchema = z.object({
    bookingId: z.string().trim().min(1),
    rating: z.number().min(1).max(5),
    comment: z.string().optional()
})
// Submit a review for a hotel after completing a booking

app.post('/api/reviews', authMiddleware, async (req, res) => {

    const data = ReviewSchema.safeParse(req.body);

    if (!data.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"
        })
    }

    // Checking booking exists or not 

    const bookingExists = await pool.query(`SELECT user_id,check_out_date,status,hotel_id FROM bookings where id=$1`, [data.data.bookingId]);

    if (bookingExists.rows.length > 0) {
        const booking = bookingExists.rows[0];


        if (booking.user_id !== req.id) {
            return res.status(403).json({
                "success": false,
                "data": null,
                "error": "FORBIDDEN"
            })
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const checkOut = new Date(booking.check_out_date);

        //    Checking the eligibty to add review

        const canReview = checkOut < today && booking.status === 'confirmed';


        if (!canReview) {
            return res.status(400).json({
                "success": false,
                "data": null,
                "error": "BOOKING_NOT_ELIGIBLE"
            })
        }

        try {
            const response = await pool.query(
                `INSERT INTO reviews
        (user_id, hotel_id, booking_id, rating, comment)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *`,
                [req.id, booking.hotel_id, data.data.bookingId,
                data.data.rating, data.data.comment]
            );

            return res.status(201).json({
                success: true,
                data: response.rows[0],
                error: null
            });

        } catch (error) {

            if (error.code === '23505') {
                return res.status(409).json({
                    success: false,
                    data: null,
                    error: "ALREADY_REVIEWED"
                });
            }

            return res.status(500).json({
                success: false,
                data: null,
                error: "INTERNAL_SERVER_ERROR"
            });
        }


    } else {
        return res.status(404).json({
            "success": false,
            "data": null,
            "error": "BOOKING_NOT_FOUND"
        })
    }

})





app.listen(process.env.PORT, () => {
    console.log("server is running")
})

