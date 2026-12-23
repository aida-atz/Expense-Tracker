import express from "express";

import validateRequest from "../../middlewares/validateRequest.js";

import {
  notificationIdValidator,
  notificationQueryValidator,
} from "./notification.validator.js";

import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
} from "./notification.controller.js";

const router = express.Router();

router.get("/", notificationQueryValidator, validateRequest, getNotifications);

router.get("/unread-count", getUnreadCount);

router.patch("/read-all", markAllAsRead);

router.patch("/:id/read", notificationIdValidator, validateRequest, markAsRead);

export default router;
