const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
    const token = req.headers.token;

    const decoded = jwt.verify(token, 'secret123');


    if (decoded) {
        if (decoded.role === "owner") {
            req.role = decoded.role;
            req.id = decoded.id;
            next()
        }
    }
    else {
        return res.status(401).json({
            "success": false,
            "data": null,
            "error": "UNAUTHORIZED"
        })
    }


}






module.exports = {
    authMiddleware
}