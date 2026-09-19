const express = require('express');
const app = express();

const z = require('zod');

const jwt = require('jsonwebtoken');

const { Pool } = require('pg');

const bcrypt = require('bcrypt');


require('dotenv').config()

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
})

app.use(express.json());


app.get('/health',(req,res)=>{
    res.status(200).json({
        message:"Server is running"
    })
})
const { authMiddleware } = require('./middleware')


const SignupSchema = z.object({
    name: z.string(),
    password: z.string(),
    role: z.enum(['customer', 'owner']).default('customer'),
    email: z.email(),
    phone: z.string().nullish()
});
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
        `SELECT * FROM users WHERE email = $1`,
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
    const LoginSchema = z.object({
        email: z.email(),
        password: z.string()
    })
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

    const result = await pool.query(`SELECT * FROM users WHERE email ILIKE $1 `, [data.email]);
    const user = result.rows[0];



    if (result.rows.length > 0) {

        const passwordMatch = await bcrypt.compare(data.password, user.password)

        if (passwordMatch) {


            const token = jwt.sign({
                "email": user.email,
                "role": user.role,
                "id": user.id



            }, process.env.SECRET_KEY);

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


// user.role in payload then we can do role based authentication and authorization

const HotelSchema = z.object({

    name: z.string(),
    description: z.string(),
    city: z.string(),
    country: z.string(),
    amenities: z.array(z.string()).default([])

})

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

    if (role !== "owner") {
        return res.status(403).json({
            "success": false,
            "data": null,
            "error": "FORBIDDEN"
        })
    }

    else {
        const response = await pool.query(`INSERT INTO hotels (owner_id,name,description,city,country,amenities,rating)
    VALUES ($1, $2, $3, $4, $5,$6,$7 ) RETURNING *`,

            [id, data.name, data.description, data.city, data.country, JSON.stringify(data.amenities, 0)])
        const hotel = response.rows[0]

        return res.status(201).json({
            "success": true,
            "data": {
                id: hotel.id,
                name: hotel.name,
                description: hotel.description,
                city: hotel.city,
                country: hotel.country,
                amenities: hotel.amenities,
                rating: hotel.rating
            },
            "error": null
        })
    }

})




app.post('/api/hotels/:hotelId/rooms', authMiddleware, async (req, res) => {
    const role = req.role;

    const RoomSchema = z.object({
        roomNumber: z.string(),
        roomType: z.string(),
        pricePerNight: z.number(),
        maxOccupancy: z.number()

    })

    const data = RoomSchema.safeParse(req.body);
    const hotelId = req.params.hotelId;
    const userId = req.id;

    if (!data.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"
        })
    }

    if (role.toLowerCase() === "owner") {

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

        }


        else {
            return res.status(404).json({
                "success": false,
                "data": null,
                "error": "HOTEL_NOT_FOUND"
            })
        }
    }


})

app.get('/api/hotels', authMiddleware, async (req, res) => {

    const city = req.query.city;
    const country = req.query.country;
    const minPrice = req.query.minPrice;
    const maxPrice = req.query.maxPrice;
    const minRating = req.params.minRating;




    if (city || country || minPrice || maxPrice || minRating) {

        // THIS QUERY  RETURN EXACT CHANGE 
        const response = await pool.query(`SELECT * FROM hotels WHERE city = $1 OR country = $2 OR rating >= $3`, [city, country, minRating]);


        return res.json({
            "success": true,
            "data": response.rows,
            "error": null
        })


    }
    else {
        const response = await pool.query(`SELECT * FROM hotels`);
        return res.json({
            "success": true,
            "data": response.rows,
            "error": null
        })
    }

}

)

app.get('/api/hotels/:hotelId', authMiddleware, async (req, res) => {
    const hotelId = req.params.hotelId;
    const result = await pool.query(
        `
    SELECT 
        h.id AS hotel_id,
        h.name,
        h.city,
        h.country,
        h.rating,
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

    // fix response structure 
    if (result.rows.length > 0) {
        return res.status(201).json({
            "success": true,
            "data": result.rows,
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
    roomId: z.string(),
    checkInDate: z.string(),
    checkOutDate: z.string(),
    guests: z.number().positive()

})
app.post('/api/bookings', authMiddleware, async (req, res) => {


    const paresedData = BookingSchema.safeParse(req.body);


    // Invalid schema check

    if (!paresedData.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"

        })

    }
    const data = paresedData.data

    

    const roomId = data.roomId;

    const checkInDate = data.checkInDate;
    const checkOutDate = data.checkOutDate;
    const guests = data.guests;
    const userId = req.id;



    // checking room exists 

    const result = await pool.query(`SELECT * FROM rooms WHERE id = $1`, [roomId]);

    if (result.rows.length > 0) {
        const room = result.rows[0]
        const pricePerNight = room['price_per_night'];
        const maxOccupancy = room['max_occupancy'];
    


        const today = new Date();

        if (new Date(checkInDate) <= today) {
            return res.status(400).json({
                "success": false,
                "data": null,
                "error": "INVALID_DATES"

            })

        }

        if (new Date(checkOutDate) <= new Date(checkInDate)) {
            return res.status(400).json({
                "success": false,
                "data": null,
                "error": "INVALID_DATES"

            })

        }

        //  Guests capacity

        if (maxOccupancy < guests) {
            return res.status(400).json({
                "success": false,
                "data": null,
                "error": "INVALID_CAPACITY"

            })
        }

        const hotelDetail = await pool.query(`
    SELECT 
        h.id as hotel_id,
        h.owner_id,
        h.name
    FROM rooms r
    JOIN hotels h ON r.hotel_id = h.id
    WHERE r.id = $1
`, [roomId]);
    



        if (hotelDetail.rows[0].owner_id === userId) {
            return res.status(403).json(
                {
                    "success": false,
                    "data": null,
                    "error": "FORBIDDEN"
                }
            )
        }


        const bookingExists = await pool.query(`SELECT check_in_date,check_out_date,status FROM bookings where room_id=$1`, [roomId]);
        
  
        if (bookingExists.rows.length > 0) {
  
            const existingBooking = bookingExists.rows[0];
            const existingCheckIn = new Date(existingBooking.check_in_date);
            const existingCheckOut = new Date(existingBooking.check_out_date);


            // Check for overlap
            const hasOverlap = (new Date(checkInDate) < existingCheckOut) && (new Date(checkOutDate) > existingCheckIn);


            if (hasOverlap && existingBooking.status === 'confirmed') {

                return res.status(400).json({
                    "success": false,
                    "data": null,
                    "error": "ROOM_NOT_AVAILABLE"

                })
            }
            
                    else {
                        const hotelD = hotelDetail.rows[0].hotel_id;
                        const nights = (new Date(checkOutDate) - new Date(checkInDate)) / (1000 * 60 * 60 * 24);
                        const totalPrice = nights * pricePerNight;
            
                    
            
            
                        const response = await pool.query(`INSERT INTO bookings (room_id,user_id,hotel_id,check_in_date,check_out_date,guests,total_price) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *  `, [roomId, userId, hotelD, checkInDate, checkOutDate, guests, totalPrice])
                          
                        return res.status(201).json({
                            "success": true,
                            "data": response.rows[0],
                            "error": null
                        })
                    }
        }
    } else {
        return res.status(404).json({
                "success": false,
                "data": null,
                "error": "ROOM_NOT_FOUND"
        })
    }



}



)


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
            return res.json(403).json(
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

app.post('/api/reviews', authMiddleware, async (req, res) => {
    const ReviewSchema = z.object({
        bookingId: z.string(),
        rating: z.number().min(1).max(5),
        comment: z.string().optional()
    })

    const data = ReviewSchema.safeParse(req.body);

    if (!data.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"
        })
    }

    const bookingExists = await pool.query(`SELECT * FROM bookings where id=$1`, [data.data.bookingId]);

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

        const canReview = checkOut < today && booking.status === 'confirmed';

        if (!canReview) {
            return res.status(400).json({
                "success": false,
                "data": null,
                "error": "BOOKING_NOT_ELIGIBLE"
            })
        }

        const reviewExists = await pool.query(`SELECT * FROM reviews where booking_id=$1`, [data.data.bookingId]);
         res.status(201).json({
            "success": false,
            "data": null,
            "error": "ALREADY_REVIEWED"
        })

        if(!reviewExists){

            const response = await pool.query(`INSERT INTO reviews (user_id,hotel_id,booking_id,rating,comment) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [req.id, booking.hotel_id, data.data.bookingId, data.data.rating, data.data.comment]);
    
            return res.status(201).json({
                "success": true,
                "data": response.rows[0],
                "error": null
            })
        }





    } else {
        return res.status(404).json({
            "success": false,
            "data": null,
            "error": "BOOKING_NOT_FOUND"
        })
    }

})





app.listen(3000, () => {
    console.log("server is running")
})

