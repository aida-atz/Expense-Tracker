
import { describe, test, expect } from "@jest/globals";
import { validationResult } from "express-validator";

import {
  transactionIdValidator,
  addTransactionValidator,
  updateTransactionValidator,
  transactionQueryValidator,
  monthlyReportValidator,
} from "../../modules/transactions/transactions.validator.js";

const validUUID = "11111111-1111-4111-8111-111111111111";

async function validate(validators, input = {}) {
  const req = {
    body: input.body ?? {},
    params: input.params ?? {},
    query: input.query ?? {},
  };

  await Promise.all(
    validators.map((validator) => validator.run(req)),
  );

  return validationResult(req).array();
}

describe("Transaction ID Validator", () => {
  test("accepts a valid UUID", async () => {
    const errors = await validate(transactionIdValidator, {
      params: { id: validUUID },
    });

    expect(errors).toHaveLength(0);
  });

  test("rejects an invalid UUID", async () => {
    const errors = await validate(transactionIdValidator, {
      params: { id: "invalid-id" },
    });

    expect(errors[0].msg).toBe("Invalid transaction ID");
  });
});

describe("Add Transaction Validator", () => {
  test("accepts a valid transaction", async () => {
    const errors = await validate(addTransactionValidator, {
      body: {
        amount: 125.50,
        categoryId: validUUID,
        description: "Groceries",
      },
    });

    expect(errors).toHaveLength(0);
  });

  test.each([0, -10, 10000000000, "invalid"])(
    "rejects invalid amount: %s",
    async (amount) => {
      const errors = await validate(addTransactionValidator, {
        body: { amount, categoryId: validUUID },
      });

      expect(errors.some((e) => e.path === "amount")).toBe(true);
    },
  );

  test("rejects an invalid category ID", async () => {
    const errors = await validate(addTransactionValidator, {
      body: {
        amount: 100,
        categoryId: "invalid",
      },
    });

    expect(errors.some((e) => e.path === "categoryId")).toBe(true);
  });

  test("rejects a description longer than 500 characters", async () => {
    const errors = await validate(addTransactionValidator, {
      body: {
        amount: 100,
        categoryId: validUUID,
        description: "a".repeat(501),
      },
    });

    expect(errors.some((e) => e.path === "description")).toBe(true);
  });

  test("allows an omitted description", async () => {
    const errors = await validate(addTransactionValidator, {
      body: { amount: 100, categoryId: validUUID },
    });

    expect(errors).toHaveLength(0);
  });
});

describe("Update Transaction Validator", () => {
  test("accepts a valid numeric amount", async () => {
    const errors = await validate(updateTransactionValidator, {
      body: { amount: 125.50 },
    });

    expect(errors).toHaveLength(0);
  });

  test.each(["125.50", -10, 0, 12.345, 10000000000])(
    "rejects invalid update amount: %s",
    async (amount) => {
      const errors = await validate(updateTransactionValidator, {
        body: { amount },
      });

      expect(errors.some((e) => e.path === "amount")).toBe(true);
    },
  );

  test("allows updating only the description", async () => {
    const errors = await validate(updateTransactionValidator, {
      body: { description: "Updated description" },
    });

    expect(errors).toHaveLength(0);
  });
});

describe("Transaction Query Validator", () => {
  test("accepts valid pagination and sorting", async () => {
    const errors = await validate(transactionQueryValidator, {
      query: {
        page: "1",
        limit: "20",
        sortBy: "amount",
        sortOrder: "desc",
      },
    });

    expect(errors).toHaveLength(0);
  });

  test.each([
    ["page", "0"],
    ["limit", "101"],
    ["type", "TRANSFER"],
    ["categoryId", "invalid"],
    ["sortBy", "description"],
    ["sortOrder", "random"],
    ["search", "   "],
  ])("rejects invalid %s", async (field, value) => {
    const errors = await validate(transactionQueryValidator, {
      query: { [field]: value },
    });

    expect(errors.some((e) => e.path === field)).toBe(true);
  });

  test("rejects endDate earlier than startDate", async () => {
    const errors = await validate(transactionQueryValidator, {
      query: {
        startDate: "2026-12-10",
        endDate: "2026-12-01",
      },
    });

    expect(errors.some((e) =>
      e.msg === "End date must be after or equal to start date"
    )).toBe(true);
  });

  test("accepts equal start and end dates", async () => {
    const errors = await validate(transactionQueryValidator, {
      query: {
        startDate: "2026-12-01",
        endDate: "2026-12-01",
      },
    });

    expect(errors).toHaveLength(0);
  });

  test("rejects invalid date formats", async () => {
    const errors = await validate(transactionQueryValidator, {
      query: {
        startDate: "01-12-2026",
        endDate: "2026-13-01",
      },
    });

    expect(errors.some((e) => e.path === "startDate")).toBe(true);
    expect(errors.some((e) => e.path === "endDate")).toBe(true);
  });
});

describe("Monthly Report Validator", () => {
  test.each(["2000", "2026", "2100"])(
    "accepts valid year: %s",
    async (year) => {
      const errors = await validate(monthlyReportValidator, {
        query: { year },
      });

      expect(errors).toHaveLength(0);
    },
  );

  test.each(["1999", "2101", "invalid"])(
    "rejects invalid year: %s",
    async (year) => {
      const errors = await validate(monthlyReportValidator, {
        query: { year },
      });

      expect(errors.some((e) => e.path === "year")).toBe(true);
    },
  );

  test("rejects a missing year", async () => {
    const errors = await validate(monthlyReportValidator);

    expect(errors[0].msg).toBe("Year is required");
  });
});
