
const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema({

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

    lease: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Lease",
        required: true
    },

    comment: {
        type: String,
        required: true,
        trim: true,
        maxlength: 1000
    }

}, { timestamps: true });

module.exports = mongoose.model("Comment", commentSchema);
