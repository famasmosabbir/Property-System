
const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({

    lease: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Lease",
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

    amount: {
        type: Number,
        required: true,
        min: 1
    },

    paymentMethod: {
        type: String,
        enum: ["Cash", "Bank Transfer", "Mobile Banking"],
        required: true
    },

    transactionId: {
        type: String,
        trim: true
    },

    paymentDate: {
        type: Date,
        default: Date.now
    },

    // Monthly rent due date
    dueDate: {
        type: Date,
        default: null
    },

    // Month for which rent is being paid
    billingMonth: {
        type: String,
        default: null,
        trim: true
    },

    // Last time a reminder was sent
    reminderSentAt: {
        type: Date,
        default: null
    },

    status: {
        type: String,
        enum: ["Pending", "Completed", "Failed"],
        default: "Pending"
    }

}, { timestamps: true });

module.exports = mongoose.model("Payment", paymentSchema);
