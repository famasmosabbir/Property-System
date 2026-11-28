require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./models/User");

async function createAdmin() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const existingAdmin = await User.findOne({
            email: "admin@property.com"
        });

        if (existingAdmin) {
            console.log("Admin account already exists!");
        } else {
            await User.create({
                name: "System Admin",
                email: "admin@property.com",
                password: "AdminPass123",
                role: "admin"
            });

            console.log("Admin account created successfully!");
        }

        await mongoose.disconnect();

    } catch (error) {
        console.error("Error:", error.message);
        process.exit(1);
    }
}

createAdmin();