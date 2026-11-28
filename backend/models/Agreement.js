
const mongoose = require("mongoose");

const agreementSchema = new mongoose.Schema(
    {
        agreementNumber: {
            type: String,
            required: true,
            unique: true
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

        securityDeposit: {
            type: Number,
            default: 0
        },

        startDate: {
            type: Date,
            required: true
        },

        endDate: {
            type: Date,
            required: true
        },

        termsAndConditions: {
            type: [String],
            default: [
                "The tenant must pay the monthly rent on time.",
                "The tenant must maintain the property properly.",
                "The tenant must not use the property for illegal activities.",
                "The tenant must not sublet the property without written permission.",
                "The landlord must respect the tenant's right to peaceful use of the property.",
                "Any changes to this agreement must be mutually agreed upon in writing."
            ]
        },

        tenantSignature: {
            type: String,
            default: ""
        },

        landlordSignature: {
            type: String,
            default: ""
        },

        status: {
            type: String,
            enum: ["Pending", "Signed", "Cancelled"],
            default: "Pending"
        },

        signedAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Agreement", agreementSchema);
