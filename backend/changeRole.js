
require("dotenv").config();
const mongoose = require("mongoose");

async function changeRole() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const result = await mongoose.connection
            .collection("users")
            .updateOne(
                { email: "famasmosabbir@gmail.com" },
                { $set: { role: "landlord" } }
            );

        console.log("Matched:", result.matchedCount);
        console.log("Updated:", result.modifiedCount);

    } catch (error) {
        console.log(error.message);
    } finally {
        await mongoose.disconnect();
    }
}

changeRole();
