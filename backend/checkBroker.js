
require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./models/User");

async function checkBroker() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const users = await User.find(
            { role: "broker" },
            { name: 1, email: 1, role: 1 }
        );

        console.log("BROKER ACCOUNTS:");

        console.log(users);

        await mongoose.disconnect();

    } catch (error) {
        console.log("ERROR:", error.message);
        process.exit(1);
    }
}

checkBroker();
