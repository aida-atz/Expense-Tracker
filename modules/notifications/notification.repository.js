import prisma from "../../config/prisma.js";

export function findNotifications(userId, skip, take) {
  return prisma.notification.findMany({
    where: {
      userId,
    },

    orderBy: [{ createdAt: "desc" }, { id: "desc" }],

    skip,
    take,

    select: {
      id: true,
      reportId: true,
      type: true,
      title: true,
      message: true,
      readAt: true,
      createdAt: true,
    },
  });
}

export function countUnread(userId) {
  return prisma.notification.count({
    where: {
      userId,
      readAt: null,
    },
  });
}

export async function readOne(userId, id) {
  await prisma.notification.updateMany({
    where: {
      userId,
      id,
      readAt: null,
    },

    data: {
      readAt: new Date(),
    },
  });

  return prisma.notification.findFirst({
    where: {
      userId,
      id,
    },

    select: {
      id: true,
      readAt: true,
    },
  });
}

export function readAll(userId) {
  return prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
    },

    data: {
      readAt: new Date(),
    },
  });
}
