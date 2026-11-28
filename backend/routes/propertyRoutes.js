
const express = require("express");
const router = express.Router();

const path = require("path");
const fs = require("fs");
const multer = require("multer");

const Property = require("../models/Property");
const { protect, authorize } = require("../middleware/authMiddleware");

console.log("PROPERTY ROUTES FILE LOADED");


// ================= IMAGE UPLOAD =================

const uploadFolder = path.join(__dirname, "..", "uploads");

if (!fs.existsSync(uploadFolder)) {
    fs.mkdirSync(uploadFolder, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadFolder);
    },

    filename: function (req, file, cb) {
        const uniqueName =
            Date.now() + "-" +
            Math.round(Math.random() * 1E9) +
            path.extname(file.originalname).toLowerCase();

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 5
    },
    fileFilter: function (req, file, cb) {
        const allowedTypes = [
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, PNG and WEBP images are allowed"));
        }
    }
});


// ================= ADD PROPERTY =================

router.post(
    "/",
    protect,
    authorize("landlord"),
    upload.array("images", 5),

    async (req, res) => {
        console.log("ADD PROPERTY ROUTE REACHED");

        try {
            console.log("PROPERTY BODY:", req.body);
            console.log("UPLOADED FILES:", req.files?.length);
            console.log("USER:", req.user?._id, req.user?.role);

            const {
                title,
                description,
                address,
                propertyType,
                rent,
                bedrooms,
                bathrooms
            } = req.body;

            if (
                !title ||
                !description ||
                !address ||
                !propertyType ||
                rent === undefined ||
                rent === ""
            ) {
                return res.status(400).json({
                    message: "Please provide all required property details"
                });
            }

            const images = (req.files || []).map(file => {
                return "/uploads/" + file.filename;
            });

            const property = await Property.create({
                title,
                description,
                address,
                propertyType,
                rent: Number(rent),
                bedrooms: Number(bedrooms || 0),
                bathrooms: Number(bathrooms || 0),
                images,
                landlord: req.user._id,
                status: "Pending"
            });

            console.log("PROPERTY CREATED:", property._id);

            return res.status(201).json({
                message: "Property added! Waiting for Admin approval.",
                property
            });

        } catch (error) {
            console.error("ADD PROPERTY FULL ERROR:", error);

            return res.status(500).json({
                message: error.message || "Failed to add property"
            });
        }
    }
);


// ================= ADMIN PENDING PROPERTIES =================

router.get(
    "/admin/pending",
    protect,
    authorize("admin"),
    async (req, res) => {
        try {
            const properties = await Property.find({
                status: "Pending"
            })
                .populate("landlord", "name email")
                .sort({ createdAt: -1 });

            res.status(200).json({
                count: properties.length,
                properties
            });

        } catch (error) {
            console.error("Pending properties error:", error);

            res.status(500).json({
                message: "Failed to fetch pending properties"
            });
        }
    }
);


// ================= LANDLORD MY PROPERTIES =================

router.get(
    "/my-properties",
    protect,
    authorize("landlord"),
    async (req, res) => {
        try {
            const properties = await Property.find({
                landlord: req.user._id
            }).sort({ createdAt: -1 });

            res.status(200).json({
                count: properties.length,
                properties
            });

        } catch (error) {
            console.error("My properties error:", error);

            res.status(500).json({
                message: "Failed to fetch your properties"
            });
        }
    }
);


// ================= ADMIN APPROVE / REJECT =================

router.patch(
    "/:id/review",
    protect,
    authorize("admin"),
    async (req, res) => {
        try {
            const { status } = req.body;

            if (!["Available", "Rejected"].includes(status)) {
                return res.status(400).json({
                    message: "Status must be Available or Rejected"
                });
            }

            const property = await Property.findById(req.params.id);

            if (!property) {
                return res.status(404).json({
                    message: "Property not found"
                });
            }

            if (property.status !== "Pending") {
                return res.status(400).json({
                    message: "Only pending properties can be reviewed"
                });
            }

            property.status = status;
            await property.save();

            res.status(200).json({
                message: `Property ${status === "Available" ? "approved" : "rejected"} successfully`,
                property
            });

        } catch (error) {
            console.error("Review error:", error);

            res.status(500).json({
                message: error.message || "Failed to review property"
            });
        }
    }
);


// ================= ALL AVAILABLE PROPERTIES =================

router.get("/", async (req, res) => {
    try {
        const properties = await Property.find({
            status: "Available"
        })
            .populate("landlord", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            count: properties.length,
            properties
        });

    } catch (error) {
        console.error("Get properties error:", error);

        res.status(500).json({
            message: "Failed to fetch properties"
        });
    }
});


// ================= SINGLE PROPERTY =================

router.get("/:id", async (req, res) => {
    try {
        const property = await Property.findOne({
            _id: req.params.id,
            status: "Available"
        }).populate("landlord", "name email");

        if (!property) {
            return res.status(404).json({
                message: "Available property not found"
            });
        }

        res.status(200).json({
            property
        });

    } catch (error) {
        console.error("Single property error:", error);

        res.status(400).json({
            message: "Invalid property ID"
        });
    }
});


// ================= UPDATE PROPERTY =================

router.put(
    "/:id",
    protect,
    authorize("landlord"),
    upload.array("images", 5),

    async (req, res) => {
        try {
            const property = await Property.findById(req.params.id);

            if (!property) {
                return res.status(404).json({
                    message: "Property not found"
                });
            }

            if (property.landlord.toString() !== req.user._id.toString()) {
                return res.status(403).json({
                    message: "You cannot update another landlord's property"
                });
            }

            if (property.status === "Rented") {
                return res.status(400).json({
                    message: "Rented property cannot be updated"
                });
            }

            const allowedFields = [
                "title",
                "description",
                "address",
                "propertyType",
                "rent",
                "bedrooms",
                "bathrooms"
            ];

            allowedFields.forEach(field => {
                if (req.body[field] !== undefined) {
                    property[field] = req.body[field];
                }
            });

            if (req.files && req.files.length > 0) {
                const newImages = req.files.map(file => {
                    return "/uploads/" + file.filename;
                });

                if ((property.images || []).length + newImages.length > 5) {
                    return res.status(400).json({
                        message: "Maximum 5 images allowed in total"
                    });
                }

                property.images = [
                    ...(property.images || []),
                    ...newImages
                ];
            }

            property.status = "Pending";

            await property.save();

            res.status(200).json({
                message: "Property updated and submitted for approval",
                property
            });

        } catch (error) {
            console.error("UPDATE PROPERTY FULL ERROR:", error);

            res.status(400).json({
                message: error.message || "Failed to update property"
            });
        }
    }
);


// ================= DELETE PROPERTY =================

router.delete(
    "/:id",
    protect,
    authorize("landlord"),
    async (req, res) => {
        try {
            const property = await Property.findById(req.params.id);

            if (!property) {
                return res.status(404).json({
                    message: "Property not found"
                });
            }

            if (property.landlord.toString() !== req.user._id.toString()) {
                return res.status(403).json({
                    message: "You cannot delete another landlord's property"
                });
            }

            if (property.status === "Rented") {
                return res.status(400).json({
                    message: "Rented property cannot be deleted"
                });
            }

            await property.deleteOne();

            res.status(200).json({
                message: "Property deleted successfully"
            });

        } catch (error) {
            console.error("DELETE PROPERTY FULL ERROR:", error);

            res.status(500).json({
                message: "Failed to delete property"
            });
        }
    }
);


// ================= UPLOAD ERROR HANDLER =================

router.use((error, req, res, next) => {
    console.error("PROPERTY ROUTE ERROR:", error);

    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            message: error.message
        });
    }

    if (error) {
        return res.status(400).json({
            message: error.message
        });
    }

    next();
});


module.exports = router;
