
const express = require("express");
const router = express.Router();

const mongoose = require("mongoose");
const Comment = require("../models/Comment");
const Lease = require("../models/Lease");
const Property = require("../models/Property");

const { protect, authorize } = require("../middleware/authMiddleware");

// ================= ADMIN: GET ALL REVIEWS =================

router.get("/admin/all", protect, authorize("admin"), async (req, res) => {
    try {
        const comments = await Comment.find()
            .populate("tenant", "name email")
            .populate("property", "title address rent status")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: comments.length,
            comments
        });
    } catch (error) {
        console.error("Admin comments error:", error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ================= PUBLIC: GET ALL REVIEWS =================

router.get("/public/all", async (req, res) => {
    try {
        const comments = await Comment.find()
            .populate("tenant", "name")
            .populate("property", "title address rent status")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: comments.length,
            comments
        });
    } catch (error) {
        console.error("Public comments error:", error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ================= PUBLIC: GET PROPERTY REVIEWS =================

router.get("/:propertyId", async (req, res) => {
    try {
        const { propertyId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(propertyId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid property ID"
            });
        }

        const comments = await Comment.find({
            property: propertyId
        })
            .populate("tenant", "name")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: comments.length,
            comments
        });
    } catch (error) {
        console.error("Property comments error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load property reviews",
            error: error.message
        });
    }
});

// ================= TENANT: POST REVIEW =================

router.post("/", protect, authorize("tenant"), async (req, res) => {
    try {
        const { propertyId, comment } = req.body;

        if (!propertyId || !mongoose.Types.ObjectId.isValid(propertyId)) {
            return res.status(400).json({
                success: false,
                message: "A valid property is required."
            });
        }

        if (typeof comment !== "string" || !comment.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please write a comment first."
            });
        }

        const cleanComment = comment.trim();

        if (cleanComment.length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Comment cannot exceed 1000 characters."
            });
        }

        const property = await Property.findById(propertyId);

        if (!property) {
            return res.status(404).json({
                success: false,
                message: "Property not found."
            });
        }

        // Only a tenant with an Active or Completed lease
        // for this property can post a review.
        const lease = await Lease.findOne({
            property: propertyId,
            tenant: req.user._id,
            status: { $in: ["Active", "Completed"] }
        }).sort({ createdAt: -1 });

        if (!lease) {
            return res.status(403).json({
                success: false,
                message: "You can review only a property you have leased."
            });
        }

        const newComment = await Comment.create({
            property: propertyId,
            tenant: req.user._id,
            lease: lease._id,
            comment: cleanComment
        });

        await newComment.populate("tenant", "name");

        return res.status(201).json({
            success: true,
            message: "Review shared successfully!",
            comment: newComment
        });

    } catch (error) {
        console.error("Comment submission error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit review.",
            error: error.message
        });
    }
});

// ================= ADMIN: DELETE REVIEW =================

router.delete("/:id", protect, authorize("admin"), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid review ID."
            });
        }

        const comment = await Comment.findById(req.params.id);

        if (!comment) {
            return res.status(404).json({
                success: false,
                message: "Review not found."
            });
        }

        await comment.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Review deleted successfully."
        });

    } catch (error) {
        console.error("Delete review error:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
