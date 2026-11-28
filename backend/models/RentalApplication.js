
const mongoose = require("mongoose");

const rentalApplicationSchema = new mongoose.Schema({

    property: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Property",
        required: true
    },

    tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    landlord: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    // Broker who referred the tenant
    broker: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Broker",
        default: null
    },

    message: {
        type: String,
        trim: true,
        default: ""
    },

    status: {
        type: String,
        enum: ["Pending", "Approved", "Rejected"],
        default: "Pending"
    }

}, { timestamps: true });

module.exports = mongoose.model(
    "RentalApplication",
    rentalApplicationSchema
);
