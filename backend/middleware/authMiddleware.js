
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ================= VERIFY USER AUTHENTICATION =================

const protect = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Not authorized. Please login first."
            });
        }

        const token = authHeader.split(" ")[1];

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(decoded.id).select("-password");

        if (!user) {
            return res.status(401).json({
                message: "User not found"
            });
        }

        req.user = user;

        next();

    } catch (error) {
        console.error("Authentication Error:", error.message);

        return res.status(401).json({
            message: "Invalid or expired token"
        });
    }
};


// ================= CHECK USER ROLE =================
// Case-insensitive role checking

const authorize = (...roles) => {
    return (req, res, next) => {

        const userRole = String(
            req.user?.role || ""
        ).toLowerCase();

        const allowedRoles = roles.map(role =>
            String(role).toLowerCase()
        );

        if (!userRole || !allowedRoles.includes(userRole)) {

            console.log(
                "Permission denied. User role:",
                req.user?.role
            );

            return res.status(403).json({
                message: "Access denied. Permission not allowed.",
                userRole: req.user?.role
            });
        }

        next();
    };
};


// ================= EXPORT MIDDLEWARE =================

module.exports = {
    protect,
    authorize
};
