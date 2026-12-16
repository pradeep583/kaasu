import { describe, expect, it } from "vitest";
import { displayName } from "./displayName";

describe("displayName", () => {
  it("names a known shop", () => {
    expect(displayName("UPI/ZOMATO ORDER 88123")).toBe("Zomato");
    expect(displayName("UPI/402917733/NETFLIX COM/okhdfc".toUpperCase())).toBe("Netflix");
    expect(displayName("BIGBASKET GROCERIES 11")).toBe("BigBasket");
  });
  it("tidies other bank wording", () => {
    expect(displayName("RENT TRANSFER")).toBe("Rent");
    expect(displayName("NEFT-000123-SALARY ACME CORP")).toBe("Salary Acme Corp");
    expect(displayName("ATM CASH 4411")).toBe("ATM Cash");
  });
  it("leaves what a person typed alone", () => {
    expect(displayName("Chai with friends 2")).toBe("Chai with friends 2");
  });
  it("does not mistake part of a word for a shop", () => {
    expect(displayName("MOTOROLA SERVICE")).toBe("Motorola Service");
  });
  it("keeps the original when nothing readable is left", () => {
    expect(displayName("UPI/123456")).toBe("UPI/123456");
  });
});
