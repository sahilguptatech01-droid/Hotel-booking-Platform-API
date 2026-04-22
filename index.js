const express = require('express');
const app = express();

const z = require('zod');

const jwt = require('jsonwebtoken');

const { Pool } = require('pg');

const pool = new Pool({
    connectionString: "postgresql://neondb_owner:npg_nE1IalkL4WRx@ep-old-silence-amf7fpw6-pooler.c-5.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
})

app.use(express.json());

const { authMiddleware } = require('./middleware')


app.post('/api/auth/signup', async (req, res) => {
    const userSchema = z.object({
        name: z.string(),
        password: z.string().min(8).max(10),
        role: z.string(),
        email: z.email(),
        phone: z.string()
    });

    const data = userSchema.parse(req.body);
    const userExists = await pool.query(
        `SELECT * FROM users WHERE email = $1`,
        [data.email]
    );

    if (userExists.rows.length > 0) {
        return res.json({
            "success": false,
            "data": null,
            "error": "EMAIL_ALREADY_EXISTS"
        });
    }

    const response = await pool.query(
        `INSERT INTO users ( name, email, password, role, phone)
   VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [data.name, data.email, data.password, data.role, data.phone]
    );

    console.log(response)
    if (response) {
        return res.json({
            "success": true,
            "data": {
                "name": response.rows[0].name,
                "email": response.rows[0].email,
                "role": response.rows[0].role,
                "phone": response.rows[0].phone
            },
            "error": null
        })
    }
    else {
        res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"
        })
    }


})

app.post('/api/auth/login', async (req, res) => {
    const LoginSchema = z.object({
        email: z.email(),
        password: z.string().min(8).max(10)
    })
    const data = LoginSchema.safeParse(req.body);

    // Validating Schema 
    console.log(data)

    if (!data.success) {
        return res.status(400).json({
            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"

        });
    }




    //Checking user exist or not

    const result = await pool.query(`SELECT * FROM users WHERE email ILIKE $1 `, [data.data.email]);
    const user = result.rows[0];



    if (result.rows.length > 0) {

        // creating token

        const token = jwt.sign({
            "email": user.email,
            "role": user.role,
            "id": user.id

        }, "secret123");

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

})


// user.role in payload then we can do role based authentication and authorization

app.post('/api/hotels', authMiddleware, async (req, res) => {
    const HotelSchema = z.object({

        name: z.string(),
        description: z.string(),
        city: z.string(),
        country: z.string(),
        amenities: z.array(z.string()).default([]),

    })
    const role = req.role;
    const id = req.id


    const data = HotelSchema.safeParse(req.body);
    if (!data.success) {
        return res.status(400).json({

            "success": false,
            "data": null,
            "error": "INVALID_REQUEST"

        })

    }
    else if (role.lower() === "owner") {
        const response = await pool.query(`INSERT INTO hotels (owner_id,name,description,city,country,amenities)
   VALUES ($1, $2, $3, $4, $5,$6) RETURNING *`,

            [id, data.data.name, data.data.description, data.data.city, data.data.country, JSON.stringify(data.data.amenities)])

        return res.status(201).json({
            "success": true,
            "data": response.rows[0],
            "error": null
        })
    }
    else {
        return res.status(403).json({
            "success": false,
            "data": null,
            "error": "FORBIDDEN"
        })
            
        }
    }
)


app.post('/api/hotels/:hotelId/rooms', authMiddleware, async (req, res) => {
    const role=req.role;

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
    
    if(role.lower()==="owner"){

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

app.get('/api/hotels', authMiddleware, async(req, res) => {

    const city = req.query.city;
    const country = req.query.country;
    const minPrice = req.query.minPrice;
    const maxPrice = req.query.maxPrice;
    const minRating = req.params.minRating;

 


    if (city || country || minPrice || maxPrice || minRating) {

// THIS QUERY  RETURN EXACT CHANGE 
        const response = await pool.query(`SELECT * FROM hotels WHERE city = $1 OR country = $2 OR rating >= $3`, [city, country,minRating]);
        
        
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

app.get('/api/hotels/:hotelId',authMiddleware,async(req,res)=>{
    const hotelId=req.params.hotelId;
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
   if(result.rows.length>0){
    return res.status(200).json({
        "success":true,
        "data":result.rows,
        "error":null

    })
}
})



























app.listen(3000, () => {
    console.log("server is running")
})

