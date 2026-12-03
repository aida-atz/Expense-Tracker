import { jest, describe, test, expect, beforeEach } from "@jest/globals";

// Mock service functions
const mockGetCategoriesService = jest.fn();
const mockAddCategoryService = jest.fn();
const mockGetCategoryService = jest.fn();
const mockUpdateCategoryService = jest.fn();
const mockChangeCategoryArchiveStatus = jest.fn();

jest.unstable_mockModule("../../modules/categories/categories.service.js", () => ({
  getCategoriesService: mockGetCategoriesService,
  addCategoryService: mockAddCategoryService,
  getCategoryService: mockGetCategoryService,
  updateCategoryService: mockUpdateCategoryService,
  changeCategoryArchiveStatus: mockChangeCategoryArchiveStatus,
}));

// Import controller AFTER mocking its dependencies
const {
  getCategories,
  addCategory,
  getCategory,
  updateCategory,
  archiveCategory,
  unarchiveCategory,
} = await import("../../modules/categories/categories.controller.js");

const userId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";

function createMockRequest(overrides = {}) {
  return {
    user: { id: userId },
    body: {},
    params: {},
    ...overrides,
  };
}

function createMockResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("Categories Controller", () => {
  describe("getCategories", () => {
    test("returns categories for the authenticated user", async () => {
      const categories = [{ id: categoryId, name: "Food", type: "EXPENSE" }];

      mockGetCategoriesService.mockResolvedValue(categories);

      const req = createMockRequest();
      const res = createMockResponse();

      await getCategories(req, res);

      expect(mockGetCategoriesService).toHaveBeenCalledWith(userId);

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { categories },
      });
    });

    test("returns an empty array when no categories exist", async () => {
      mockGetCategoriesService.mockResolvedValue([]);

      const req = createMockRequest();
      const res = createMockResponse();

      await getCategories(req, res);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { categories: [] },
      });
    });
  });

  describe("addCategory", () => {
    test("creates a category and returns 201", async () => {
      const category = {
        id: categoryId,
        name: "Transport",
        type: "EXPENSE",
        userId,
      };

      mockAddCategoryService.mockResolvedValue(category);

      const req = createMockRequest({
        body: {
          name: "Transport",
          type: "EXPENSE",
        },
      });

      const res = createMockResponse();

      await addCategory(req, res);

      expect(mockAddCategoryService).toHaveBeenCalledWith(
        "Transport",
        "EXPENSE",
        userId,
      );

      expect(res.status).toHaveBeenCalledWith(201);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { category },
      });
    });
  });

  describe("getCategory", () => {
    test("returns the requested category", async () => {
      const category = {
        id: categoryId,
        name: "Food",
        type: "EXPENSE",
      };

      mockGetCategoryService.mockResolvedValue(category);

      const req = createMockRequest({
        params: { id: categoryId },
      });

      const res = createMockResponse();

      await getCategory(req, res);

      expect(mockGetCategoryService).toHaveBeenCalledWith(categoryId, userId);

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { category },
      });
    });

    test("propagates service errors", async () => {
      const error = new Error("Category not found");

      mockGetCategoryService.mockRejectedValue(error);

      const req = createMockRequest({
        params: { id: categoryId },
      });

      const res = createMockResponse();

      await expect(getCategory(req, res)).rejects.toThrow("Category not found");

      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    });
  });

  describe("updateCategory", () => {
    test("updates a category name", async () => {
      const updatedCategory = {
        id: categoryId,
        name: "Groceries",
        type: "EXPENSE",
      };

      mockUpdateCategoryService.mockResolvedValue(updatedCategory);

      const req = createMockRequest({
        params: { id: categoryId },
        body: { name: "Groceries" },
      });

      const res = createMockResponse();

      await updateCategory(req, res);

      expect(mockUpdateCategoryService).toHaveBeenCalledWith(
        categoryId,
        { name: "Groceries" },
        userId,
      );

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { category: updatedCategory },
      });
    });
  });

  describe("archiveCategory", () => {
    test("archives a category", async () => {
      const archivedCategory = {
        id: categoryId,
        isArchived: true,
      };

      mockChangeCategoryArchiveStatus.mockResolvedValue(archivedCategory);

      const req = createMockRequest({
        params: { id: categoryId },
      });

      const res = createMockResponse();

      await archiveCategory(req, res);

      expect(mockChangeCategoryArchiveStatus).toHaveBeenCalledWith(
        categoryId,
        true,
        userId,
      );

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { archivedCategory },
      });
    });
  });

  describe("unarchiveCategory", () => {
    test("unarchives a category", async () => {
      const unarchivedCategory = {
        id: categoryId,
        isArchived: false,
      };

      mockChangeCategoryArchiveStatus.mockResolvedValue(unarchivedCategory);

      const req = createMockRequest({
        params: { id: categoryId },
      });

      const res = createMockResponse();

      await unarchiveCategory(req, res);

      expect(mockChangeCategoryArchiveStatus).toHaveBeenCalledWith(
        categoryId,
        false,
        userId,
      );

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        status: "success",
        data: { unarchivedCategory },
      });
    });
  });
});
