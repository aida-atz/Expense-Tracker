import { param, query } from "express-validator";

export const reportIdValidator = [
  param("id").isUUID().withMessage("Invalid report ID"),
];

export const reportQueryValidator = [
  query("page")
    .optional()
    .isString()
    .withMessage("Provide page only once")
    .bail()
    .isInt({
      min: 1,
      max: 1000000,
    })
    .withMessage("Page must be between 1 and 1000000"),

  query("limit")
    .optional()
    .isString()
    .withMessage("Provide limit only once")
    .bail()
    .isInt({
      min: 1,
      max: 100,
    })
    .withMessage("Limit must be between 1 and 100"),
];
