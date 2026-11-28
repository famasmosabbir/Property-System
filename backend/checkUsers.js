
require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./models/User");

async function checkUsers() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const users = await User.find().select("name email role");

        console.table(users.map(user => ({
            name: user.name,
            email: user.email,
            role: user.role
        })));

    } catch (error) {
        console.log(error.message);
    } finally {
        await mongoose.disconnect();
    }
}

checkUsers();
