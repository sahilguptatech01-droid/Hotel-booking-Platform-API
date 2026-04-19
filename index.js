const express = require('express');
const app = express();

const z = require('zod');

const jwt = require('jsonwebtoken');

const { Pool } = require('pg');

const pool = new Pool({
    connectionString: "postgresql://neondb_owner:npg_nE1IalkL4WRx@ep-old-silence-amf7fpw6-pooler.c-5.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
})



app.use(express.json());

const id = 1;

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
        return re.json({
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

    if (!data.success) {
        return res.status(400).json({
                "success": false,
                "data": null,
                "error": "INVALID_REQUEST"
             
        });
    }




//Checking user exist or not

const result = await pool.query('SELECT * FROM users WHERE email ILIKE $1 ', [data.email]);
const user = result.rows[0];


if (result.rows.length > 0) {

    // creating token

    const token = jwt.sign({
        email: user.emai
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

app.listen(3000, () => {
    console.log("server is running")
})