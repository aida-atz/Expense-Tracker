import { jest, describe, test, expect, beforeEach } from "@jest/globals";

const mockFindMany = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockFindUnique = jest.fn();

jest.unstable_mockModule("../../config/prisma.js", () => ({
  default: {
    category: {
      findMany: mockFindMany,
      create: mockCreate,
      update: mockUpdate,
      findUnique: mockFindUnique,
    },
  },
}));

const {
  getAllCategories,
  createCategory,
  setCategoryArchived,
  getCategoryById,
  updateCategoryById,
} = await import("../../modules/categories/categories.repository.js");

const userId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  jest.resetAllMocks();
});

describe("Categories Repository", () => {
  describe("getAllCategories", () => {
    test("queries default and user-owned categories", async () => {
      const categories = [
        { id: "default-1", isDefault: true, userId: null },
        { id: categoryId, isDefault: false, userId },
      ];

      mockFindMany.mockResolvedValue(categories);

      const result = await getAllCategories(userId);

      expect(mockFindMany).toHaveBeenCalledWith({
        where: {
          OR: [
            {
              isDefault: true,
              userId: null,
            },
            {
              isDefault: false,
              userId,
            },
          ],
        },
      });

      expect(result).toEqual(categories);
    });
  });

  describe("createCategory", () => {
    test("creates a user-owned non-default category", async () => {
      const category = {
        id: categoryId,
        name: "Transport",
        type: "EXPENSE",
        isDefault: false,
        userId,
      };

      mockCreate.mockResolvedValue(category);

      const result = await createCategory("Transport", "EXPENSE", userId);

      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          name: "Transport",
          type: "EXPENSE",
          isDefault: false,
          user: {
            connect: { id: userId },
          },
        },
      });

      expect(result).toEqual(category);
    });
  });

  describe("setCategoryArchived", () => {
    test.each([true, false])(
      "sets isArchived to %s for the category owner",
      async (isArchived) => {
        mockUpdate.mockResolvedValue({
          id: categoryId,
          isArchived,
        });

        await setCategoryArchived(categoryId, isArchived, userId);

        expect(mockUpdate).toHaveBeenCalledWith({
          where: {
            id: categoryId,
            userId,
            isDefault: false,
          },
          data: { isArchived },
        });
      },
    );

    test("rejects a missing userId", async () => {
      await expect(
        setCategoryArchived(categoryId, true, undefined),
      ).rejects.toThrow("userId is required");

      expect(mockUpdate).not.toHaveBeenCalled();
    });

    test("propagates Prisma errors", async () => {
      const error = new Error("Record not found");
      mockUpdate.mockRejectedValue(error);

      await expect(
        setCategoryArchived(categoryId, true, userId),
      ).rejects.toThrow("Record not found");
    });
  });

  describe("getCategoryById", () => {
    test("gets an accessible category without transactions", async () => {
      const category = { id: categoryId, name: "Food" };

      mockFindUnique.mockResolvedValue(category);

      const result = await getCategoryById(categoryId, userId);

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: {
          id: categoryId,
          OR: [
            { isDefault: true, userId: null },
            { isDefault: false, userId },
          ],
        },
      });

      expect(result).toEqual(category);
    });

    test("includes only the user's transactions when requested", async () => {
      mockFindUnique.mockResolvedValue({
        id: categoryId,
        transactions: [],
      });

      await getCategoryById(categoryId, userId, true);

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: {
          id: categoryId,
          OR: [
            { isDefault: true, userId: null },
            { isDefault: false, userId },
          ],
        },
        include: {
          transactions: {
            where: { userId },
          },
        },
      });
    });

    test("rejects a missing userId", async () => {
      await expect(getCategoryById(categoryId, undefined)).rejects.toThrow(
        "userId is required",
      );

      expect(mockFindUnique).not.toHaveBeenCalled();
    });
  });

  describe("updateCategoryById", () => {
    test("updates only a user-owned non-default category", async () => {
      const data = { name: "Groceries" };

      mockUpdate.mockResolvedValue({
        id: categoryId,
        ...data,
      });

      const result = await updateCategoryById(categoryId, data, userId);

      expect(mockUpdate).toHaveBeenCalledWith({
        where: {
          id: categoryId,
          userId,
          isDefault: false,
          isArchived: false,
        },
        data,
      });

      expect(result.name).toBe("Groceries");
    });

    test("rejects a missing userId", async () => {
      await expect(
        updateCategoryById(categoryId, { name: "Groceries" }, undefined),
      ).rejects.toThrow("userId is required");

      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });
});
