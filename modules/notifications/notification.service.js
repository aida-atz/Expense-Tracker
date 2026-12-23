import * as notificationRepository from "./notification.repository.js";

function requireUuid(value) {
  const pattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

  if (typeof value !== "string" || !pattern.test(value)) {
    throw new TypeError("Invalid UUID");
  }
}

export async function getNotifications(userId, { page = 1, limit = 20 } = {}) {
  requireUuid(userId);

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new RangeError("Invalid pagination");
  }

  const skip = (page - 1) * limit;

  const rows = await notificationRepository.findNotifications(
    userId,
    skip,
    limit + 1,
  );

  const hasNext = rows.length > limit;

  const items = rows.slice(0, limit);

  return {
    items,
    page,
    limit,
    hasNext,
  };
}

export async function getUnreadCount(userId) {
  requireUuid(userId);

  return notificationRepository.countUnread(userId);
}

export async function markAsRead(userId, id) {
  requireUuid(userId);
  requireUuid(id);

  return notificationRepository.readOne(userId, id);
}

export async function markAllAsRead(userId) {
  requireUuid(userId);

  const result = await notificationRepository.readAll(userId);

  return {
    updatedCount: result.count,
  };
}
