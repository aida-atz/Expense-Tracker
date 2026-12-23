import * as service from "./notification.service.js";

export async function getNotifications(req, res) {
  const { page = "1", limit = "20" } = req.query;

  const data = await service.getNotifications(req.user.id, {
    page: Number(page),
    limit: Number(limit),
  });

  res.status(200).json({
    status: "success",
    data,
  });
}

export async function getUnreadCount(req, res) {
  const unreadCount = await service.getUnreadCount(req.user.id);

  res.status(200).json({
    status: "success",
    data: {
      unreadCount,
    },
  });
}

export async function markAsRead(req, res) {
  const notification = await service.markAsRead(req.user.id, req.params.id);

  if (!notification) {
    return res.status(404).json({
      status: "fail",
      message: "Notification not found",
    });
  }

  res.status(200).json({
    status: "success",
    data: {
      notification,
    },
  });
}

export async function markAllAsRead(req, res) {
  const data = await service.markAllAsRead(req.user.id);

  res.status(200).json({
    status: "success",
    data,
  });
}
