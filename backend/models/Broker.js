
const mongoose = require("mongoose");

const brokerSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },
    phone: {
        type: String,
        required: true,
        trim: true
    },
    commissionRate: {
        type: Number,
        default: 5
    },
    totalCommission: {
        type: Number,
        default: 0
    },
    status: {
        type: String,
        enum: ["Pending", "Approved", "Rejected"],
        default: "Pending"
    }
}, { timestamps: true });

module.exports = mongoose.model("Broker", brokerSchema);
