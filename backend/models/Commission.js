
const mongoose = require("mongoose");

const commissionSchema = new mongoose.Schema({

    broker: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Broker",
        required: true
    },

    lease: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Lease",
        required: true,
        unique: true
    },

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

    monthlyRent: {
        type: Number,
        required: true
    },

    commissionRate: {
        type: Number,
        required: true
    },

    commissionAmount: {
        type: Number,
        required: true
    },

    commissionDate: {
        type: Date,
        default: Date.now
    }

}, { timestamps: true });

module.exports = mongoose.model("Commission", commissionSchema);
