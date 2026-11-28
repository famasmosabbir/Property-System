
const mongoose = require("mongoose");

const brokerCommissionSchema = new mongoose.Schema({

    broker: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Broker",
        required: true
    },

    landlord: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    property: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Property",
        required: true
    },

    rentalApplication: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "RentalApplication",
        default: null
    },

    // Each monthly payment has one commission
    payment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Payment",
        required: true,
        unique: true
    },

    rentAmount: {
        type: Number,
        required: true,
        min: 1
    },

    commissionRate: {
        type: Number,
        default: 5,
        min: 0,
        max: 100
    },

    commissionAmount: {
        type: Number,
        required: true,
        min: 0
    },

    status: {
        type: String,
        enum: ["Pending", "Paid"],
        default: "Pending"
    }

}, { timestamps: true });

module.exports = mongoose.model(
    "BrokerCommission",
    brokerCommissionSchema
);
